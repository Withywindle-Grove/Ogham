// @vitest-environment jsdom
// The GM's stock as the book's table, in a shop's sheet (loop 5b piece J, TC10; spec docs/specs/town-rest.md "Piece J"
// and seam 1, "the sheet (G, H, I, J)"; page 19 TW8j, TW8k form (B), TW8, TW3, approved ap-13). Invented shop and
// things only, on the stand-in database. In plain words:
//   * a short shop: the book's table with every thing, "In stock today", no find field; the heads Item, Price,
//     Availability, Stocked?; a thing with no chance and one with availability in words show an empty cell and "?";
//   * a flip writes today's answer (`stock.set`) at once with Undo; Reset writes one line with one Undo;
//   * the table and the ask card show the same answer (one record); a player's `stock.set` is refused;
//   * sixty things: a find field, "To decide today", the two folds; a find narrows; none; 999 of a coin; a failed read
//     with Try again; a pack's shop lists its own lines, its price winning; a town of unknown size;
//   * the thing's name opens its entry, with where it is sold.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { resetStock, setStock } from '../modules/requests/shopStock.ts';
import type { StockShop } from '../modules/requests/stockTable.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { LogView } from './LogView.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { StockTable } from './StockTable.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let playerId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const player = (): CurrentUser => ({ id: playerId, roles: { [campaign]: 'player' } }) as CurrentUser;

const STALL: StockShop = { stockKey: 'stall', pack: null };
const MARKET: StockShop = { stockKey: 'place:market', pack: { packId: 'pack-set', entryId: 'market' } };

type Item = { id: string; name: string; value?: Record<string, number>; availability?: unknown; forSale?: boolean };
const SHORT: Item[] = [
  { id: 'rope', name: 'A coil of rope', value: { heron: 1 }, availability: { chance: '3-in-6' } },
  { id: 'lantern', name: 'Brass lantern', value: { heron: 12 }, availability: { rarity: 'uncommon' } },
  { id: 'eel-traps', name: 'Eel traps', value: { heron: 4 }, availability: 'waterside towns only' },
  { id: 'bandages', name: 'Bandages', value: { bit: 2 }, availability: { chance: 'always' } },
  { id: 'spyglass', name: 'A very long name for a thing the market sometimes has, when the barges are in from upriver', value: { crown: 999 }, availability: { chance: '1-in-6' } },
  { id: 'wheel', name: 'Carriage wheel', value: { crown: 6 }, availability: { where: ['City'] } },
];

function seed(items: readonly Item[], shopLines?: readonly Record<string, unknown>[]) {
  world.tables.packs.push({ id: 'pack-set', owner_user_id: gmId, campaign_id: null, name: 'Reed Rules', kind: 'setting', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-set', campaign_id: campaign, pack_id: 'pack-set', pack_name: 'Reed Rules', option_choices: {}, priority: 1 });
  for (const item of items) world.tables.library_entries.push({ id: `entry-${item.id}`, pack_id: 'pack-set', kind: 'item', pack_entry_id: item.id, name: item.name, data: { ...item } });
  if (shopLines) world.tables.library_entries.push({ id: 'entry-market-goods', pack_id: 'pack-set', kind: 'shop', pack_entry_id: 'market-goods', name: 'Market goods', data: { name: 'Market goods', locationId: 'market', stock: shopLines } });
}

function show(shop: StockShop = STALL, townSize: string | null = 'small town') {
  render(
    <ToastHost>
      <StockTable db={world.db} user={gm()} campaignId={campaign} shop={shop} townSize={townSize} />
    </ToastHost>,
  );
}

const rowOf = (name: string) => screen.getAllByRole('row').find((r) => within(r).queryAllByRole('cell')[0]?.textContent === name)!;
const stateOf = (name: string) => within(rowOf(name)).getByRole('radiogroup').getAttribute('aria-label');
const lines = (type: string) => world.tables.events.filter((e) => e.type === type && e.campaign_id === campaign);
/** The log's Undo (the door LogView uses) on the newest line of one type: `undoChange` on that line's id. */
const logUndo = (type: string) => runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(lines(type).at(-1)!.id), authorUserId: gmId });

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  playerId = world.addPerson('wren@lantern.example', 'Wren');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.addMember(campaign, playerId, 'player');
  world.signInAs(gmId);
  forgetCampaignSetting();
});
afterEach(cleanup);

