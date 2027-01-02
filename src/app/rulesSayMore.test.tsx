// @vitest-environment jsdom
// The GM's Rules tab says more (page 134, december/134, approved 2027-01-02; rsm-1 to rsm-3), through the whole app on the
// fake database. Invented packs and names only.
// What it checks:
//   * #595: the ⓘ of a toolkit part and of a pick list says the pack's own words first, then what Off does; where the
//     pack has none, what Off does stands alone.
//   * #2634 (rsm-4, rsm-5, rsm-9): a rule whose stored choice its pack no longer has says so, marks nothing as chosen and
//     names the choice that really counts; its folds count it, open or closed; a pick is saved, also of that same choice;
//     the app never changes the stored choice by itself. Load's own rule: loadQuestion.test.tsx.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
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

/** The Rules tab of the campaign. */
async function openRules() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  return { user, rules: within(await screen.findByRole('region', { name: 'Rules for this campaign' })) };
}

describe('the ⓘ says the rule first, then what Off does (#595)', () => {
  const TOOLKIT_OFF = 'Off: these are offered nowhere. The core rule stays.';
  const PICK_OFF = 'Off: nobody new can pick it. A character who has it keeps it, and you are told.';

  /** The paragraphs of the pop-up that a row's ⓘ opens, in order. */
  async function behind(name: string) {
    attach(
      'fen',
      'Fen Rules',
      'setting',
      {
        $groups: [
          { id: 'kin', name: 'Kindreds' },
          { id: 'allowed-kin', name: 'Allowed kindreds', parentId: 'kin', mode: 'pickMany', of: 'races' },
          { id: 'far-kin', name: 'Far kindreds', parentId: 'kin', mode: 'pickMany', of: 'races' },
        ],
        $parts: [
          { id: 'traits', name: 'Kindreds and their traits', kind: 'rules', group: 'kin', blurb: 'Where each kindred comes from.', notes: 'A kindred is picked once.', source: 'p. 20' },
          { id: 'advice', name: 'Advice for the party', kind: 'toolkit', group: 'kin', startsOn: true, blurb: 'Who carries the light.', notes: 'Read it aloud.', source: 'p. 148' },
          { id: 'reeds', name: 'Tables of reeds', kind: 'toolkit', group: 'kin' },
        ],
      },
      [
        option('open-callings', 'Open every calling to every kindred', { group: 'kin' }),
        { kind: 'race', data: { id: 'fen-folk', name: 'Fen-folk', part: 'traits', group: 'allowed-kin' } },
        { kind: 'race', data: { id: 'far-folk', name: 'Far-folk', group: 'far-kin' } },
      ],
    );
    const { user, rules } = await openRules();
    await user.click(await rules.findByRole('button', { name: /^Kindreds, / }));
    await user.click(rules.getByRole('button', { name: `About ${name}` }));
    return [...(await screen.findByRole('dialog', { name })).querySelectorAll('p')].map((p) => p.textContent);
  }

  // Purpose: a toolkit part says what the pack says of it, with the page, before the smaller line about Off (rsm-1).
  it('says a toolkit part’s own words and page first', async () => {
    expect(await behind('Advice for the party')).toEqual(['Who carries the light.', 'Read it aloud.', 'p. 148', TOOLKIT_OFF]);
  });

  // Purpose: a list of kindreds says the words of the core rule it belongs to, with the page, before the line about Off (rsm-2).
  it('says the words of the rule that a pick list belongs to first', async () => {
    expect(await behind('Allowed kindreds')).toEqual(['Where each kindred comes from.', 'A kindred is picked once.', 'p. 20', PICK_OFF]);
  });

  // Purpose: where the pack has no words, or a list belongs to no rule, the line about Off stands alone: the app writes
  // no words of its own (rsm-3).
  it.each([
    ['Tables of reeds', TOOLKIT_OFF],
    ['Far kindreds', PICK_OFF],
  ])('says what Off does alone for %s', async (name, off) => {
    expect(await behind(name)).toEqual([off]);
  });
});

