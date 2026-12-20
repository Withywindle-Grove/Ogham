// @vitest-environment jsdom
// The kindred abilities line on the screens that draw a rule's row (spec kindred-abilities-line, seam 2; ticket #781;
// mockup december/73, frames 73-A1 and 73-A2, approved 2026-12-08), through the whole app on the fake database.
// Invented packs and names only: "Fen Rules", "Marsh Country"; kindreds Fenfolk, Hillfolk, Marsh-kin and "Children of
// the Drowned Lantern Marshes and Their Kin"; abilities Bog sight, Reed step, Lantern eye, Stone sense and others.
// What it checks:
//   * Rules for this campaign: the line under the source line, each opening (ka-5), no line for a rule that gives nothing;
//   * "and N more ›": a quiet button that opens the pop-up, each kindred then each ability with its words; ✕ closes it
//     and nothing is written (ka-3, ka-7);
//   * a setting's chapters on the Rules tab;
//   * set-up step 3, its source group and its chapter view, the line following the draft choice (ka-6).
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
const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];
const option = (id: string, name: string, more: Record<string, unknown> = {}): Entry => ({ kind: 'option', data: { id, name, default: 'off', changeLater: 'allow', choices: onOff, ...more } });
const ability = (name: string, note = `${name}: the pack's words.`) => ({ name, note });
const LONG_KIN = 'Children of the Drowned Lantern Marshes and Their Kin';

/** A pack in the GM's library, attached to the campaign with these choices. */
function attach(id: string, name: string, meta: Record<string, unknown>, entries: Entry[], choices: Record<string, string> = {}) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 3, source: '', notes: '', extra_meta: { id, ...meta }, updated_at: '2026-12-08T12:00:00Z' });
  for (const { kind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind, pack_entry_id: String(data.id), name: String(data.name), data });
  world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaignId, pack_id: id, pack_name: name, option_choices: choices, priority: world.tables.campaign_packs.length + 1 });
}

/** Page 73's five rules: a switch on, a switch off, three choices, the long line, a rule that gives nothing. */
const RULES: Entry[] = [
  option('open-lineages', 'Open lineages', { source: 'p. 12' }),
  option('hill-blood', 'Hill blood', { source: 'p. 13' }),
  option('old-pacts', 'Old pacts', { source: 'p. 14', default: 'closed', choices: [{ id: 'closed', name: 'Closed' }, { id: 'some', name: 'Some' }, { id: 'open', name: 'Open' }] }),
  option('drowned-compact', 'The drowned compact', { source: 'p. 15' }),
  option('torch-smoke', 'Torch smoke', { source: 'p. 16' }),
];
const KINDREDS: Entry[] = [
  {
    kind: 'race',
    data: {
      id: 'drowned-kin',
      name: LONG_KIN,
      optionalAbilities: { whenOption: 'drowned-compact=on', abilities: [ability('Bog sight', 'Sees through mist and murky water.'), ability('Reed step'), ability('Lantern eye')] },
    },
  },
  {
    kind: 'race',
    data: {
      id: 'fenfolk',
      name: 'Fenfolk',
      optionalAbilities: { whenOption: 'open-lineages=on', abilities: [ability('Bog sight'), ability('Reed step')] },
      byOption: { 'drowned-compact=on': { abilities: ['Mire walk', 'Eel grip', 'Still breath', 'Frog call', 'Reed weave', 'Mist step'].map((n) => ability(n)) } },
    },
  },
  { kind: 'race', data: { id: 'hillfolk', name: 'Hillfolk', byOption: { 'hill-blood=on': { abilities: [ability('Stone sense')] } } } },
  { kind: 'race', data: { id: 'marsh-kin', name: 'Marsh-kin', byOption: { 'old-pacts=open': { abilities: [ability('Reed step'), { name: 'Lantern eye' }] } } } },
];

/** Each line a rule's row says, in words. */
const linesOf = (row: HTMLElement) => [...row.querySelectorAll('.rule-row__gives')].map((line) => line.textContent);

/** The Rules tab, the named pack's group opened. */
async function openRules(fold: RegExp) {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Rules');
  const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
  const button = await rules.findByRole('button', { name: fold });
  if (button.getAttribute('aria-expanded') === 'false') await user.click(button);
  return { user, rules };
}

