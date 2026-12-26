// @vitest-environment jsdom
// A carried item's powers with uses in the Abilities book of the new Player tab (#2220; docs/specs/player-tab.md, PLT5;
// 99-P10, 99-P36), on the app's own page, on the stand-in database with the real commands. Invented names only (hard
// rule 2): Wren, a Reed scout, carries the Thornhilt blade (its power known) and a Bone horn not yet known for what it
// is, which holds two powers. Its layout is tests/layout/itemPowersInBook.spec.ts's.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../../core/commands.ts';
import { giveAway, tellItem } from '../../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { registry } from '../services.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const POWER = 'Thornhilt blade: Bolster courage';
const BOLSTER = { name: 'Bolster courage', note: 'Casts Unmake fear', uses: { count: 2, per: 'day' } };
const GEESE = { name: 'Call the geese', note: 'Three geese come', uses: { count: 2, per: 'rest' } };
const HUSH = { name: 'Hush the reeds', note: 'The reeds fall still', uses: { count: 1, per: 'day' } };

let world: FakeWorld;
let campaign = '';
let wren = '';
let gm = '';
let sam = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], saveCategories: [{ key: 'R', name: 'Save vs river' }] });
  entry('class', 'reed-scout', 'Reed scout', { progression: [{ level: 1, hitDice: '1d6', thac0: 19, saves: { R: 12 } }], abilities: [{ name: 'Read the water', note: 'Knows a ford.' }] });
  entry('item', 'thornhilt-blade', 'Thornhilt blade', { category: 'weapon', abilities: [BOLSTER] });
  entry('item', 'horn-07', 'Bone horn', { category: 'gear', startsUnidentified: true, abilities: [GEESE, HUSH] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'reed-scout', level: 1, xp: 0 }] });
  world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [], spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, pins: [], version: 1 });
  world.addMember(campaign, sam, 'player', wren);
  const line = (id: string, name: string, entryId: string, category: string, data: Record<string, unknown>, more: Record<string, unknown> = {}) =>
    world.tables.inventory_lines.push({
      id, campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: `entry-${entryId}`, name, category, weight_coin: 10, slots: null, stack: 1, qty: 1,
      container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: data, source_pack_id: 'pack-fen', source_entry_id: entryId,
      charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved',
      per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z', revealed_fields: [], ...more,
    });
  line('line-blade', 'Thornhilt blade', 'thornhilt-blade', 'weapon', { abilities: [BOLSTER] });
  line('line-horn', 'Bone horn', 'horn-07', 'gear', {}, { identified: false });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const play = () => world.tables.character_play[0]!;
const blade = () => ({ id: 'line-blade', carrier: { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false }, version: 1 });
const asSam = () => ({ id: sam, roles: { [campaign]: 'player' as const } });

/** The Abilities book open over the new Player tab, for Wren's player or in the GM's view of them. */
async function openBook(as: 'player' | 'gm' = 'player') {
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'View Wren’s sheet' }));
  }
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(screen.getByRole('button', { name: 'Abilities' }));
  const book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
  await book.findByRole('button', { name: 'Read the water' });
  return { user, book };
}

/** The powers of items that the open book names. */
const powersIn = (book: Awaited<ReturnType<typeof openBook>>['book']) => book.queryAllByRole('button', { name: /^(Thornhilt blade|Bone horn): / }).map((b) => b.textContent);
const page = () => within(document.querySelector<HTMLElement>('.open-book__page')!);
const uses = (name = POWER) => page().getByRole('group', { name: new RegExp(`^${name}: `) }).getAttribute('aria-label');

