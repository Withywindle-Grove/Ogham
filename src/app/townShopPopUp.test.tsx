// @vitest-environment jsdom
// The pop-up of a town's shop (#2259; docs/specs/town.md, TWN7 and TWN8; mockups M42, M81, M89, M113, M121 to M123 and M138,
// approved 2026-12-27 and 28), on the stand-in database. Invented names and words only (hard rule 2). In plain words:
//   * L7: what a thing really is, a make that is shut and a row that is not shown are nowhere in the page, nor on the
//     device after the pop-up closed;
//   * L8: another player's store holds nothing of a purchase;
//   * the first open make is picked, and another make has its own prices;
//   * the button has the price of the whole count; a double tap pays once; the purse follows; Undo puts it back;
//   * too little coin, another price and out of stock buy nothing and say why, and the row is then as the answer says;
//   * offline a tap says so and sends nothing; a shop that can't be read says so, and Try again reads it;
//   * nothing for sale; a common shop with no place's words; a price in the book's words has no button; 99 at most.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { addTownShops, NETMAKER, SHOP_SECRETS, STORES, type TownShopOptions, type TownShopWorld } from '../testing/townShopWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { TownShopPopUp } from './TownShopPopUp.tsx';
import { usePlayersScene } from './useCampaignStore.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let ids: { campaign: string; gm: string; sam: string; jo: string; wren: string };
let town: TownShopWorld;
const user = userEvent.setup();

async function given(options: TownShopOptions = {}) {
  town = await addTownShops(world, ids, options);
  world.signInAs(ids.sam);
}
const player = (id: string) => ({ id, roles: { [ids.campaign]: 'player' } }) as CurrentUser;
function open(key = NETMAKER) {
  const onClose = vi.fn();
  const page = render(
    <ToastHost>
      <CampaignLog db={world.db} user={player(ids.sam)} campaignId={ids.campaign}>
        <TownShopPopUp db={world.db} user={player(ids.sam)} campaignId={ids.campaign} townId={town.townId} shopKey={key} character={{ id: ids.wren, name: 'Wren', campaignId: ids.campaign, ownerUserId: ids.sam }} onClose={onClose} />
      </CampaignLog>
    </ToastHost>,
  );
  return { ...page, onClose };
}
/** Every call of one name to the database from now on, each a moment on its way; `answer` stands in for it. */
function watchCalls(name: string, answer?: () => Promise<unknown>) {
  const rpc = world.db.rpc.bind(world.db) as (called: string, args?: unknown) => unknown;
  const seen: unknown[] = [];
  Object.assign(world.db, {
    rpc: (called: string, args?: unknown) => {
      if (called !== name) return rpc(called, args);
      seen.push(args);
      if (answer) return answer();
      const call = rpc(called, args) as PromiseLike<unknown>;
      const answered = call.then.bind(call);
      return Object.assign(call, { then: (done: () => unknown, failed: () => unknown) => new Promise((resolve) => setTimeout(resolve, 60)).then(() => answered(done, failed)) });
    },
  });
  return seen;
}
const pays = (name: string) => screen.findByRole('button', { name });
const purseOf = () => world.tables.purses.find((p) => p.actor_id === ids.wren)!.coins as Record<string, number>;
const linesOf = () => world.tables.inventory_lines.filter((l) => l.actor_id === ids.wren && !l.undone && Number(l.qty) > 0).map((l) => `${String(l.name)} ×${Number(l.qty)}`);
const goOffline = () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  window.dispatchEvent(new Event('offline'));
};

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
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

