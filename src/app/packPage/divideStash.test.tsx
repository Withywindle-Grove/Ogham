// @vitest-environment jsdom
// The new Divide (#1882; docs/specs/pack-tab.md, PKT9; page 100, 100-P20, approved 2026-12-22), opened from the app's own
// Party Stash on the new Pack tab (#1881), on the stand-in database. Invented coins, names and things only (hard rule 2).
// Purposes:
//   1. Everyone in play has a circle on each thing, the Down too, the archived, the unapproved and the dead not.
//   2. The line at the top says what each gets and what stays, for two and for eight.
//   3. A tap marks, a second one takes the mark away, a tap on another moves it. No mark: the thing stays.
//   4. One change, one Undo: the toast's and the log's leave the same state.
//   5. A character who dies while it is open is left out, with words, and the next tap divides among the others.
//   6. A thing's condition shows. An unidentified thing keeps its face, and a player reads no type in its icon.
//   7. Divide says why it can't: nothing to divide, nobody left, offline, a stash that couldn't be read. Nothing is written.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../../core/commands.ts';
import { undoChange } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { ICON_SET } from '../../ui/iconSet.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { createAppRegistry } from '../commandRegistry.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const online = (value: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, value });

let world: FakeWorld;
let campaign = '';
let sam = '';
let stash = '';
let party: Record<string, string> = {};

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  window.history.replaceState(null, '', '/?new=pack');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  online(true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  online(true);
  window.history.replaceState(null, '', '/');
});

const actor = (name: string) => world.tables.actors.find((a) => a.id === party[name])!;
const thing = (id: string) => world.tables.inventory_lines.find((l) => l.id === id)!;
const purse = (of: 'stash' | string) => world.tables.purses.find((p) => (of === 'stash' ? p.location_id !== null : p.actor_id === party[of]))!.coins as Record<string, number>;
const divisions = () => world.tables.events.filter((e) => e.type === 'stash.divide' && !e.reverts_event_id);

/** Sam plays Wren; Tess plays the others. The stash holds `coins`, a candlestick and three vials. */
async function divideWorld(coins: Record<string, number>, others: string[] = ['Moss', 'Pell']) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const tess = world.addPerson('tess@lantern.example', 'Tess');
  campaign = world.addCampaign('The Ash Barrows', gm);
  party = { Wren: world.addCharacter(campaign, 'Wren', { ownerId: sam }) };
  for (const name of others) party[name] = world.addCharacter(campaign, name, { ownerId: tess });
  world.addMember(campaign, sam, 'player', party.Wren);
  world.addMember(campaign, tess, 'player', party[others[0]!]);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const currency = [
    { key: 'crown', label: 'crowns', unitName: 'crown', pluralName: 'crowns', valueInBase: 10 },
    { key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons', valueInBase: 1 },
  ];
  world.tables.library_entries.push({ id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules', death: { at: 0 }, currency } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  stash = world.tables.locations.find((l) => l.campaign_id === campaign && l.kind === 'stash')!.id as string;
  // The purse rows are made on the first read.
  world.signInAs(gm);
  await world.db.from('purses' as never).select('*');
  world.tables.purses.find((p) => p.location_id !== null)!.coins = coins;
  addThing('line-candlestick', 'Silver candlestick', { category: 'treasure' });
  addThing('line-vial', 'Green glass vial', { qty: 3, stack: 3 });
  world.signInAs(sam);
}

const addThing = (id: string, name: string, more: Record<string, unknown> = {}) =>
  world.tables.inventory_lines.push({
    id, campaign_id: campaign, actor_id: null, location_id: stash, library_entry_id: null, name, category: 'gear', weight_coin: 10, slots: null, stack: 1, qty: 1, container_line_id: null, equipped: false,
    how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null,
    pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z', ...more,
  });

async function openDivide() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
  await user.click(within(await screen.findByRole('dialog', { name: 'Party Stash' })).getByRole('button', { name: 'Divide' }));
  const sheet = await screen.findByRole('dialog', { name: 'Divide the stash' });
  await waitFor(() => expect(sheet.querySelector('.divide-stash__coin')).toBeTruthy());
  return { user, sheet };
}

const topLine = (sheet: HTMLElement) => sheet.querySelector('.divide-stash__coin')!.textContent!.trim();
const row = (sheet: HTMLElement, name: string) => within(sheet).getByRole('group', { name: `Who gets ${name}` });
const circles = (sheet: HTMLElement, name = 'Silver candlestick') => within(row(sheet, name)).getAllByRole('button');
const marked = (sheet: HTMLElement, name = 'Silver candlestick') => circles(sheet, name).filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('aria-label'));
const tap = (user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement, name: string) => user.click(within(sheet).getByRole('button', { name }));