describe('a carried item’s power in the Abilities book (#2220)', () => {
  // Purpose: the power stands in the book under "<item>: <power>", and its page holds its words and its uses.
  it('has its name, which says the item, its words and its uses', async () => {
    const { user, book } = await openBook();
    await waitFor(() => expect(powersIn(book)).toEqual([POWER]));
    await user.click(book.getByRole('button', { name: POWER }));
    expect(page().getByRole('heading', { name: POWER })).toBeTruthy();
    expect(page().getByText('Casts Unmake fear')).toBeTruthy();
    expect(page().getByText('Uses per day')).toBeTruthy();
    expect(uses()).toBe(`${POWER}: 2 of 2 left`);
  });

  // Purpose: a green mark spends a use and a ring gives it back, kept under the name that the left and a rest read.
  it('spends a use and gives it back on its page', async () => {
    const { user, book } = await openBook();
    await user.click(await book.findByRole('button', { name: POWER }));
    await user.click(page().getByRole('button', { name: `Use ${POWER}` }));
    await waitFor(() => expect(uses()).toBe(`${POWER}: 1 of 2 left`));
    await waitFor(() => expect(play().uses_spent).toEqual({ [POWER]: 1 }));
    await user.click(page().getByRole('button', { name: `Give back a use of ${POWER}` }));
    await waitFor(() => expect(uses()).toBe(`${POWER}: 2 of 2 left`));
    await waitFor(() => expect(play().uses_spent).toEqual({}));
  });

  // Purpose: its star pins it as today's page did, so it then stands at the left with Use.
  it('is pinned by its star and then stands at the left', async () => {
    const { user, book } = await openBook();
    await user.click(await book.findByRole('button', { name: `Pin ${POWER} to top` }));
    await waitFor(() => expect(play().pins).toEqual([{ kind: 'trait', key: POWER }]));
    await user.click(book.getByRole('button', { name: 'Close' }));
    expect(await within(await screen.findByRole('region', { name: 'Pinned' })).findByRole('button', { name: `Use ${POWER}` })).toBeTruthy();
  });

  // Purpose: a pin made before this change still works: its row spends a use, the book shows that count, and its star is on.
  it('keeps a pin made before, with one count at the left and in the book', async () => {
    play().pins = [{ kind: 'trait', key: POWER }];
    const { user, book } = await openBook();
    expect(await book.findByRole('button', { name: `Unpin ${POWER}` })).toBeTruthy();
    await user.click(book.getByRole('button', { name: 'Close' }));
    await user.click(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: `Use ${POWER}` }));
    await waitFor(() => expect(play().uses_spent).toEqual({ [POWER]: 1 }));
    await user.click(screen.getByRole('button', { name: 'Abilities' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Abilities' })).getByRole('button', { name: POWER }));
    await waitFor(() => expect(uses()).toBe(`${POWER}: 1 of 2 left`));
  });

  // Purpose: once the item is given away its power leaves the book at once, even with its page open, and the rest stays.
  it('leaves the open book when the item is given away', async () => {
    const { user, book } = await openBook();
    await user.click(await book.findByRole('button', { name: POWER }));
    const gone = await runCommand(registry, world.db, asSam(), giveAway, { line: blade(), qty: 1, of: 1, to: 'the ferryman' });
    expect(gone.ok).toBe(true);
    await waitFor(() => expect(powersIn(book)).toEqual([]));
    expect(document.body.textContent).not.toContain(BOLSTER.name);
    expect(book.getByRole('button', { name: 'Read the water' })).toBeTruthy();
  });
});

describe('a power the player may not know (hard rule 5)', () => {
  // Purpose: while the horn is unidentified, nothing on the player's screen holds a word of its powers.
  it('is nowhere in the book of an item not identified', async () => {
    const { book } = await openBook();
    await waitFor(() => expect(powersIn(book)).toEqual([POWER]));
    for (const words of [GEESE.name, GEESE.note, HUSH.name, HUSH.note]) expect(document.body.textContent).not.toContain(words);
  });

  // Purpose: once the GM tells one power, that one stands in the book and the other stays unnamed, on every page read.
  it('shows the one power the GM tells and nothing of the other', async () => {
    world.signInAs(gm);
    const told = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, tellItem, {
      line: { ...blade(), id: 'line-horn' },
      fact: 'ability:1',
    });
    expect(told.ok).toBe(true);
    const { user, book } = await openBook();
    await waitFor(() => expect(powersIn(book)).toEqual([POWER, 'Bone horn: Hush the reeds']));
    await user.click(book.getByRole('button', { name: 'Bone horn: Hush the reeds' }));
    expect(page().getByText(HUSH.note)).toBeTruthy();
    for (const words of [GEESE.name, GEESE.note]) expect(document.body.textContent).not.toContain(words);
  });

  // Purpose: a one-off that still waits for the GM gives no power, as on today's page.
  it('gives none for an item that waits for the GM', async () => {
    world.tables.inventory_lines.find((l) => l.id === 'line-blade')!.approval = 'pending';
    const { book } = await openBook();
    expect(powersIn(book)).toEqual([]);
  });

  // Purpose: the GM's view of the player shows what the player sees, so it names no untold power either.
  it('is left out of the GM’s view of the player too', async () => {
    const { book } = await openBook('gm');
    await waitFor(() => expect(powersIn(book)).toEqual([POWER]));
    expect(document.body.textContent).not.toContain(GEESE.name);
  });
});