describe("The GM's stock as the book's table (piece J, TC10)", () => {
  // Purpose (TW3, tn-5, tn-6): a short shop's table carries every thing, its heads in order; Availability shows only a
  // die's chance or "Always"; a thing with no chance and one with availability in words show an empty cell and "?";
  // a thing not sold in a town this size is off; 999 of a coin and a very long name are drawn whole.
  it('draws a short shop as one table, every thing in it', async () => {
    seed(SHORT);
    show();
    const table = await screen.findByRole('table', { name: 'Things for sale' });
    expect(screen.getByRole('heading', { name: 'In stock today' })).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Item', 'Price', 'Availability', 'Stocked?']);
    expect(within(table).getAllByRole('row')).toHaveLength(SHORT.length + 1);
    const cells = (name: string) => within(rowOf(name)).getAllByRole('cell').map((c) => c.textContent);
    expect(cells('A coil of rope').slice(0, 3)).toEqual(['A coil of rope', '1 heron', '3-in-6']);
    expect(cells('Brass lantern').slice(2, 3)).toEqual(['']);
    expect(cells('Eel traps').slice(2, 3)).toEqual(['']);
    expect(cells('Bandages').slice(2, 3)).toEqual(['Always']);
    expect(cells(SHORT[4]!.name).slice(1, 3)).toEqual(['999 crown', '1-in-6']);
    expect(stateOf('Brass lantern')).toBe('Brass lantern, stocked today: not decided');
    expect(stateOf('Eel traps')).toBe('Eel traps, stocked today: not decided');
    expect(within(rowOf('Bandages')).getByRole('radio', { name: 'In stock' }).getAttribute('aria-checked')).toBe('true');
    expect(within(rowOf('Carriage wheel')).getByRole('radio', { name: 'Not in stock' }).getAttribute('aria-checked')).toBe('true');
  });

  // Purpose (seam 1; page 92 part 2, 92-6): a flip writes today's answer at once with no toast (its switch glows and the
  // row reads the answer); the log's Undo on its line puts the thing back on "?".
  it('writes a flip for today with no toast, and the log’s Undo puts the thing on "?"', async () => {
    seed(SHORT);
    show();
    const user = userEvent.setup();
    await screen.findByRole('table');
    await user.click(within(rowOf('A coil of rope')).getByRole('radio', { name: 'In stock' }));
    await waitFor(() => expect(stateOf('A coil of rope')).toBe('A coil of rope, stocked today'));
    expect(screen.queryByText('A coil of rope: in stock today')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(lines('stock.set')).toHaveLength(1);
    expect(world.tables.shop_stock.filter((r) => !r.undone).map((r) => [r.service_id, r.item_id, r.day, r.answer])).toEqual([['stall', 'rope', 1, 'in']]);
    expect(await logUndo('stock.set')).toMatchObject({ ok: true });
    await waitFor(() => expect(world.tables.shop_stock.filter((r) => !r.undone && r.item_id === 'rope').map((r) => r.answer)).not.toContain('in'));
  });

  // (The "Undo on one flip leaves a later flip of another thing" case is the log's own test below: 'the log’s Undo on one
  // flip leaves a later flip of another thing'. The toast it used to run on is gone, page 92 part 2.)

  // Purpose (review bug 2): with the table open, the day turns; the next flip writes the new day, never the day the table first read.
  it('writes the new day after the day turns with the table open', async () => {
    seed(SHORT);
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
          <StockTable db={world.db} user={gm()} campaignId={campaign} shop={STALL} townSize="small town" />
        </CampaignLog>
      </ToastHost>,
    );
    const user = userEvent.setup();
    await screen.findByRole('table');
    // The clock moves on two whole days (the stand-in's day is 86 400 seconds), and the log says something changed.
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 2 * 86400;
    window.dispatchEvent(new Event('focus'));
    await waitFor(async () => {
      await user.click(within(rowOf('A coil of rope')).getByRole('radio', { name: 'In stock' }));
      expect(world.tables.shop_stock.filter((r) => !r.undone && r.item_id === 'rope').map((r) => r.day)).toEqual([3]);
    });
  });

  // Purpose (seam 1; page 92 part 2, 92-7): Reset writes one line for every thing with a chance, with no toast (every row
  // reads "?"), and the log's one Undo puts the answers back.
  it('resets in one line, with no toast and one log Undo', async () => {
    seed(SHORT);
    await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'rope', day: 1, answer: 'in' });
    await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'spyglass', day: 1, answer: 'out' });
    show();
    const user = userEvent.setup();
    await screen.findByRole('table');
    expect(stateOf('A coil of rope')).toBe('A coil of rope, stocked today');
    await user.click(screen.getByRole('button', { name: "Reset today's stock" }));
    // One log line: the reset's row changes are one request.
    await waitFor(() => expect(stateOf('A coil of rope')).toBe('A coil of rope, stocked today: not decided'));
    expect(new Set(lines('stock.reset').map((e) => e.request_id)).size).toBe(1);
    expect(screen.queryByText('Stock reset: 2 things back on “?”')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(await logUndo('stock.reset')).toMatchObject({ ok: true });
    // The log is outside the table, so the answers are read from the stored rows (the table reads them again when opened).
    await waitFor(() => expect(world.tables.shop_stock.filter((r) => !r.undone).map((r) => [r.item_id, r.answer]).sort()).toEqual([['rope', 'in'], ['spyglass', 'out']]));
  });

  // Purpose (review of #784, finding 1): Reset's Undo takes back this Reset, even when the first row it could name is
  // already on "?" from an earlier Reset (the database writes no event on a row the Reset leaves as it is).
  it('the log’s Undo on a Reset puts back what this Reset changed, with a row already on "?" first', async () => {
    seed(SHORT);
    await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'rope', day: 1, answer: 'in' });
    await runCommand(registry, world.db, gm(), resetStock, { campaignId: campaign, serviceId: 'stall', day: 1, itemIds: ['rope'] });
    await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'spyglass', day: 1, answer: 'in' });
    show();
    const user = userEvent.setup();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: "Reset today's stock" }));
    await waitFor(() => expect(world.tables.shop_stock.filter((r) => !r.undone && r.item_id === 'spyglass').map((r) => r.answer)).toEqual(['undecided']));
    expect(await logUndo('stock.reset')).toMatchObject({ ok: true });
    await waitFor(() => expect(world.tables.shop_stock.filter((r) => !r.undone && r.item_id === 'spyglass').map((r) => r.answer)).toEqual(['in']));
    expect(world.tables.shop_stock.filter((r) => !r.undone && r.item_id === 'rope').map((r) => r.answer)).toEqual(['undecided']);
  });

  // Purpose (seam 2 by the log's door, story 41; review of #784, finding 4): the log's Undo on the rope's flip puts the
  // rope back on "?" and leaves a later flip of another thing as it is.
  it('the log’s Undo on one flip leaves a later flip of another thing', async () => {
    seed(SHORT);
    await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'rope', day: 1, answer: 'in' });
    await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'spyglass', day: 1, answer: 'out' });
    const user = userEvent.setup();
    render(
      <ToastHost>
        <LogView db={world.db} user={gm()} campaignId={campaign} />
      </ToastHost>,
    );
    await user.click(await screen.findByRole('checkbox', { name: /Verbose/ }));
    // Newest first: the rope's flip is the second line.
    const flips = await screen.findAllByRole('button', { name: /^You changed something/ });
    expect(flips).toHaveLength(2);
    await user.click(flips[1]!);
    await user.click(await screen.findByRole('button', { name: /^Undo: / }));
    const live = () => world.tables.shop_stock.filter((r) => !r.undone && r.answer !== 'undecided').map((r) => [r.item_id, r.answer]);
    await waitFor(() => expect(live()).toEqual([['spyglass', 'out']]));
  });

  // Purpose (seam 1): the table and the ask card show the same answer: what the ask card's flip writes (stock.set for the
  // shop's key and the day) is the table's answer; a player's stock.set is refused.
  it('reads the ask card’s record; a player can’t set it', async () => {
    seed(SHORT);
    // The ask card's flip, as RequestCard writes it: the shop's stock key, the thing's pack id, the campaign's day.
    await runCommand(registry, world.db, gm(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'lantern', day: 1, answer: 'out' });
    world.signInAs(playerId);
    expect(await runCommand(registry, world.db, player(), setStock, { campaignId: campaign, serviceId: 'stall', itemId: 'lantern', day: 1, answer: 'in' })).toMatchObject({ ok: false });
    world.signInAs(gmId);
    show();
    await screen.findByRole('table');
    expect(within(rowOf('Brass lantern')).getByRole('radio', { name: 'Not in stock' }).getAttribute('aria-checked')).toBe('true');
  });

  // Purpose (TW8, form B): sixty things: a find field, "To decide today" over the things to decide, and the two folds
  // with their counts; a find narrows to the matches, folds and all.
  it('folds a long shop and finds in it', async () => {
    const decide = Array.from({ length: 7 }, (_, i) => ({ id: `net-${i}`, name: `Net ${i + 1}`, value: { bit: 3 }, availability: { chance: '2-in-6' } }));
    const always = Array.from({ length: 50 }, (_, i) => ({ id: `candle-${i}`, name: `Candle ${i + 1}`, value: { bit: 1 }, availability: { chance: 'always' } }));
    const city = Array.from({ length: 3 }, (_, i) => ({ id: `cart-${i}`, name: `Cart ${i + 1}`, value: { crown: 6 }, availability: { where: ['City'] } }));
    seed([...decide, ...always, ...city]);
    show();
    const user = userEvent.setup();
    await screen.findByRole('table', { name: 'Things for sale' });
    expect(screen.getByRole('heading', { name: 'To decide today' })).toBeTruthy();
    expect(within(screen.getByRole('table', { name: 'Things for sale' })).getAllByRole('row')).toHaveLength(8);
    expect(screen.getByText('Always to be had')).toBeTruthy();
    // Four names, in the setting's order, then the ellipsis.
    expect(screen.getByText(/^50 things, all on: Candle \d+, Candle \d+, Candle \d+, Candle \d+…$/)).toBeTruthy();
    expect(screen.getByText('Not sold in a small town')).toBeTruthy();
    expect(screen.getByText('3 things, all off: Cart 1, Cart 2, Cart 3')).toBeTruthy();
    await user.type(screen.getByRole('searchbox', { name: 'Find something by name' }), 'cart');
    expect(within(screen.getByRole('table', { name: 'Things for sale' })).getAllByRole('row')).toHaveLength(4);
    expect(screen.queryByText('Always to be had')).toBeNull();
  });

  // Purpose: a shop with nothing for sale says so, and has no table and no Reset.
  it('says so when the shop lists nothing', async () => {
    seed([]);
    show();
    await screen.findByText('This shop lists nothing for sale.');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: "Reset today's stock" })).toBeNull();
  });

  // Purpose (seam 1): a failed read says so with Try again, and Try again reads the stock.
  it('says a failed read, and reads again on Try again', async () => {
    seed(SHORT);
    const from = world.db.from.bind(world.db) as unknown as (table: string) => unknown;
    const failing: Record<string, unknown> = {};
    Object.assign(failing, { select: () => failing, eq: () => failing, then: (done: (r: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) });
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'shop_stock' ? failing : from(table))) as unknown as typeof world.db.from);
    show();
    await screen.findByText("Couldn't read this shop's stock. Check your connection and try again.");
    spy.mockRestore();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('table', { name: 'Things for sale' });
  });

  // Purpose (sh-2): a pack's shop lists its own lines in its order, under its own name, its price and availability winning.
  it('lists a pack’s shop’s own lines', async () => {
    seed(SHORT, [{ itemRef: 'reed:bandages', price: { bit: 3 }, availability: { chance: '4-in-6' } }, { itemRef: 'rope' }]);
    show(MARKET);
    const table = await screen.findByRole('table', { name: 'Market goods' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(rowOf('Bandages')).getAllByRole('cell').map((c) => c.textContent).slice(0, 3)).toEqual(['Bandages', '3 bit', '4-in-6']);
    expect(within(rowOf('A coil of rope')).getAllByRole('cell').map((c) => c.textContent).slice(0, 3)).toEqual(['A coil of rope', '1 heron', '3-in-6']);
  });

  // Purpose (#2063): a pack's shop lists a thing its line names by `itemId`, beside one named by `itemRef`, in its order.
  it.fails('lists a thing a pack’s shop names by its itemId', async () => {
    seed(SHORT, [{ itemId: 'bandages', price: { bit: 3 } }, { itemRef: 'reed:rope' }]);
    show(MARKET);
    const rows = within(await screen.findByRole('table', { name: 'Market goods' })).getAllByRole('row');
    expect(rows.slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent).slice(0, 2))).toEqual([['Bandages', '3 bit'], ['A coil of rope', '1 heron']]);
  });

  // Purpose (tn-6): in a town of unknown size a thing sold by size shows an empty cell and rests on "?".
  it('leaves a thing sold by size on "?" in a town of unknown size', async () => {
    seed(SHORT);
    show(STALL, null);
    await screen.findByRole('table');
    expect(within(rowOf('Carriage wheel')).getAllByRole('cell')[2]!.textContent).toBe('');
    expect(stateOf('Carriage wheel')).toBe('Carriage wheel, stocked today: not decided');
  });

  // Purpose (story 64, TW8b): the thing's name opens its entry, where its rarity is said; ✕ closes it.
  it('opens a thing’s entry from its name', async () => {
    seed(SHORT);
    show();
    const user = userEvent.setup();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Brass lantern' }));
    const entry = await screen.findByRole('dialog');
    expect(within(entry).getByText('Uncommon')).toBeTruthy();
    expect(within(entry).getByText('12 heron')).toBeTruthy();
  });

  // Purpose (cef-9; review of PR 713, nit 2): a thing with no price, no availability and nothing else opens to "Your
  // setting says nothing more", not to its name alone.
  it('says nothing more for a thing with nothing to say', async () => {
    seed([...SHORT, { id: 'reed-whistle', name: 'Reed whistle' }]);
    show();
    const user = userEvent.setup();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Reed whistle' }));
    const entry = await screen.findByRole('dialog');
    expect(within(entry).getByText(/Your setting says nothing more/)).toBeTruthy();
  });
});
