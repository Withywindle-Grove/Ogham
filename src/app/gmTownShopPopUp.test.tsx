// @vitest-environment jsdom
// The GM's pop-up of a town's shop (#2260; docs/specs/town.md, TWN7; twn-20, twn-25, twn-45, twn-58; mockup M50, approved
// 2026-12-27), on the stand-in database. Invented names and words only (hard rule 2). In plain words:
//   * the picture's parts: the merchant, who is here, the shut make, the order, "Buys used items", no Leave;
//   * each change is kept, says so, and its Undo puts it back: the stock, the price, the share, the buying, an item added;
//   * Clear puts the book's price back, and stands only where the GM set one; a wrong number changes nothing;
//   * an eye turns and turns back; a make opened is one that players read;
//   * the chance stands in the details, and the book's words on used items, on a price and on a friend stay readable;
//   * a hidden service with an item has an eye, one without has none;
//   * the Pack tab's list and form add to the shop, and to nobody's pack;
//   * offline nothing is sent; a shop that can't be read says so, and Try again reads it.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import type { CurrentUser } from '../core/commands.ts';
import { loadOpenShop, loadTownShop, merchantShop } from '../modules/requests/townShops.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addTownShops, NETMAKER, STORES, type TownShopOptions, type TownShopWorld } from '../testing/townShopWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmTownShopPopUp } from './GmTownShopPopUp.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let ids: { campaign: string; gm: string; sam: string; jo: string; wren: string };
let town: TownShopWorld;
const user = userEvent.setup();

async function open(key = NETMAKER, options: TownShopOptions = {}, before: () => void = () => undefined) {
  town = await addTownShops(world, ids, { forGm: true, ...options });
  before();
  world.signInAs(ids.gm);
  const gm = { id: ids.gm, roles: { [ids.campaign]: 'gm' } } as CurrentUser;
  const onClose = vi.fn();
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm} campaignId={ids.campaign}>
        <GmTownShopPopUp db={world.db} user={gm} campaign={{ id: ids.campaign, name: 'The Low Marsh' }} townId={town.townId} shopKey={key} onClose={onClose} />
      </CampaignLog>
    </ToastHost>,
  );
  return onClose;
}
const shopNow = async (shop = merchantShop('old-moss')) => (await loadTownShop(world.db, { campaignId: ids.campaign, townId: town.townId, shop }))!.shop!;
const rowNow = async (itemId: string, make = 'plain') => (await shopNow()).trades[0]!.rows.find((r) => r.itemId === itemId && r.make === make);
const undo = async () => user.click(await screen.findByRole('button', { name: 'Undo' }));
const stock = (name: string) => screen.findByRole('switch', { name: `${name}, in stock` });
const price = (name: string, words: string) => screen.findByRole('button', { name: `Price of ${name}: ${words}` });
const goOffline = () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  window.dispatchEvent(new Event('offline'));
};

beforeEach(() => {
  forgetCampaignSetting();
  world = createFakeDb();
  const gm = world.addPerson('gm@lantern.example', 'Greta');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Low Marsh', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player');
  ids = { campaign, gm, sam, jo, wren };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  clearCampaignStores(world.db, null);
});