describe('what a player may read in a shop', () => {
  // Purpose (L7): no hidden fact reaches the page, by its row or by its details, and none stays on the device afterwards.
  it('shows a thing by its face alone, and nothing of a shut make or a row not shown', async () => {
    await given();
    const seen = watchCalls('town_shop_for_players');
    const { unmount } = open();
    await screen.findByText(/Nets hang from every beam/);
    await user.click(await screen.findByRole('link', { name: 'Green bell' }));
    expect(await screen.findByRole('dialog', { name: 'Green bell' })).toBeTruthy();
    const page = document.body.innerHTML;
    for (const secret of SHOP_SECRETS) expect(page).not.toContain(secret);
    expect(seen).toHaveLength(1);
    unmount();
    const kept = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
    for (const words of [...SHOP_SECRETS, 'Green bell', 'Eel knife']) expect(kept).not.toContain(words);
  });

  // Purpose (L8): the other player at the same counter learns nothing of the purchase from their own store.
  it('tells another player nothing of a purchase', async () => {
    await given();
    const { unmount } = open();
    await user.click(await pays('Buy Green bell ×1, 9 gp'));
    await waitFor(() => expect(linesOf()).toEqual(['Green bell ×1']));
    unmount();
    world.signInAs(ids.jo);
    let read = '';
    // The things in every pack are open to every player, as they were: they are left out.
    const Other = () => {
      const { value } = usePlayersScene(world.db, ids.jo, ids.campaign);
      if (value) read = JSON.stringify({ ...value, shared: { ...value.shared, inventory: null } }, (_key, v: unknown) => (v instanceof Map || v instanceof Set ? [...v] : v));
      return <p>{value ? 'read' : 'waits'}</p>;
    };
    render(<Other />);
    await screen.findByText('read');
    expect(read).toContain('Wren');
    for (const words of ['Green bell', 'ought', '"gp"', ...SHOP_SECRETS]) expect(read).not.toContain(words);
  });

  // Purpose (M81, M138): the number and name of the place, its shown words, who is here, the first open make picked.
  it('draws the place, who is here, the makes and the purse', async () => {
    await given();
    open();
    expect(await screen.findByRole('dialog', { name: '4. The Netmaker' })).toBeTruthy();
    expect(await screen.findByText(/Nets hang from every beam/)).toBeTruthy();
    expect(screen.getByText('Briar is here.')).toBeTruthy();
    expect(await screen.findByText('Purse: 64 gp, 9 sp')).toBeTruthy();
    const makes = within(await screen.findByRole('group', { name: 'How it is made' }));
    expect(makes.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Plain', 'true'], ['Tarred', 'false']]);
    expect(await pays('Buy Eel knife ×1, 6 gp')).toBeTruthy();
    await user.click(makes.getByRole('button', { name: 'Tarred' }));
    expect(await pays('Buy Eel knife ×1, 12 gp')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Buy Eel knife ×1, 6 gp' })).toBeNull();
  });

  // Purpose (M89): a common shop has no words of the place where the character stands, nobody "here", and no number. A row
  // with no sum of coins, or out of stock, has Ask and no button that pays (#2261).
  it('draws a common shop, with a price in the book’s words and Ask for it', async () => {
    await given({ more: 60 });
    open(STORES);
    expect(await screen.findByRole('dialog', { name: 'Stores' })).toBeTruthy();
    const table = within(await screen.findByRole('table', { name: 'For sale today' }));
    expect(table.getAllByRole('row').length).toBeGreaterThan(60);
    expect(screen.queryByText(/Nets hang/)).toBeNull();
    expect(screen.queryByText('Briar is here.')).toBeNull();
    const rowOf = (name: string) => within(table.getByRole('link', { name }).closest('tr')!);
    // A number never parts from its coin where the row's words wrap (#571).
    expect(rowOf('Skiff').getByText('50 gp to 200 gp').textContent).toBe('50\u00a0gp to 200\u00a0gp');
    expect(rowOf('Net mending').getByText('by the job')).toBeTruthy();
    expect(rowOf('Lamp oil').getByText('Not in stock')).toBeTruthy();
    expect(rowOf('Lamp oil').getByText('5 sp')).toBeTruthy();
    for (const name of ['Skiff', 'Net mending', 'Lamp oil']) expect(rowOf(name).getAllByRole('button').map((button) => button.textContent)).toEqual(['Ask']);
    expect(rowOf('Chalk').getByRole('button', { name: 'Buy Chalk ×1, Free' })).toBeTruthy();
  });

  // Purpose (M113): a shop with nothing in it says so under its bar, with nothing to pay, and still closes by Leave.
  it('says that nothing is for sale', async () => {
    await given({ empty: true });
    const { onClose } = open();
    const table = within(await screen.findByRole('table', { name: 'For sale today' }));
    expect(table.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Nothing for sale today.']);
    expect(screen.queryByRole('button', { name: /^Buy/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('buying', () => {
  // Purpose (twn-44): the button's price is that of the whole count; a double tap pays once; Undo puts all of it back.
  it('buys the whole count once, moves the purse, and Undo puts it back', async () => {
    await given();
    open();
    await pays('Buy Hand net ×1, 4 gp');
    await user.click(screen.getByRole('button', { name: 'More Hand net' }));
    const sent = watchCalls('buy_in_town_shop');
    await user.dblClick(await pays('Buy Hand net ×2, 8 gp'));
    expect(await screen.findByText('Bought Hand net ×2')).toBeTruthy();
    expect(sent).toHaveLength(1);
    expect(linesOf()).toEqual(['Hand net ×2']);
    expect(await screen.findByText('Purse: 56 gp, 9 sp')).toBeTruthy();
    expect(await pays('Buy Hand net ×1, 4 gp')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Purse: 64 gp, 9 sp')).toBeTruthy();
    expect(linesOf()).toEqual([]);
  });

  // Purpose (M42): the details have what the player may read of the thing and of its make, and the same button.
  it('buys from the item’s details', async () => {
    await given();
    open();
    await user.click(await screen.findByRole('button', { name: 'Tarred' }));
    await user.click(screen.getByRole('link', { name: 'Eel knife' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Eel knife' }));
    expect(sheet.getByText(/A thin blade with a hooked point/)).toBeTruthy();
    expect(sheet.getByText(/It does not rot/)).toBeTruthy();
    expect(sheet.queryByText('Cost')).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Buy Eel knife ×1, 12 gp' }));
    expect(await screen.findByText('Bought Eel knife')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Eel knife' })).toBeNull();
    expect(purseOf()).toEqual({ gp: 52, sp: 9 });
  });

  // Purpose (M122): the button stays tappable and says what is missing; nothing moves. From the row it is a pop-up.
  it('says what coin is missing', async () => {
    await given({ coins: { gp: 2 } });
    open();
    await user.click(await pays('Buy Eel knife ×1, 6 gp'));
    expect(await screen.findByText('You need 4 gp more.')).toBeTruthy();
    await user.click(screen.getByRole('heading', { name: '4. The Netmaker' }));
    await waitFor(() => expect(screen.queryByText('You need 4 gp more.')).toBeNull());
    await user.click(screen.getByRole('link', { name: 'Eel knife' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Eel knife' })).getByRole('button', { name: 'Buy Eel knife ×1, 6 gp' }));
    expect(await screen.findByText('You need 4 gp more.')).toBeTruthy();
    expect([purseOf(), linesOf()]).toEqual([{ gp: 2 }, []]);
  });

  // Purpose (M123): a stock or a price that changed takes nothing; the row is then as the answer says, with no new read.
  it.each([
    ['out of stock', { code: 'GR427', message: 'This is out of stock now. You paid nothing.', details: '' }, 'Not in stock', null],
    ['another price', { code: 'GR426', message: 'The price is different now. You paid nothing.', details: '{"price": {"gp": 7}}' }, 'In stock', 'Buy Eel knife ×1, 7 gp'],
    ['no price', { code: 'GR426', message: 'Your GM names the price of this. You paid nothing.', details: '{"price": null}' }, 'In stock', null],
  ])('shows the new state after a refusal: %s', async (_why, error, stock, button) => {
    await given();
    const reads = watchCalls('town_shop_for_players');
    watchCalls('buy_in_town_shop', () => Promise.resolve({ data: null, error }));
    open();
    await user.click(await screen.findByRole('link', { name: 'Eel knife' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Eel knife' }));
    await user.click(sheet.getByRole('button', { name: 'Buy Eel knife ×1, 6 gp' }));
    expect(await sheet.findByText(error.message)).toBeTruthy();
    expect(sheet.getByText(stock)).toBeTruthy();
    expect(sheet.queryAllByRole('button', { name: /^Buy/ }).map((b) => b.getAttribute('aria-label'))).toEqual(button ? [button] : []);
    expect(reads).toHaveLength(1);
    expect(screen.queryByText(/^Bought/)).toBeNull();
  });

  // Purpose: 99 is the most in one tap, and + says so.
  it('stops at 99', async () => {
    await given();
    open(STORES);
    await pays('Buy Chalk ×1, Free');
    const more = screen.getByRole('button', { name: 'More Chalk' });
    for (let n = 1; n < 99; n += 1) fireEvent.click(more);
    expect(await pays('Buy Chalk ×99, Free')).toBeTruthy();
    await user.click(more);
    expect(await screen.findByText('99 at most.')).toBeTruthy();
  });
});

describe('without a connection', () => {
  // Purpose (M121): offline a tap says so and sends nothing.
  it('says that paying waits for a connection', async () => {
    await given();
    open();
    const button = await pays('Buy Eel knife ×1, 6 gp');
    const sent = watchCalls('buy_in_town_shop');
    act(goOffline);
    await user.click(button);
    expect(await screen.findByText('You’re offline. Pay when you’re back.')).toBeTruthy();
    expect(sent).toEqual([]);
  });

  // Purpose: a shop that can't be read says so, never "Nothing for sale"; Try again reads it.
  it('says that the shop could not be read, and tries again', async () => {
    await given();
    let fails = true;
    const rpc = world.db.rpc.bind(world.db) as (called: string, args?: unknown) => unknown;
    Object.assign(world.db, { rpc: (called: string, args?: unknown) => (called === 'town_shop_for_players' && fails ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(called, args)) });
    open();
    expect(await screen.findByText('Couldn’t read this shop. Check your connection and try again.')).toBeTruthy();
    expect(screen.queryByText('Nothing for sale today.')).toBeNull();
    fails = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await pays('Buy Eel knife ×1, 6 gp')).toBeTruthy();
  });
});