describe('who has a circle', () => {
  it('each character in play has one, the Down too; the archived, the unapproved and the dead have none', async () => {
    // Purpose: nobody is chosen or taken out (pkb-14); Pell at 0 hit points shares.
    await divideWorld({ crown: 41 }, ['Moss', 'Pell', 'Orla', 'Fen', 'Dell']);
    Object.assign(actor('Pell'), { hp_current: 0, hp_max: 6 });
    actor('Orla').status = 'archived';
    actor('Fen').status = 'dead';
    actor('Dell').approval = 'pending';
    const { sheet } = await openDivide();
    expect(circles(sheet).map((b) => b.getAttribute('aria-label'))).toEqual(['Moss gets Silver candlestick', 'Pell gets Silver candlestick', 'Wren gets Silver candlestick']);
    expect(circles(sheet).map((b) => b.textContent)).toEqual(['M', 'P', 'W']);
    expect(within(sheet).queryByText('Who shares')).toBeNull();
    expect(sheet.querySelectorAll('button[disabled], button[aria-disabled]')).toHaveLength(0);
  });

  it('eight characters: two with one first letter have two letters each', async () => {
    // Purpose: with letters for portraits, Wren and Willow must not look the same.
    await divideWorld({ crown: 41, heron: 9 }, ['Ash', 'Corwin', 'Dell', 'Fen', 'Moss', 'Sedge', 'Willow']);
    const { sheet } = await openDivide();
    expect(circles(sheet).map((b) => b.textContent)).toEqual(['A', 'C', 'D', 'F', 'M', 'S', 'Wi', 'Wr']);
    expect(topLine(sheet)).toBe('Each gets 5 crowns, 1 heron. 1 crown and 1 heron stay.');
  });
});

describe('the line at the top', () => {
  it.each([
    ['two, one coin left', { crown: 41, heron: 6 }, ['Moss'], 'Each gets 20 crowns, 3 herons. 1 crown stays.'],
    ['two, nothing left', { crown: 40 }, ['Moss'], 'Each gets 20 crowns.'],
    ['three, too little to go round', { heron: 2 }, ['Moss', 'Pell'], '2 herons stay.'],
    ['no coin', {}, ['Moss'], 'No coin.'],
  ])('%s', async (_case, coins, others, words) => {
    // Purpose: the party reads what each gets and what stays before it divides.
    await divideWorld(coins as Record<string, number>, others);
    const { sheet } = await openDivide();
    expect(topLine(sheet)).toBe(words);
  });
});

describe('the marks', () => {
  it('a tap marks, another circle moves the mark, a second tap takes it away', async () => {
    // Purpose: one tap says who gets it, and there is a way back to "it stays".
    await divideWorld({});
    const { user, sheet } = await openDivide();
    expect(marked(sheet)).toEqual([]);
    await tap(user, sheet, 'Moss gets Silver candlestick');
    expect(marked(sheet)).toEqual(['Moss gets Silver candlestick']);
    await tap(user, sheet, 'Wren gets Silver candlestick');
    expect(marked(sheet)).toEqual(['Wren gets Silver candlestick']);
    await tap(user, sheet, 'Wren gets Silver candlestick');
    expect(marked(sheet)).toEqual([]);
    expect(marked(sheet, 'Green glass vial')).toEqual([]);
  });
});