describe('what the GM reads', () => {
  // Purpose (M50): the parts of the picture, and no Leave.
  it('has the merchant, who is here, the makes, the order and the used items', async () => {
    const onClose = await open();
    expect(await screen.findByRole('dialog', { name: '4. The Netmaker' })).toBeTruthy();
    expect(await screen.findByText('Old Moss')).toBeTruthy();
    expect(await screen.findByText('Wren and Briar are here.')).toBeTruthy();
    expect(screen.getByText(/Nets hang from every beam/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Moon-dipped, not shown to players' })).toBeTruthy();
    expect(screen.queryByText(/^Ordered by/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tarred' }));
    expect(await screen.findByText(/^Ordered by Wren, ready day \d+$/)).toBeTruthy();
    expect(screen.getByText('28 gp')).toBeTruthy();
    expect(await price('Eel knife', '12 gp')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Buys used items' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Leave' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Purpose (twn-58): what no field holds stays readable: on used items, and the book's rule on a friend; the person's own box is on the town's page.
  it('keeps the book’s words on what the pack cannot hold', async () => {
    await open();
    expect(await screen.findByText('He pays half for nets and boat gear, and nothing for swords.')).toBeTruthy();
    expect(screen.getByText(/He takes a fifth less/)).toBeTruthy();
    expect(screen.queryByText('He hums when he lies.')).toBeNull();
  });

  // Purpose (twn-45): a thing with a chance starts out of stock, and its chance stands in its details; a player's never has it.
  it('has the chance of a thing in its details', async () => {
    await open();
    expect((await stock('Weir lens')).getAttribute('aria-checked')).toBe('false');
    await user.click(screen.getByRole('link', { name: 'Weir lens' }));
    const details = await screen.findByRole('dialog', { name: 'Weir lens' });
    expect(within(details).getByText('Chance')).toBeTruthy();
    expect(within(details).getByText('2-in-6')).toBeTruthy();
    expect(within(details).getByText('A river pebble ground flat.')).toBeTruthy();
  });

  // Purpose (L7's other side): the GM reads the true name of a thing that players know by its face, and its worth in the form.
  it('names a thing by its true name, and a price in the book’s words', async () => {
    await open(STORES);
    await user.click(await price('Bell of the Drowned King', 'Ask'));
    expect(await screen.findByText('The book says: 900 gp')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Price of Bell of the Drowned King' })).getByRole('button', { name: 'Close' }));
    await user.click(await price('Net mending', 'Ask'));
    expect(await screen.findByText('The book says: by the job')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });
});

describe('what the GM changes', () => {
  // Purpose: one switch, in or out; its Undo puts the stock back, and quick taps end where the last one left it.
  it('turns the stock, and Undo turns it back', async () => {
    await open();
    await user.click(await stock('Hand net'));
    expect(await screen.findByText('Hand net: not in stock')).toBeTruthy();
    expect((await rowNow('hand-net'))!.inStock).toBe(false);
    await undo();
    await waitFor(async () => expect((await rowNow('hand-net'))!.inStock).toBe(true));
    await waitFor(async () => expect((await stock('Hand net')).getAttribute('aria-checked')).toBe('true'));
    await user.dblClick(await stock('Hand net'));
    await waitFor(async () => expect((await stock('Hand net')).getAttribute('aria-checked')).toBe('true'));
    expect((await rowNow('hand-net'))!.inStock).toBe(true);
  });

  // Purpose: − and + and typed digits set the price; Clear puts the book's back; Undo puts the GM's back.
  it('sets a price, clears it, and undoes that', async () => {
    await open();
    await user.click(await price('Hand net', '4 gp'));
    const form = await screen.findByRole('dialog', { name: 'Price of Hand net' });
    expect(within(form).getByText('The book’s price: 4 gp')).toBeTruthy();
    expect(within(form).queryByRole('button', { name: 'Clear' })).toBeNull();
    await user.click(within(form).getByRole('button', { name: 'Lower gp' }));
    await user.clear(within(form).getByLabelText('sp'));
    await user.type(within(form).getByLabelText('sp'), '5');
    await user.click(within(form).getByRole('button', { name: 'Set' }));
    await user.click(await price('Hand net', '3 gp, 5 sp'));
    await user.click(await screen.findByRole('button', { name: 'Clear' }));
    expect(await price('Hand net', '4 gp')).toBeTruthy();
    expect((await rowNow('hand-net'))!.priceSet).toBe(false);
    const toast = await screen.findByText('Hand net has the book’s price again');
    expect(toast).toBeTruthy();
    const undos = screen.getAllByRole('button', { name: 'Undo' });
    await user.click(undos[undos.length - 1]!);
    expect(await price('Hand net', '3 gp, 5 sp')).toBeTruthy();
  });

  // Purpose: a number that does not fit is said and nothing is sent; no coins at all is free.
  it('refuses a wrong number, and takes a price of nothing', async () => {
    await open();
    await user.click(await price('Hand net', '4 gp'));
    const gold = await screen.findByLabelText('gp');
    await user.clear(gold);
    await user.type(gold, '4.5');
    await user.click(screen.getByRole('button', { name: 'Set' }));
    expect(await screen.findByText('Write a whole number, 0 to 999,999.')).toBeTruthy();
    expect((await rowNow('hand-net'))!.priceSet).toBe(false);
    await user.clear(gold);
    await user.type(gold, '0');
    await user.click(screen.getByRole('button', { name: 'Set' }));
    expect(await price('Hand net', 'Free')).toBeTruthy();
  });

  // Purpose (the last review, 27; hard rule 10): with no coins in the setting a price can't be set: the tap says why, and
  // no form opens that could only fail.
  it('says that a price needs coins where the setting names none', async () => {
    await open(NETMAKER, {}, () => {
      for (const entry of world.tables.library_entries.filter((e) => e.kind === 'rulesSet')) entry.data = { ...(entry.data as object), currency: [] };
    });
    await user.click((await screen.findAllByRole('button', { name: /^Price of Hand net: / }))[0]!);
    expect(await screen.findByText('This setting names no coins.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Price of Hand net' })).toBeNull();
  });

  // Purpose: the used items: the switch and the share, each with its Undo.
  it('stops buying, and pays another share', async () => {
    await open();
    await user.click(await screen.findByRole('button', { name: 'Share of the price it pays: 50%' }));
    await user.click(await screen.findByRole('button', { name: 'Raise Percent' }));
    await user.click(screen.getByRole('button', { name: 'Set' }));
    expect(await screen.findByRole('button', { name: 'Share of the price it pays: 51%' })).toBeTruthy();
    await undo();
    expect(await screen.findByRole('button', { name: 'Share of the price it pays: 50%' })).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: 'Buys used items' }));
    expect(await screen.findByText('The shop doesn’t buy used items')).toBeTruthy();
    expect((await shopNow()).buys).toBe(false);
  });

  // Purpose: the eye of a make decides what players read; the eye of the shop closes it to them.
  it('shows a make and hides the shop', async () => {
    await open();
    const forWren = async () => {
      world.signInAs(ids.sam);
      const read = (await loadOpenShop(world.db, { campaignId: ids.campaign, who: ids.wren, key: NETMAKER }))!.shop;
      world.signInAs(ids.gm);
      return read;
    };
    await user.click(await screen.findByRole('button', { name: 'Moon-dipped, not shown to players' }));
    await user.click(screen.getByRole('switch', { name: 'Show players: Moon-dipped' }));
    expect(await screen.findByRole('button', { name: 'Moon-dipped' })).toBeTruthy();
    await waitFor(async () => expect((await forWren())!.trades[0]!.makes.map((m) => m.name)).toContain('Moon-dipped'));
    await user.click(screen.getByRole('switch', { name: 'Show players: 4. The Netmaker' }));
    // Wren stands in it and reads it on (#2243): the eye is what the town keeps for everyone else.
    const kept = () => (world.tables.places.find((p) => p.id === town.townId)!.town as Record<string, { shown: boolean }>)[NETMAKER]!.shown;
    await waitFor(() => expect(kept()).toBe(false));
    expect(screen.getByRole('switch', { name: 'Show players: 4. The Netmaker' }).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose (TWN2): players ask at a shop that is a place of the campaign, so opening its eye makes the place, once.
  it('makes the place in the campaign when its eye opens', async () => {
    const rows = () => world.tables.places.filter((p) => p.pack_entry_id === NETMAKER.slice('place:'.length) && !p.undone);
    const made = () => rows().length;
    // The test world has the place made: here it is taken back first.
    await open(NETMAKER, {}, () => rows().forEach((p) => (p.undone = true)));
    const eye = await screen.findByRole('switch', { name: 'Show players: 4. The Netmaker' });
    expect(made()).toBe(0);
    await user.click(eye);
    await waitFor(() => expect(eye.getAttribute('aria-checked')).toBe('false'));
    expect(made()).toBe(0);
    await user.click(eye);
    await waitFor(() => expect(made()).toBe(1));
    const kept = () => (world.tables.places.find((p) => p.id === town.townId)!.town as Record<string, { shown: boolean }>)[NETMAKER]!.shown;
    await waitFor(() => expect(kept()).toBe(true));
    await user.click(eye);
    await waitFor(() => expect(kept()).toBe(false));
    await user.click(eye);
    await waitFor(() => expect(kept()).toBe(true));
    expect(made()).toBe(1);
  });

  // Purpose (#2264, Hidden lines): a line that names an item has an eye; one with none is the GM's alone.
  it('opens a hidden service that names an item', async () => {
    await open();
    expect(await screen.findByText('A night of not looking')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Show players: A night of not looking' })).toBeNull();
    const eye = await screen.findByRole('switch', { name: 'Show players: Charm sewn into a boot' });
    await user.click(eye);
    await waitFor(() => expect(world.tables.place_row_shows.some((r) => String(r.row_id).includes('charm') && !r.undone)).toBe(true));
    expect(eye.getAttribute('aria-checked')).toBe('true');
  });
});

describe('Add an item', () => {
  // Purpose: the Pack tab's list adds to the picked make, says so, and Undo takes it out; nothing lands in a pack.
  it('adds an item of the list', async () => {
    await open();
    await user.click(await screen.findByRole('button', { name: 'Add an item: Nets' }));
    const list = await screen.findByRole('dialog', { name: 'Add an item' });
    expect(within(list).getAllByText('In this shop').length).toBe(4);
    await user.click(within(list).getByRole('button', { name: 'Add Lamp oil' }));
    expect(await screen.findByText('Added Lamp oil to the shop')).toBeTruthy();
    expect((await rowNow('lamp-oil'))!.added).toBe(true);
    expect(within(list).queryByRole('button', { name: 'Add Lamp oil' })).toBeNull();
    expect(world.tables.inventory_lines).toHaveLength(0);
    await undo();
    await waitFor(async () => expect(await rowNow('lamp-oil')).toBeUndefined());
  });

  // Purpose: the Pack tab's own form writes a thing that no list has, with its price; there is no How many.
  it('adds an item that the GM writes', async () => {
    await open();
    await user.click(await screen.findByRole('button', { name: 'Add an item: Nets' }));
    await user.type(await screen.findByLabelText('Search items'), 'Eel hook');
    await user.click(await screen.findByRole('button', { name: 'Make “Eel hook”' }));
    const form = await screen.findByRole('dialog', { name: 'Custom item' });
    expect(within(form).queryByLabelText('How many')).toBeNull();
    await user.type(within(form).getByLabelText(/^Value/), '7');
    await user.click(within(form).getByRole('button', { name: 'Add' }));
    expect(await price('Eel hook', '7 cp')).toBeTruthy();
    expect(world.tables.inventory_lines).toHaveLength(0);
    await user.click(screen.getByRole('link', { name: 'Eel hook' }));
    expect(await screen.findByRole('dialog', { name: 'Eel hook' })).toBeTruthy();
  });
});

describe('without a connection', () => {
  // Purpose: a tap offline changes nothing and says why.
  it('changes nothing offline', async () => {
    await open();
    const net = await stock('Hand net');
    act(goOffline);
    await user.click(net);
    expect(await screen.findByText('You’re offline')).toBeTruthy();
    expect(net.getAttribute('aria-checked')).toBe('true');
    expect((await rowNow('hand-net'))!.stockSet).toBe(false);
  });

  // Purpose: a shop that can't be read says so, and Try again reads it.
  it('says that it could not read the shop', async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    let broken = true;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (broken && name === 'town_shop_for_gm' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args)) });
    await open();
    expect(await screen.findByText(/^Couldn’t read this shop/)).toBeTruthy();
    broken = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await stock('Hand net')).toBeTruthy();
  });
});