describe('a choice that the pack no longer has (#2634)', () => {
  const gone = (until: string) => `Your choice is no longer in the pack. Pick again. Until then: ${until}.`;
  const ways = { default: 'light', choices: [{ id: 'light', name: 'Light' }, { id: 'detailed', name: 'Detailed' }] };
  const stored = (pack = 'fen') => world.tables.campaign_packs.find((l) => l.id === `link-${pack}`)!.option_choices as Record<string, string>;
  const row = (name: string) => within(screen.getByRole('group', { name: new RegExp(`^${name}(, nothing picked yet)?$`) }));
  const pressed = (name: string) => row(name).getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

  /** A setting in chapters: a pick-one, and a fold of two switches, one on by default. */
  function fen(choices: Record<string, string>, more: Record<string, unknown> = {}) {
    attach(
      'fen',
      'Fen Rules',
      'setting',
      { $groups: [{ id: 'road', name: 'Adventuring' }, { id: 'fights', name: 'Other fights', parentId: 'road' }], $parts: [{ id: 'moving', name: 'Moving', kind: 'rules', group: 'road' }] },
      [
        option('carrying', 'Carrying', { part: 'moving', ...ways, ...more }),
        option('charging', 'Charging in', { group: 'fights', default: 'on' }),
        option('mud', 'Fighting in mud', { group: 'fights' }),
      ],
      choices,
    );
  }

  // Purpose: the rule says so and marks nothing, a switch as its two choices; the chapter says how many while it is closed
  // and open, and so does the fold; the choice it names is the one in force; nothing stored has moved.
  it('says so on the rule and on its closed folds, and names the choice in force', async () => {
    const before = { carrying: 'bulk', charging: 'lifted', mud: 'off' };
    fen(before);
    const { user, rules } = await openRules();
    const chapter = () => rules.getByRole('button', { name: /^Adventuring, / });
    await rules.findByRole('button', { name: /^Adventuring, / });
    expect(chapter().getAttribute('aria-expanded')).toBe('false');
    expect(within(chapter()).getByText('2 to pick again')).toBeTruthy();
    await user.click(chapter());
    expect(within(chapter()).getByText('2 to pick again')).toBeTruthy();
    const fold = rules.getByRole('button', { name: /^Other fights, / });
    expect(within(fold).getByText('1 to pick again')).toBeTruthy();
    await user.click(fold);
    expect(row('Carrying').getByText(gone('Light'))).toBeTruthy();
    expect(row('Charging in').getByText(gone('On'))).toBeTruthy();
    expect(row('Charging in').queryByRole('switch')).toBeNull();
    expect([pressed('Carrying'), pressed('Charging in')]).toEqual([[], []]);
    expect(row('Fighting in mud').queryByText(/no longer in the pack/)).toBeNull();
    const setting = (await loadCampaignSetting(world.db, gm, campaignId))!;
    expect([setting.choices.carrying, setting.choices.charging]).toEqual(['light', 'on']);
    expect(stored()).toEqual(before);
  });

  // Purpose: a pick takes the line and the count away, also where the GM picks the choice that counted until then.
  it('saves the pick, also of the choice that counted until then', async () => {
    fen({ carrying: 'bulk' });
    const { user, rules } = await openRules();
    await user.click(await rules.findByRole('button', { name: /^Adventuring, / }));
    await user.click(row('Carrying').getByRole('button', { name: 'Light' }));
    await waitFor(() => expect(stored().carrying).toBe('light'));
    await waitFor(() => expect(row('Carrying').queryByText(/no longer in the pack/)).toBeNull());
    expect(pressed('Carrying')).toEqual(['Light']);
    expect(rules.queryByText(/to pick again/)).toBeNull();
  });

  // Purpose: a rule that can't change once the campaign starts still takes the one pick it asks for, then is locked again.
  it('lets a locked rule be picked again, once', async () => {
    fen({ carrying: 'bulk' }, { changeLater: 'lock' });
    const { user, rules } = await openRules();
    await user.click(await rules.findByRole('button', { name: /^Adventuring, / }));
    await user.click(row('Carrying').getByRole('button', { name: 'Detailed' }));
    await waitFor(() => expect(pressed('Carrying')).toEqual(['Detailed']));
    await user.click(row('Carrying').getByRole('button', { name: 'Light' }));
    expect(await screen.findByText(/Carrying can't change once the campaign has started\./)).toBeTruthy();
    expect(stored().carrying).toBe('detailed');
  });

  // Purpose: a choice kept under the rule's old id counts the same, and the pick goes under its new one.
  it('reads a lost choice under the rule’s old id', async () => {
    fen({ loads: 'bulk' }, { replaces: ['loads'] });
    const { user, rules } = await openRules();
    await user.click(await rules.findByRole('button', { name: /^Adventuring, / }));
    await user.click(row('Carrying').getByRole('button', { name: 'Light' }));
    await waitFor(() => expect(stored().carrying).toBe('light'));
    await waitFor(() => expect(row('Carrying').queryByText(/no longer in the pack/)).toBeNull());
  });

  // Purpose: a pack without parts says it on its one fold, and the row does not also say that it was changed.
  it('says so for a pack without parts', async () => {
    attach('moss', 'Moss Rules', 'setting', {}, [option('beds', 'Moss beds', ways)], { beds: 'bulk' });
    const { user, rules } = await openRules();
    const fold = await rules.findByRole('button', { name: /^Optional rules: Moss Rules, 1 rule, none changed/ });
    expect(within(fold).getByText('1 to pick again')).toBeTruthy();
    await user.click(fold);
    expect(row('Moss beds').getByText(gone('Light'))).toBeTruthy();
    expect(row('Moss beds').queryByText(/changed/)).toBeNull();
  });

  // Purpose: a supplement says it on its Optional rules fold and on the heading the rule is under; an adventure's own rule
  // counts on the Adventures fold only while its adventure is allowed, when its row shows.
  it('says so for a supplement and for an adventure’s own rule', async () => {
    const meta = {
      $groups: [{ id: 'water', name: 'Water' }],
      $parts: [{ id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' }, { id: 'river', name: 'Up the Slow River', kind: 'adventure' }, { id: 'abbey', name: 'The Drowned Abbey', kind: 'adventure' }],
    };
    attach('zine', 'The Reed Zine', 'homebrew', meta, [
      option('sharp-reeds', 'Sharp reeds', { part: 'reed-1', group: 'water' }),
      option('rising', 'Rising water', { part: 'river' }),
      option('bells', 'Drowned bells', { part: 'abbey' }),
    ], { 'sharp-reeds': 'sometimes', '$part:river': 'on', rising: 'sometimes', bells: 'sometimes' });
    const { user, rules } = await openRules();
    const fold = await rules.findByRole('button', { name: /^Optional rules, 1/ });
    expect(within(fold).getByText('1 to pick again')).toBeTruthy();
    expect(within(rules.getByRole('button', { name: /^Adventures, 2/ })).getByText('1 to pick again')).toBeTruthy();
    await user.click(fold);
    expect(within(rules.getByRole('heading', { name: /^Water/ })).getByText('1 to pick again')).toBeTruthy();
  });

  // Purpose: where two packs offer one topic, its card says it for the pack that decides, ticks nothing, and the other
  // pack's rule asks nothing.
  it('says so on the card of a shared topic', async () => {
    attach('moss', 'Moss Rules', 'setting', {}, [option('moss-ties', 'Ties', { ...ways, ruleKey: 'ties' })], { 'moss-ties': 'bulk' });
    attach('silt', 'Silt Rules', 'setting', {}, [option('silt-ties', 'Ties', { ...ways, ruleKey: 'ties' })], { 'silt-ties': 'bulk' });
    const { user, rules } = await openRules();
    const head = await rules.findByRole('button', { name: /^Ties, nothing picked yet/ });
    expect(within(head).getByText(gone('Light'))).toBeTruthy();
    expect(rules.getAllByText('1 to pick again')).toHaveLength(1);
    const card = within(rules.getByRole('group', { name: 'Choice for ties' }));
    expect(card.getAllByRole('button', { pressed: false })).toHaveLength(4);
    await user.click(card.getByRole('button', { name: 'Silt Rules, Light' }));
    await waitFor(() => expect(stored('silt')['silt-ties']).toBe('light'));
    await waitFor(() => expect(rules.queryByText(/to pick again|no longer in the pack/)).toBeNull());
    expect(stored('moss')['moss-ties']).toBe('bulk');
  });

  // Purpose: Reset to the books' defaults is the GM's own act, so it settles a lost choice too.
  it('takes the line away on Reset to the books’ defaults', async () => {
    fen({ carrying: 'bulk' });
    const { user, rules } = await openRules();
    await rules.findByText('1 to pick again');
    await user.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    await waitFor(() => expect(stored().carrying).toBe('light'));
    await waitFor(() => expect(rules.queryByText('1 to pick again')).toBeNull());
  });
});