describe('Divide', () => {
  const now = () => ({ stash: purse('stash'), wren: purse('Wren'), moss: purse('Moss'), pell: purse('Pell'), candlestick: thing('line-candlestick').actor_id, vial: thing('line-vial').actor_id });
  const BEFORE = { stash: { crown: 41, heron: 6 }, wren: {}, moss: {}, pell: {}, candlestick: null, vial: null };

  async function divided() {
    await divideWorld({ crown: 41, heron: 6 });
    const { user, sheet } = await openDivide();
    await tap(user, sheet, 'Moss gets Silver candlestick');
    await tap(user, sheet, 'Divide');
    await screen.findByText('Divided: 13 crowns and 2 herons each, 1 thing given.');
    expect(screen.queryByRole('dialog', { name: 'Divide the stash' })).toBeNull();
    expect(now()).toEqual({ stash: { crown: 2 }, wren: { crown: 13, heron: 2 }, moss: { crown: 13, heron: 2 }, pell: { crown: 13, heron: 2 }, candlestick: party.Moss, vial: null });
    expect(new Set(divisions().map((e) => e.request_id)).size).toBe(1);
    return user;
  }

  it('shares the coin and gives the marked thing in one change; the toast’s Undo puts all back', async () => {
    // Purpose: one tap, one change; the thing with no mark stays; one Undo.
    const user = await divided();
    await user.click(within(screen.getByText(/^Divided:/).closest('.toast') as HTMLElement).getByRole('button', { name: /Undo/ }));
    await waitFor(() => expect(now()).toEqual(BEFORE));
  });

  it('the log’s Undo leaves the same state', async () => {
    // Purpose: an Undo has two doors, and both lead to the state before.
    await divided();
    const newest = divisions().sort((a, b) => Number(b.seq) - Number(a.seq))[0]!;
    const undone = await act(() => runCommand(createAppRegistry(), world.db, { id: sam, roles: { [campaign]: 'player' } }, undoChange, { campaignId: campaign, eventId: String(newest.id), authorUserId: sam }));
    expect(undone.ok).toBe(true);
    expect(now()).toEqual(BEFORE);
  });

  it('two quick taps divide once', async () => {
    // Purpose: `stash.divide` runs once however fast the taps come.
    await divideWorld({ crown: 41 });
    const { sheet } = await openDivide();
    const button = within(sheet).getByRole('button', { name: 'Divide' });
    act(() => {
      button.click();
      button.click();
    });
    await screen.findByText(/^Divided:/);
    expect(purse('Wren')).toEqual({ crown: 13 });
    expect(new Set(divisions().map((e) => e.request_id)).size).toBe(1);
  });

  it('one who dies while it is open is left out, with words; the next tap divides among the others', async () => {
    // Purpose: the database refuses a dead sharer; the pop-up says who, takes the circle away, and keeps the other marks.
    await divideWorld({ crown: 41, heron: 6 });
    const { user, sheet } = await openDivide();
    await tap(user, sheet, 'Pell gets Silver candlestick');
    await tap(user, sheet, 'Moss gets Green glass vial');
    actor('Pell').status = 'dead';
    await tap(user, sheet, 'Divide');
    expect(await screen.findByText(/Pell is dead/)).toBeTruthy();
    expect(divisions()).toEqual([]);
    await waitFor(() => expect(circles(sheet).map((b) => b.textContent)).toEqual(['M', 'W']));
    expect([marked(sheet), marked(sheet, 'Green glass vial')]).toEqual([[], ['Moss gets Green glass vial']]);
    expect(topLine(sheet)).toBe('Each gets 20 crowns, 3 herons. 1 crown stays.');
    await user.keyboard('{Escape}');
    await tap(user, sheet, 'Divide');
    await screen.findByText('Divided: 20 crowns and 3 herons each, 1 thing given.');
    expect(now()).toMatchObject({ stash: { crown: 1 }, pell: {}, candlestick: null, vial: party.Moss });
  });

  it('coin that changed meanwhile is said and read again', async () => {
    // Purpose: nobody divides a sum that they did not see.
    await divideWorld({ crown: 41 });
    const { user, sheet } = await openDivide();
    world.tables.purses.find((p) => p.location_id !== null)!.coins = { crown: 9 };
    await tap(user, sheet, 'Divide');
    expect(await screen.findByText(/changed since/)).toBeTruthy();
    await waitFor(() => expect(topLine(sheet)).toBe('Each gets 3 crowns.'));
    expect(divisions()).toEqual([]);
  });
});

