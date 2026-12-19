// @vitest-environment jsdom
// A setting's rules on the GM's Rules tab, in the book's chapters (docs/specs/setting-switches.md, C2, ticket #378;
// mockup december/57, frames 57-1, 57-2, 57-4 and 57-5, approved 2026-11-30), through the whole app on the fake database.
// The words are page 57's. Invented packs and names only: "Fen Rules", "The Reed Zine", "Moss Rules".
// What it checks:
//   * the chapters, their counts and a core rule's "Always on", with nothing to switch;
//   * a follow-up hidden, shown, and its stored choice kept while its parent is off;
//   * the toolkit switched off: who uses it in the toast, its row and its chapter's line, and Undo;
//   * a rule the app cannot play; a setting with no choices; a supplement and a pack without parts drawn as before;
//   * set-up step 3 (#379, frame 57-3): the guide line, the first chapter open, no core rules; its choices on the Rules tab.
//   * page 62 (62-1 and 62-3, approved 2026-12-04): a pick list under its core rule, with its ⓘ; the Adventures after the
//     last chapter, allowed with Undo; an add-on in chapters headed "Written for <setting>."; no choices on set-up (Q4).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let campaignId: string;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  campaignId = world.addCampaign('The Ash Barrows', gm);
});

afterEach(() => cleanup());

type Entry = { kind: string; data: Record<string, unknown> };
const option = (id: string, name: string, more: Record<string, unknown> = {}): Entry => ({
  kind: 'option',
  data: { id, name, default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], ...more },
});

/** A pack in the GM's library, attached to the campaign with these choices. */
function attach(id: string, name: string, kind: 'setting' | 'homebrew', meta: Record<string, unknown>, entries: Entry[], choices: Record<string, string> = {}) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind, format_version: 3, source: '', notes: '', extra_meta: { id, ...meta }, updated_at: '2026-12-03T12:00:00Z' });
  for (const { kind: entryKind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind: entryKind, pack_entry_id: String(data.id), name: String(data.name), data });
  world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: choices, priority: world.tables.campaign_packs.length + 1 });
}

/** "Fen Rules": two chapters, a toolkit on from the start, a follow-up, a rule the app cannot play. */
function fenRules(choices: Record<string, string> = {}, name = 'Fen Rules') {
  attach(
    'fen',
    name,
    'setting',
    {
      $groups: [{ id: 'adventuring', name: 'Adventuring' }, { id: 'kin', name: 'Kindreds' }],
      $parts: [
        { id: 'moving', name: 'Time, weight and moving', kind: 'rules', group: 'adventuring', blurb: 'How far a party walks.', source: 'p. 12' },
        { id: 'advice', name: 'Advice for the party', kind: 'toolkit', group: 'adventuring', startsOn: true },
        { id: 'traits', name: 'Kindreds and their traits', kind: 'rules', group: 'kin' },
      ],
    },
    [
      option('carrying', 'Carrying', { part: 'moving', default: 'light', choices: [{ id: 'light', name: 'Light' }, { id: 'detailed', name: 'Detailed' }] }),
      option('long-road', 'The long road back', { part: 'moving', source: 'p. 14', notes: 'Wounds take a week to close.' }),
      option('two-callings', 'Two callings at once', { group: 'adventuring', manual: true }),
      option('open-callings', 'Open every calling to every kindred', { group: 'kin' }),
      option('human-knack', 'Humans gain a knack', { group: 'kin', requires: { 'open-callings': 'on' } }),
      { kind: 'race', data: { id: 'fen-folk', name: 'Fen-folk', part: 'traits' } },
      { kind: 'item', data: { id: 'mire-moss', name: 'Mire moss', part: 'advice' } },
    ],
    choices,
  );
}

const stored = (pack = 'fen') => world.tables.campaign_packs.find((l) => l.id === `link-${pack}`)!.option_choices as Record<string, string>;

/** The Rules tab, the named setting's chapters opened. */
async function openRules(title: string, ...chapters: string[]) {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
  const setting = within(await rules.findByRole('region', { name: title }));
  for (const name of chapters) await user.click(setting.getByRole('button', { name: new RegExp(`^${name}, `) }));
  return { user, rules, setting };
}