/** New campaign's step 3 with this pack picked. */
async function toSetUp(name: string) {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
  await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
  await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
  await user.click(await screen.findByRole('checkbox', { name: `Pick ${name}` }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Optional rules' });
  return { user };
}

describe('Rules for this campaign: the line on a rule’s row (73-A1)', () => {
  // Purpose: each rule that gives says so under its source line, opening with what the current choice does (ka-5), and
  // a rule that gives nothing has no line.
  it('says what each rule gives, under its source line', async () => {
    attach('fen', 'Fen Rules', {}, [...RULES, ...KINDREDS], { 'open-lineages': 'on', 'old-pacts': 'some' });
    const { rules } = await openRules(/^Optional rules: Fen Rules/);
    const row = (name: string) => rules.getByRole('group', { name });
    expect(linesOf(row('Open lineages'))).toEqual(['Also gives Fenfolk: Bog sight and Reed step.']);
    expect(linesOf(row('Hill blood'))).toEqual(['Turning it on also gives Hillfolk: Stone sense.']);
    expect(linesOf(row('Old pacts'))).toEqual(['Choosing Open also gives Marsh-kin: Reed step and Lantern eye.']);
    expect(linesOf(row('Torch smoke'))).toEqual([]);
    // Under the source line, the kindred's name bold.
    const line = row('Open lineages').querySelector('.rule-row__gives')!;
    expect(line.previousElementSibling?.className).toBe('rule-row__source');
    expect(within(line as HTMLElement).getByText('Fenfolk').tagName).toBe('B');
  });

  // Purpose: the line follows the rule's choice: switched on, an off switch's line says what it gives now.
  it('changes its opening when the choice changes', async () => {
    attach('fen', 'Fen Rules', {}, [...RULES, ...KINDREDS]);
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    expect(linesOf(rules.getByRole('group', { name: 'Hill blood' }))).toEqual(['Turning it on also gives Hillfolk: Stone sense.']);
    await user.click(within(rules.getByRole('group', { name: 'Hill blood' })).getByRole('switch'));
    await waitFor(() => expect(linesOf(rules.getByRole('group', { name: 'Hill blood' }))).toEqual(['Also gives Hillfolk: Stone sense.']));
  });

  // Purpose: a long line stops at its last whole name and ends "and N more ›", a quiet button that opens the whole list:
  // each kindred, then each ability with the pack's words (the name alone when it has none); ✕ closes it and nothing is
  // written (ka-3, ka-7; 73-A2).
  it('opens the whole list from “and N more ›”, and writes nothing', async () => {
    attach('fen', 'Fen Rules', {}, [...RULES, ...KINDREDS], { 'drowned-compact': 'on', 'old-pacts': 'open' });
    const before = JSON.stringify(world.tables.campaign_packs);
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    const row = rules.getByRole('group', { name: 'The drowned compact' });
    expect(linesOf(row)).toEqual([`Also gives ${LONG_KIN}: Bog sight, Reed step, Lantern eye; Fenfolk: Mire walk, Eel grip, and 4 more ›`]);
    const more = within(row).getByRole('button', { name: 'and 4 more ›' });
    expect(more.getAttribute('aria-haspopup')).toBe('dialog');
    await user.click(more);
    const popUp = within(await screen.findByRole('dialog', { name: 'The drowned compact also gives' }));
    expect(popUp.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([LONG_KIN, 'Fenfolk']);
    expect(popUp.getByText('Sees through mist and murky water.', { exact: false }).textContent).toBe('Bog sight. Sees through mist and murky water.');
    expect(popUp.getByText('Frog call.')).toBeTruthy();
    expect(popUp.getByText('Mist step.')).toBeTruthy();
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(JSON.stringify(world.tables.campaign_packs)).toBe(before);
    expect(screen.queryByText(/Saved/)).toBeNull();
  });

  // Purpose: an ability the pack gives no words shows its name alone in the pop-up (C5), and Escape closes it.
  it('shows an ability with no words by its name alone; Escape closes the pop-up', async () => {
    const many = { kind: 'race', data: { id: 'marsh-kin', name: 'Marsh-kin', byOption: { 'old-pacts=open': { abilities: ['Reed step', 'Lantern eye', 'Peat smoke', 'Heron call', 'Mud skin', 'Ditch sense', 'Eel tongue', 'Fog walk', 'Bog lore', 'Wet fire', 'Long wade'].map((name) => ({ name })) } } } };
    attach('fen', 'Fen Rules', {}, [...RULES, many], { 'old-pacts': 'open' });
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    await user.click(within(rules.getByRole('group', { name: 'Old pacts' })).getByRole('button', { name: /^and \d+ more ›$/ }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Old pacts also gives' }));
    expect(popUp.getByText('Long wade.').parentElement?.textContent).toBe('Long wade.');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

/** "Fen Rules" in the book's chapters: its kindred rules in one chapter, the kindreds in a rules part. */
function inChapters(choices: Record<string, string> = {}) {
  attach(
    'fen',
    'Fen Rules',
    { $groups: [{ id: 'kin', name: 'Kindreds' }], $parts: [{ id: 'traits', name: 'Kindreds and their traits', kind: 'rules', group: 'kin' }] },
    [option('open-lineages', 'Open lineages', { group: 'kin' }), option('torch-smoke', 'Torch smoke', { group: 'kin' }), { ...KINDREDS[1]!, data: { ...KINDREDS[1]!.data, part: 'traits' } }],
    choices,
  );
}

describe('a setting’s chapters: the same line (ka-6)', () => {
  // Purpose: on the Rules tab, a setting's chapter draws a rule's row with its line too.
  it('says what a rule gives in a chapter on the Rules tab', async () => {
    inChapters({ 'open-lineages': 'on' });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const setting = within(await screen.findByRole('region', { name: 'Fen Rules' }));
    await user.click(setting.getByRole('button', { name: /^Kindreds, / }));
    expect(linesOf(setting.getByRole('group', { name: 'Open lineages' }))).toEqual(['Also gives Fenfolk: Bog sight and Reed step.']);
    expect(linesOf(setting.getByRole('group', { name: 'Torch smoke' }))).toEqual([]);
  });

  // Purpose: set-up step 3's chapter view draws the line from the draft choices, and follows a change.
  it('says what a rule gives in a chapter on set-up step 3', async () => {
    inChapters();
    const { user } = await toSetUp('Fen Rules');
    const setting = within(screen.getByRole('region', { name: 'Fen Rules' }));
    const row = () => setting.getByRole('group', { name: 'Open lineages' });
    expect(linesOf(row())).toEqual(['Turning it on also gives Fenfolk: Bog sight and Reed step.']);
    await user.click(within(row()).getByRole('switch'));
    await waitFor(() => expect(linesOf(row())).toEqual(['Also gives Fenfolk: Bog sight and Reed step.']));
  });
});

describe('the “Change <rule>?” pop-up: who gains and loses abilities (ka-8; 73-A3)', () => {
  const asks = (id: string, name: string, more: Record<string, unknown> = {}) => option(id, name, { changeLater: 'warn', ...more });
  /** The pop-up's paragraphs, in order. */
  const wordsOf = (dialog: HTMLElement) => [...dialog.querySelectorAll('p')].map((p) => p.textContent);

  // Purpose: turning on a rule that asks first says, after the pop-up's own words and before its buttons, which
  // kindred gains which abilities.
  it('says who gains abilities when a rule that asks first is turned on', async () => {
    attach('fen', 'Fen Rules', {}, [asks('open-lineages', 'Open lineages'), ...KINDREDS]);
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    await user.click(rules.getByRole('switch', { name: 'Open lineages' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change Open lineages?' });
    const words = wordsOf(dialog);
    expect(words[0]).toMatch(/^Changing it mid-campaign can leave characters/);
    expect(words.at(-1)).toBe('Fenfolk characters gain Bog sight and Reed step.');
    // Before the buttons.
    const paragraph = within(dialog).getByText('Fenfolk characters gain Bog sight and Reed step.');
    expect(paragraph.compareDocumentPosition(within(dialog).getByRole('button', { name: 'Change to On' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose: turning it off says who loses them; the change, once made, writes and toasts as before (the toast unchanged).
  it('says who loses abilities when it is turned off, and the toast is unchanged', async () => {
    attach('fen', 'Fen Rules', {}, [asks('open-lineages', 'Open lineages'), ...KINDREDS], { 'open-lineages': 'on' });
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    await user.click(rules.getByRole('switch', { name: 'Open lineages' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change Open lineages?' });
    expect(wordsOf(dialog).at(-1)).toBe('Fenfolk characters lose Bog sight and Reed step.');
    await user.click(within(dialog).getByRole('button', { name: 'Change to Off' }));
    await waitFor(() => expect(world.tables.campaign_packs[0]?.option_choices).toEqual({ 'open-lineages': 'off' }));
    expect(await screen.findByText('Open lineages: Off')).toBeTruthy();
  });

  // Purpose: a change that moves an add-on with it counts what the add-on gave too: gains first, then losses, per
  // kindred, every name said (never cut).
  it('counts the add-on a change moves, gains first, every name said', async () => {
    const entries: Entry[] = [
      asks('old-pacts', 'Old pacts', { default: 'closed', choices: [{ id: 'closed', name: 'Closed' }, { id: 'open', name: 'Open' }] }),
      asks('hill-blood', 'Hill blood', { requires: { 'old-pacts': 'closed' } }),
      {
        kind: 'race',
        data: {
          id: 'hillfolk',
          name: 'Hillfolk',
          byOption: {
            'old-pacts=open': { abilities: ['Lantern eye', 'Peat smoke', 'Heron call', 'Mud skin', 'Ditch sense', 'Eel tongue', 'Fog walk', 'Bog lore'].map((n) => ability(n)) },
            'hill-blood=on': { abilities: [ability('Stone sense')] },
          },
        },
      },
    ];
    attach('fen', 'Fen Rules', {}, entries, { 'hill-blood': 'on' });
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    await user.click(within(rules.getByRole('group', { name: 'Choose Old pacts' })).getByRole('button', { name: 'Open' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change Old pacts?' });
    expect(wordsOf(dialog).slice(-2)).toEqual([
      'Hill blood goes back to Off with it.',
      'Hillfolk characters gain Lantern eye, Peat smoke, Heron call, Mud skin, Ditch sense, Eel tongue, Fog walk and Bog lore. Hillfolk characters lose Stone sense.',
    ]);
  });

  // Purpose: a change that gives and takes nothing adds no paragraph to the pop-up.
  it('adds no paragraph when nothing is gained or lost', async () => {
    attach('fen', 'Fen Rules', {}, [asks('torch-smoke', 'Torch smoke'), ...KINDREDS]);
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    await user.click(rules.getByRole('switch', { name: 'Torch smoke' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change Torch smoke?' });
    expect(within(dialog).queryByText(/characters (gain|lose)/)).toBeNull();
  });

  // Purpose: a rule that does not ask first gets no pop-up: it changes at once, shown by its switch, with no toast
  // (it moves nothing else; page 92 part 2, 92-6).
  it('opens no pop-up and no toast for a rule that does not ask first', async () => {
    attach('fen', 'Fen Rules', {}, [...RULES, ...KINDREDS]);
    const { user, rules } = await openRules(/^Optional rules: Fen Rules/);
    await user.click(rules.getByRole('switch', { name: 'Open lineages' }));
    await waitFor(() => expect(world.tables.campaign_packs[0]?.option_choices).toEqual({ 'open-lineages': 'on' }));
    await waitFor(() => expect(rules.getByRole('switch', { name: 'Open lineages' }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByText('Open lineages: On')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('set-up step 3: the line on a rule’s row (ka-6)', () => {
  // Purpose: set-up draws each rule's line from the picked pack's entries and the draft choices, the book's defaults
  // first, and a change of choice changes the line.
  it('says what each rule gives from the draft choices', async () => {
    attach('fen', 'Fen Rules', {}, [...RULES, ...KINDREDS]);
    const { user } = await toSetUp('Fen Rules');
    const row = (name: string) => screen.getByRole('group', { name });
    expect(linesOf(row('Open lineages'))).toEqual(['Turning it on also gives Fenfolk: Bog sight and Reed step.']);
    expect(linesOf(row('Old pacts'))).toEqual(['Choosing Open also gives Marsh-kin: Reed step and Lantern eye.']);
    expect(linesOf(row('Torch smoke'))).toEqual([]);
    await user.click(within(row('Old pacts')).getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(linesOf(row('Old pacts'))).toEqual(['Also gives Marsh-kin: Reed step and Lantern eye.']));
  });
});