describe('what a row says', () => {
  it('a condition by its name, a count, and an unidentified thing’s face with a plain thing’s icon', async () => {
    // Purpose: a thing reads as it does on the Pack tab, and its icon tells a player no hidden type (hard rule 5).
    await divideWorld({});
    addThing('line-kettle', 'Copper kettle', { conditions: [{ custom: true, id: 'condition-dented', name: 'Dented', words: 'It leaks.' }] });
    addThing('line-stick', 'Pale stick', { category: 'wand', identified: false });
    addThing('line-wand', 'Wand of reeds', { category: 'wand' });
    const { sheet } = await openDivide();
    const words = (name: string) => row(sheet, name).closest('li')!.querySelector('.divide-stash__words')!;
    expect(words('Copper kettle').textContent).toContain('Dented');
    expect(words('Green glass vial').textContent).toContain('×3');
    expect(words('Pale stick').querySelector('path')!.getAttribute('d')).toBe(ICON_SET['swap-bag'].d);
    expect(words('Wand of reeds').querySelector('path')!.getAttribute('d')).toBe(ICON_SET['crystal-wand'].d);
  });
});

describe('why Divide can’t', () => {
  it('nothing marked and no coin; then nobody left; then offline: each is said and nothing is written', async () => {
    // Purpose: Divide stays a button and says why (hard rule 10).
    await divideWorld({});
    const { user, sheet } = await openDivide();
    await tap(user, sheet, 'Divide');
    expect(await screen.findByText(/^Nothing would move/)).toBeTruthy();
    await user.keyboard('{Escape}');
    online(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    await tap(user, sheet, 'Divide');
    expect(await screen.findByText(/^Dividing the stash needs/)).toBeTruthy();
    expect(divisions()).toEqual([]);
  });

  it('too little coin to go round and nothing marked: it says so and nothing is written', async () => {
    // Purpose: 2 herons among 3 share nothing; Divide explains, and writes no empty change.
    await divideWorld({ heron: 2 });
    const { user, sheet } = await openDivide();
    expect(topLine(sheet)).toBe('2 herons stay.');
    await tap(user, sheet, 'Divide');
    expect(await screen.findByText(/^Nothing would move/)).toBeTruthy();
    expect(divisions()).toEqual([]);
    expect([purse('stash'), purse('Wren'), purse('Moss'), purse('Pell')]).toEqual([{ heron: 2 }, {}, {}, {}]);
    expect([thing('line-candlestick').actor_id, thing('line-vial').actor_id]).toEqual([null, null]);
  });

  it.each(['purses', 'actors'] as const)('a stash that couldn’t be read (%s): it says so, never “No coin.”, and so does Divide', async (table) => {
    // Purpose: a failed read is not an empty stash, and Divide is no dead button then (hard rule 10).
    await divideWorld({ crown: 4 });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Pack');
    await user.click(await screen.findByRole('button', { name: /^Party Stash/ }));
    const page = await screen.findByRole('dialog', { name: 'Party Stash' });
    world.failTable(table, 'The river took the line');
    await user.click(within(page).getByRole('button', { name: 'Divide' }));
    const sheet = await screen.findByRole('dialog', { name: 'Divide the stash' });
    expect((await within(sheet).findByRole('alert')).textContent).toContain('The stash couldn’t be read.');
    expect(sheet.textContent).not.toContain('No coin.');
    await tap(user, sheet, 'Divide');
    await waitFor(() => expect(screen.getAllByText(/^The stash couldn’t be read/)).toHaveLength(2));
    expect(divisions()).toEqual([]);
  });

  it('with nobody left in play it says so', async () => {
    // Purpose: the GM's or a dead character's player can open it when the whole party has died.
    await divideWorld({ crown: 4 }, ['Moss']);
    const { user, sheet } = await openDivide();
    actor('Moss').status = 'dead';
    actor('Wren').status = 'dead';
    await tap(user, sheet, 'Divide');
    await screen.findByText(/is dead/);
    await waitFor(() => expect(topLine(sheet)).toBe('4 crowns stay.'));
    await user.keyboard('{Escape}');
    await tap(user, sheet, 'Divide');
    expect(await screen.findByText('Nobody is left to share the stash.')).toBeTruthy();
    expect(divisions()).toEqual([]);
  });
});