describe("the Rules tab: a setting's chapters (57-1)", () => {
  // Purpose: the setting's name is a heading with its count, its chapters start folded each with their own, and an open
  // chapter reads as the book: the core rule, what changes it, the toolkit. A row with nothing to say has no second line.
  it('lists the chapters, each with its count and its rows in the book’s order', async () => {
    fenRules();
    const { user, setting } = await openRules('Fen Rules');
    expect(setting.getByRole('heading', { name: 'Fen Rules' })).toBeTruthy();
    expect(setting.getByText('The setting. 5 choices, none on.')).toBeTruthy();
    expect(setting.getByRole('button', { name: 'Kindreds, 2 choices, none on', expanded: false })).toBeTruthy();
    await user.click(setting.getByRole('button', { name: 'Adventuring, 3 choices, none on', expanded: false }));
    const chapter = within(setting.getByRole('group', { name: 'Adventuring' }));
    expect(chapter.getAllByRole('group').map((row) => row.getAttribute('aria-label')).filter((name) => !name!.startsWith('Choose '))).toEqual([
      'Time, weight and moving', 'Carrying', 'The long road back', 'Advice for the party', 'Two callings at once',
    ]);
    expect(chapter.getByText('Changes Time, weight and moving')).toBeTruthy();
    expect(chapter.getByText('GM toolkit, on from the start. 1 item')).toBeTruthy();
    const carrying = within(chapter.getByRole('group', { name: 'Carrying' }));
    expect(carrying.getByText('Pick one')).toBeTruthy();
    expect(carrying.getByRole('button', { name: /Light/, pressed: true })).toBeTruthy();
    expect(within(chapter.getByRole('group', { name: 'Two callings at once' })).queryByText(/Fen Rules|can change/)).toBeNull();
  });

  // Purpose: a core rule is read as "<its name>: Always on" and has nothing to tap but its ⓘ, which says what it is.
  it('says a core rule is always on, with no control', async () => {
    fenRules();
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    const core = within(setting.getByRole('group', { name: 'Time, weight and moving' }));
    expect(core.getByText('Always on').textContent).toBe('Time, weight and moving: Always on');
    expect(core.getByText('Core rule')).toBeTruthy();
    expect(core.queryByRole('switch')).toBeNull();
    expect(core.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['About Time, weight and moving']);
    await user.click(core.getByRole('button'));
    expect(within(screen.getByRole('dialog', { name: 'Time, weight and moving' })).getByText('How far a party walks.')).toBeTruthy();
  });

  // Purpose: an optional rule's ⓘ says what it does and which choice is the book's, since its row no longer does.
  it('keeps what a rule does and the book’s default behind its ⓘ', async () => {
    fenRules({ 'long-road': 'on' });
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    expect(setting.queryByText(/changed/)).toBeNull();
    await user.click(setting.getByRole('button', { name: 'About The long road back' }));
    const about = within(screen.getByRole('dialog', { name: 'The long road back' }));
    expect(about.getByText('Wounds take a week to close.')).toBeTruthy();
    expect(about.getByText(/the book's default/).parentElement!.textContent).toBe("Off, the book's default");
  });

  // Purpose: an optional rule's ⓘ also says its page in the book and when it can change, in the words its row used before
  // page 57; the row itself stays one line (sitting C of #459).
  it('says the page and when a rule can change behind its ⓘ, not on its row', async () => {
    fenRules();
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    expect(setting.queryByText(/p\. 14/)).toBeNull();
    await user.click(setting.getByRole('button', { name: 'About The long road back' }));
    expect(within(screen.getByRole('dialog', { name: 'The long road back' })).getByText('p. 14. Can change at any time.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(setting.getByRole('button', { name: 'About Carrying' }));
    expect(within(screen.getByRole('dialog', { name: 'Carrying' })).getByText('Can change at any time.')).toBeTruthy();
  });

  // Purpose: a rule the app cannot play keeps its Switch and its "Run by hand ›" link (C9).
  it('keeps the Switch and “Run by hand ›” on a rule the app cannot play', async () => {
    fenRules();
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    const row = within(setting.getByRole('group', { name: 'Two callings at once' }));
    expect(row.getByRole('button', { name: 'Run by hand ›' })).toBeTruthy();
    await user.click(row.getByRole('switch', { name: 'Two callings at once', checked: false }));
    await waitFor(() => expect(stored()['two-callings']).toBe('on'));
  });
});

describe('the Rules tab: a follow-up (57-2)', () => {
  // Purpose: while its parent is off a follow-up is not shown and the parent says "1 more choice when on"; switched on,
  // the follow-up comes under it saying what it follows, and the chapter's count of choices does not jump.
  it('shows a follow-up only once its parent is on', async () => {
    fenRules();
    const { user, setting } = await openRules('Fen Rules', 'Kindreds');
    expect(setting.getByText('1 more choice when on')).toBeTruthy();
    expect(setting.queryByRole('group', { name: 'Humans gain a knack' })).toBeNull();
    await user.click(setting.getByRole('switch', { name: 'Open every calling to every kindred' }));
    const followUp = within(await setting.findByRole('group', { name: 'Humans gain a knack' }));
    expect(followUp.getByText('Follows Open every calling to every kindred')).toBeTruthy();
    expect(setting.getByRole('button', { name: 'Kindreds, 2 choices, 1 on' })).toBeTruthy();
    expect(setting.queryByText('1 more choice when on')).toBeNull();
  });

  // Purpose: a follow-up switched on is off while its parent is off (stored so, for every reader), its choice kept beside
  // it, and is on again when the parent returns; nothing the GM chose is lost (story 23).
  it('brings a follow-up’s choice back with its parent', async () => {
    fenRules({ 'open-callings': 'on', 'human-knack': 'on' });
    const { user, setting } = await openRules('Fen Rules', 'Kindreds');
    expect(setting.getByRole('button', { name: 'Kindreds, 2 choices, 2 on' })).toBeTruthy();
    await user.click(setting.getByRole('switch', { name: 'Open every calling to every kindred' }));
    await waitFor(() => expect(stored()).toMatchObject({ 'open-callings': 'off', 'human-knack': 'off', '$kept:human-knack': 'on' }));
    expect(await setting.findByRole('button', { name: 'Kindreds, 2 choices, none on' })).toBeTruthy();
    await user.click(setting.getByRole('switch', { name: 'Open every calling to every kindred' }));
    expect(await setting.findByRole('switch', { name: 'Humans gain a knack', checked: true })).toBeTruthy();
    expect(stored()).toEqual({ 'open-callings': 'on', 'human-knack': 'on' });
  });

  // Purpose: Reset to the books' defaults clears a choice kept for a hidden follow-up too, so the parent doesn't bring it back.
  it('forgets a kept choice on Reset to the books’ defaults', async () => {
    fenRules({ 'open-callings': 'off', 'human-knack': 'off', '$kept:human-knack': 'on' });
    const { user } = await openRules('Fen Rules');
    await user.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    await waitFor(() => expect(stored()).toEqual({ 'open-callings': 'off', 'human-knack': 'off' }));
  });
});

describe('the Rules tab: a follow-up that moves the load method', () => {
  // Purpose: with the follow-up hidden, the campaign's load method goes back with it, though its choice is kept.
  it('moves the load method when the parent hides it', async () => {
    attach('fen', 'Fen Rules', 'setting', { $groups: [{ id: 'gear', name: 'Equipment' }], $parts: [{ id: 'packs', name: 'Packs', kind: 'rules', group: 'gear' }] }, [
      option('count-packs', 'Count what is carried', { part: 'packs' }),
      option('weigh-packs', 'By weight', { part: 'packs', requires: { 'count-packs': 'on' } }),
      { kind: 'rulesSet', data: { id: 'fen-set', name: 'Fen', part: 'packs', encumbrance: { mode: 'none', coin: { maxLoadCoin: 700 } }, byOption: { 'weigh-packs=on': { encumbrance: { mode: 'coin' } } } } },
    ], { 'count-packs': 'on', 'weigh-packs': 'on' });
    world.tables.campaigns.find((c) => c.id === campaignId)!.settings = { encumbrance: { mode: 'coin' } };
    const { user, setting } = await openRules('Fen Rules', 'Equipment');
    await user.click(setting.getByRole('switch', { name: 'Count what is carried' }));
    await waitFor(() => expect(world.tables.campaigns.find((c) => c.id === campaignId)!.settings).toMatchObject({ encumbrance: { mode: 'none' } }));
    expect(stored()['$kept:weigh-packs']).toBe('on');
  });
});

describe('the Rules tab: a GM toolkit (57-1, 57-5)', () => {
  // Purpose: switching the toolkit off while Wren carries one of its things gives no toast (an on/off control, page 92
  // part 2, 92-6): its row says it is off and in use, its chapter's line says "GM toolkit off"; a second tap turns it
  // back on.
  it('says on its row who uses the toolkit switched off, with no toast; a second tap turns it back on', async () => {
    fenRules();
    const wren = world.addCharacter(campaignId, 'Wren');
    world.tables.inventory_lines.push({ id: 'line-moss', campaign_id: campaignId, actor_id: wren, name: 'Mire moss', qty: 1, source_pack_id: 'fen', source_entry_id: 'mire-moss' });
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    const row = () => within(setting.getByRole('group', { name: 'Advice for the party' }));
    await user.click(row().getByRole('switch', { name: 'Advice for the party', checked: true }));
    expect(await row().findByText('GM toolkit, switched off. 1 item')).toBeTruthy();
    expect(stored()['$part:advice']).toBe('off');
    expect(row().getByText('Used by 1 character')).toBeTruthy();
    expect(screen.queryByText('Switched off Advice for the party. Wren uses it.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(setting.getByRole('button', { name: 'Adventuring, 3 choices, none on; GM toolkit off' })).toBeTruthy();
    await user.click(row().getByRole('switch', { name: 'Advice for the party', checked: false }));
    expect(await row().findByText('GM toolkit, on from the start. 1 item')).toBeTruthy();
    expect(row().queryByText(/Used by/)).toBeNull();
  });

  // Purpose (#1360; page 92 part 2, 92-6): the toolkit's row glows once after its switch, in place of the toast that
  // went, and the glow fades; the row stays unlit before the tap.
  it('lights the toolkit’s row once after its switch, then lets the glow fade', async () => {
    fenRules();
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    const row = () => setting.getByRole('group', { name: 'Advice for the party' });
    expect(row().classList.contains('reveal-glow')).toBe(false);
    await user.click(within(row()).getByRole('switch', { name: 'Advice for the party', checked: true }));
    await waitFor(() => expect(row().classList.contains('reveal-glow')).toBe(true));
    await waitFor(() => expect(row().classList.contains('reveal-glow')).toBe(false), { timeout: 2000 });
  });

  // Purpose (#1360, review of PR 1447 finding 2; 92-6 pairs the glow with the row's words changing): on a retired
  // campaign the switch is refused with its pop-up, nothing changes, and the row does not glow.
  it.fails('leaves the toolkit’s row unlit when its switch is refused on a retired campaign', async () => {
    fenRules();
    world.tables.campaigns.find((c) => c.id === campaignId)!.retired_at = '2026-10-22T09:00:00Z';
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    const row = () => setting.getByRole('group', { name: 'Advice for the party' });
    await user.click(within(row()).getByRole('switch', { name: 'Advice for the party', checked: true }));
    expect(await screen.findByText(/This campaign is retired: nothing in it can change\./)).toBeTruthy();
    expect(within(row()).getByRole('switch', { name: 'Advice for the party' }).getAttribute('aria-checked')).toBe('true');
    expect(row().classList.contains('reveal-glow')).toBe(false);
  });

  // Purpose: the toolkit's ⓘ says what off does before the GM switches it.
  it('says what off does behind its ⓘ', async () => {
    fenRules();
    const { user, setting } = await openRules('Fen Rules', 'Adventuring');
    await user.click(setting.getByRole('button', { name: 'About Advice for the party' }));
    expect(within(screen.getByRole('dialog', { name: 'Advice for the party' })).getByText('Off, these are offered nowhere; the core rule stays.')).toBeTruthy();
  });

  // Purpose: a setting with no optional rules says so in one line and still shows its toolkit (57-4).
  it('says a setting has no choices, its toolkit under it', async () => {
    attach('basic', 'Fen Rules, Basic', 'setting', {
      $parts: [{ id: 'core', name: 'Fighting', kind: 'rules' }, { id: 'things', name: 'Monsters, treasure and tables', kind: 'toolkit', startsOn: true }],
    }, [{ kind: 'item', data: { id: 'reed-punt', name: 'Reed punt', part: 'things' } }]);
    const { setting } = await openRules('Fen Rules, Basic');
    expect(setting.getByText('The setting. No choices.')).toBeTruthy();
    expect(setting.getByText('This setting has no optional rules. Its core rule is always on, and its GM toolkit is on.')).toBeTruthy();
    expect(setting.getByRole('switch', { name: 'Monsters, treasure and tables', checked: true })).toBeTruthy();
  });
});

describe('the Rules tab: the packs beside a setting in chapters', () => {
  // Purpose: a supplement of a kind other than setting keeps page 56's kind folds, and a setting without parts its one fold.
  it('draws a supplement and a pack without parts as before', async () => {
    fenRules();
    attach('zine', 'The Reed Zine', 'homebrew', { prefers: 'fen', $parts: [{ id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' }, { id: 'marsh', name: 'Marsh creatures', kind: 'toolkit' }] }, [
      option('sharp-reeds', 'Sharp reeds', { part: 'reed-1' }),
    ]);
    attach('moss', 'Moss Rules', 'setting', {}, [option('moss-bed', 'Sleep on moss')]);
    const { rules, setting } = await openRules('The Reed Zine');
    expect(setting.getByText('Written for Fen Rules')).toBeTruthy();
    expect(setting.getByRole('button', { name: 'Optional rules, 1, none on' })).toBeTruthy();
    expect(setting.getByRole('button', { name: 'GM toolkit, 1, none allowed' })).toBeTruthy();
    expect(rules.getByRole('button', { name: 'Optional rules: Moss Rules, 1 rule, none changed' })).toBeTruthy();
  });

  // Purpose: an add-on of kind setting split into chapters draws in chapters too, headed by the setting it needs, which
  // its author never wrote as `prefers` (Q3 of the sitting of 4 December).
  it('draws an add-on in chapters, written for the setting it needs', async () => {
    fenRules();
    attach('marsh', 'Marsh Country', 'setting', { requires: [{ packId: 'fen' }], $groups: [{ id: 'folk', name: 'Marsh folk' }], $parts: [{ id: 'roll', name: 'The long roll', kind: 'rules', group: 'folk' }] }, [
      option('guides', 'Marsh guides', { part: 'roll' }),
    ]);
    const { setting } = await openRules('Marsh Country');
    expect(setting.getByText('Written for Fen Rules. 1 choice, none on.')).toBeTruthy();
    expect(setting.getByRole('button', { name: 'Marsh folk, 1 choice, none on' })).toBeTruthy();
  });
});

describe('the Rules tab: a pick list and the adventures in the chapters (62-1)', () => {
  /** Fen Rules with its kindreds in a pick list, one switched off, and an adventure with its own rule. */
  function withLists(choices: Record<string, string> = {}) {
    attach(
      'fen',
      'Fen Rules',
      'setting',
      {
        $groups: [{ id: 'kin', name: 'Kindreds' }, { id: 'allowed-kin', name: 'Allowed kindreds', parentId: 'kin', mode: 'pickMany', of: 'races' }],
        $parts: [{ id: 'traits', name: 'Kindreds and their traits', kind: 'rules', group: 'kin' }, { id: 'river', name: 'Up the Slow River', kind: 'adventure' }],
      },
      [
        option('open-callings', 'Open every calling to every kindred', { group: 'kin' }),
        option('rising-water', 'Rising water', { part: 'river' }),
        { kind: 'race', data: { id: 'fen-folk', name: 'Fen-folk', part: 'traits', group: 'allowed-kin' } },
        { kind: 'race', data: { id: 'ash-kin', name: 'Ash-kin', part: 'traits', group: 'allowed-kin' } },
      ],
      choices,
    );
  }

  // Purpose: the pick list is a row under the core rule it limits, says what it changes and what is allowed, the
  // chapter's line names what is off, and its ⓘ says what off does to a character already made (critique finding 2).
  it('draws a pick list under its core rule, with its ⓘ', async () => {
    withLists({ '$pick:ash-kin': 'off' });
    const { user, setting } = await openRules('Fen Rules');
    await user.click(setting.getByRole('button', { name: 'Kindreds, 1 choice, none on; 1 kindred off' }));
    const list = within(setting.getByRole('group', { name: 'Allowed kindreds' }));
    expect(list.getByText('Changes Kindreds and their traits')).toBeTruthy();
    expect(list.getByRole('button', { name: 'Allowed kindreds: 1 of 2 allowed. Change' })).toBeTruthy();
    await user.click(list.getByRole('button', { name: 'About Allowed kindreds' }));
    expect(await screen.findByText('Off: nobody new can pick it. A character who has it keeps it, and you are told.')).toBeTruthy();
  });

  // Purpose: with nothing in a list allowed the row stays as it is and says what that means (ds4-words, frame 62-4);
  // with one allowed it says nothing.
  it('says nobody can make a character while no kindred is allowed', async () => {
    withLists({ '$pick:ash-kin': 'off', '$pick:fen-folk': 'off' });
    const { user, setting } = await openRules('Fen Rules');
    await user.click(setting.getByRole('button', { name: 'Kindreds, 1 choice, none on; 2 kindreds off' }));
    const list = within(setting.getByRole('group', { name: 'Allowed kindreds' }));
    expect(list.getByRole('button', { name: 'Allowed kindreds: 0 of 2 allowed. Change' })).toBeTruthy();
    expect(list.getByText('No kindred is allowed: nobody can make a character.')).toBeTruthy();
  });

  // Purpose: one of two allowed is no warning (ds4-words).
  it('says nothing of the kind while one kindred is allowed', async () => {
    withLists({ '$pick:ash-kin': 'off' });
    const { user, setting } = await openRules('Fen Rules');
    await user.click(setting.getByRole('button', { name: 'Kindreds, 1 choice, none on; 1 kindred off' }));
    expect(setting.queryByText(/nobody can make a character/)).toBeNull();
  });

  // Purpose: the setting's adventure is in one Adventures fold after the chapters, off until allowed; allowing it saves
  // at once with no toast (page 92 part 2, 92-6) and brings its own rule under it, on (sp-4), exactly as a
  // supplement's; a second tap switches it off again.
  it('allows an adventure from the Adventures fold, a second tap switching it off', async () => {
    withLists();
    const { user, setting } = await openRules('Fen Rules');
    await user.click(setting.getByRole('button', { name: 'Adventures, 1, none allowed' }));
    await user.click(setting.getByRole('switch', { name: /^Up the Slow River/ }));
    await waitFor(() => expect(stored()).toMatchObject({ '$part:river': 'on', 'rising-water': 'on' }));
    expect(await setting.findByText('From Up the Slow River')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await user.click(setting.getByRole('switch', { name: /^Up the Slow River/ }));
    await waitFor(() => expect(stored()['$part:river']).toBe('off'));
  });
});

const GUIDE = 'Pick the rules your table plays. Fen Rules, Advanced’s core rules are always on; read them later on the Rules tab.';
const SHORT_GUIDE = 'Pick the rules your table plays. Core rules are always on.';

/** New campaign's step 3 with these packs picked. */
async function toSetUp(...names: string[]) {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
  await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
  await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
  for (const name of names) await user.click(await screen.findByRole('checkbox', { name: `Pick ${name}` }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Optional rules' });
  return { user, setting: within(screen.getByRole('region', { name: names[0] })) };
}

/** A window of a phone's width, for one test (the pretend browser has none). */
function onAPhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 599px)', media: query, addEventListener: () => {}, removeEventListener: () => {} }));
}

describe("set-up step 3: a setting's chapters (57-3)", () => {
  afterEach(() => vi.unstubAllGlobals());

  // Purpose: set-up says how many choices are on as the book suggests, opens the first chapter and folds the rest, and
  // lists only what the GM chooses: no core rule, the guide line saying where to read them.
  it('opens the first chapter only, with no core rule and the guide line', async () => {
    fenRules({}, 'Fen Rules, Advanced');
    const { user, setting } = await toSetUp('Fen Rules, Advanced');
    expect(screen.getByText(GUIDE)).toBeTruthy();
    expect(setting.getByText('5 choices, none on as the book suggests')).toBeTruthy();
    const first = within(setting.getByRole('group', { name: 'Adventuring' }));
    expect(first.getByRole('button', { name: 'Adventuring, 3 choices, none on', expanded: true })).toBeTruthy();
    expect(first.getByRole('group', { name: 'Carrying' })).toBeTruthy();
    expect(first.getByText('GM toolkit, on from the start. 1 item')).toBeTruthy();
    expect(within(first.getByRole('group', { name: 'Two callings at once' })).getByRole('button', { name: 'Run by hand ›' })).toBeTruthy();
    await user.click(setting.getByRole('button', { name: 'Kindreds, 2 choices, none on', expanded: false }));
    expect(setting.queryByText('Always on')).toBeNull();
    expect(setting.queryByRole('group', { name: 'Time, weight and moving' })).toBeNull();
  });

  // Purpose: on a phone the guide line is page 57's short one and a pick-one is the ▾ button.
  it('says the short guide line on a phone', async () => {
    fenRules({}, 'Fen Rules, Advanced');
    onAPhone();
    const { setting } = await toSetUp('Fen Rules, Advanced');
    expect(screen.getByText(SHORT_GUIDE)).toBeTruthy();
    expect(setting.getByRole('button', { name: 'Carrying: Light, 1 of 2. Change' })).toBeTruthy();
  });

  // Purpose: with two settings in chapters the guide line names neither; with none it is the step's own, as before.
  it('names no setting when two are picked, and keeps the step’s own line when none is in chapters', async () => {
    fenRules({}, 'Fen Rules, Advanced');
    attach('basic', 'Fen Rules, Basic', 'setting', { $parts: [{ id: 'core', name: 'Fighting', kind: 'rules' }] }, []);
    attach('moss', 'Moss Rules', 'setting', {}, [option('moss-bed', 'Sleep on moss')]);
    const { user } = await toSetUp('Fen Rules, Advanced', 'Fen Rules, Basic', 'Moss Rules');
    expect(screen.getByText(SHORT_GUIDE)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    for (const name of ['Fen Rules, Advanced', 'Fen Rules, Basic']) await user.click(await screen.findByRole('checkbox', { name: `Pick ${name}` }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/^Each pack's switches, with its own default on/)).toBeTruthy();
  });

  // Purpose: what the GM chooses here reads the same on the Rules tab once the campaign is made: a rule, a way, a toolkit
  // switched off, and a follow-up kept while its parent is off.
  it('reads the same on the Rules tab after the campaign is made', async () => {
    fenRules({}, 'Fen Rules, Advanced');
    const { user, setting } = await toSetUp('Fen Rules, Advanced');
    await user.click(setting.getByRole('switch', { name: 'The long road back' }));
    await user.click(setting.getByRole('button', { name: 'Detailed' }));
    await user.click(setting.getByRole('switch', { name: 'Advice for the party', checked: true }));
    await user.click(setting.getByRole('button', { name: /^Kindreds, / }));
    await user.click(setting.getByRole('switch', { name: 'Open every calling to every kindred' }));
    await user.click(setting.getByRole('switch', { name: 'Humans gain a knack' }));
    expect(setting.getByText('5 choices, 3 on')).toBeTruthy();
    await user.click(setting.getByRole('switch', { name: 'Open every calling to every kindred' }));
    expect(setting.getByText('1 more choice when on')).toBeTruthy();
    expect(setting.getByText('5 choices, 1 on')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Create campaign' }));
    await openTab(user, 'Rules');
    const tab = within(await screen.findByRole('region', { name: 'Fen Rules, Advanced' }));
    expect(tab.getByText('The setting. 5 choices, 1 on.')).toBeTruthy();
    await user.click(tab.getByRole('button', { name: 'Adventuring, 3 choices, 1 on; GM toolkit off' }));
    expect(tab.getByRole('switch', { name: 'The long road back', checked: true })).toBeTruthy();
    expect(tab.getByRole('button', { name: /Detailed/, pressed: true })).toBeTruthy();
    expect(tab.getByRole('switch', { name: 'Advice for the party', checked: false })).toBeTruthy();
    await user.click(tab.getByRole('button', { name: 'Kindreds, 2 choices, none on' }));
    await user.click(tab.getByRole('switch', { name: 'Open every calling to every kindred' }));
    expect(await tab.findByRole('switch', { name: 'Humans gain a knack', checked: true })).toBeTruthy();
  });

  // Purpose: on set-up too a rule's ⓘ says its page and when it can change; a rule that locks says it can't once the
  // campaign starts (sitting C of #459).
  it('says the page and when a rule can change behind its ⓘ', async () => {
    fenRules({}, 'Fen Rules, Advanced');
    world.tables.library_entries.find((e) => e.pack_entry_id === 'long-road')!.data = { ...(world.tables.library_entries.find((e) => e.pack_entry_id === 'long-road')!.data as object), changeLater: 'lock' };
    const { user, setting } = await toSetUp('Fen Rules, Advanced');
    await user.click(setting.getByRole('button', { name: 'About The long road back' }));
    expect(within(screen.getByRole('dialog', { name: 'The long road back' })).getByText("p. 14. Can't change once the campaign starts.")).toBeTruthy();
  });

  // Purpose: Reset to the books' defaults on set-up puts the rules back and leaves a GM toolkit as the GM switched it, as
  // the Rules tab's Reset does (sitting C of #459).
  it('leaves a toolkit as it is on Reset to the books’ defaults', async () => {
    fenRules({}, 'Fen Rules, Advanced');
    const { user, setting } = await toSetUp('Fen Rules, Advanced');
    await user.click(setting.getByRole('switch', { name: 'The long road back' }));
    await user.click(setting.getByRole('switch', { name: 'Advice for the party', checked: true }));
    await user.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    expect(setting.getByRole('switch', { name: 'The long road back', checked: false })).toBeTruthy();
    expect(setting.getByRole('switch', { name: 'Advice for the party', checked: false })).toBeTruthy();
  });

  // Purpose: Reset to the books' defaults here too forgets a choice kept for a hidden follow-up, even when nothing else is changed.
  it('forgets a kept choice on Reset to the books’ defaults', async () => {
    fenRules({}, 'Fen Rules, Advanced');
    const { user, setting } = await toSetUp('Fen Rules, Advanced');
    const parent = () => setting.getByRole('switch', { name: 'Open every calling to every kindred' });
    await user.click(setting.getByRole('button', { name: /^Kindreds, / }));
    await user.click(parent());
    await user.click(setting.getByRole('switch', { name: 'Humans gain a knack' }));
    await user.click(parent());
    await user.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    await user.click(parent());
    expect(setting.getByRole('switch', { name: 'Humans gain a knack', checked: false })).toBeTruthy();
  });
});

describe('set-up step 3: a setting with no choices (Q4 of the sitting of 4 December, frame 62-8)', () => {
  // Purpose: set-up keeps the Rules tab's words for a setting with no optional rules, as built: "The setting. No
  // choices.", the one line, then its toolkit, on from the start; nothing else to choose.
  it('says it has no choices, its toolkit under it', async () => {
    attach('basic', 'Fen Rules, Basic', 'setting', {
      $parts: [{ id: 'core', name: 'Fighting', kind: 'rules' }, { id: 'things', name: 'Monsters, treasure and tables', kind: 'toolkit', startsOn: true }],
    }, [{ kind: 'item', data: { id: 'reed-punt', name: 'Reed punt', part: 'things' } }]);
    const { setting } = await toSetUp('Fen Rules, Basic');
    expect(setting.getByText('The setting. No choices.')).toBeTruthy();
    expect(setting.getByText('This setting has no optional rules. Its core rule is always on, and its GM toolkit is on.')).toBeTruthy();
    expect(setting.getByRole('switch', { name: 'Monsters, treasure and tables', checked: true })).toBeTruthy();
    expect(setting.queryAllByRole('button', { expanded: false })).toEqual([]);
  });
});
