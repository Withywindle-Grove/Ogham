// What a player reads of a shop that is open to them, and what they never read (#2257; docs/specs/town.md, L6 and L14):
// not a closed make, not a chance, not the share, not that the GM set a thing, not what an unidentified thing is; and the
// town's rule on prices in an open shop alone. Whether a shop is open is the answer of the town's names (#2243). Every
// name is invented.
import { expect } from 'vitest';
import { addShopItem, commonShop, loadOpenShop, loadTownShop, merchantShop, setShopBuying, setShopPrice, setShopStock, showShopMake, type OpenShop, type TownShopRef } from '../../modules/requests/townShops.ts';
import type { TownPlaceRef } from '../../modules/expedition/town.ts';
import { CURRENCY } from '../townPriceCases.ts';
import { arrive, atTheHeron, heron, moveOn } from './heron.ts';
import { endTrip, go, leaveWithout } from './inTown.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { CELLAR, everyRead, eye, SMITHY, TOWN, type Market } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102000480_town_2259_buy.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2257-prices-and-stock.test.ts' });

const RULE = 'Tolls on the stilts make every price a fifth higher.';
const STALL: TownPlaceRef = { key: commonShop('general'), name: 'General goods', group: 'shop' };
/** Everything about the smithy's merchant that no player reads while the two other makes are closed. */
const CLOSED = ['Moonforged', 'moonforged', 'Rings at dusk', 'Charms', 'charms', 'Hexed', 'hexed', 'Fen charm', 'fen-charm'];
const NEVER = [...CLOSED, 'Lens of far fens', 'far-lens', 'It sees the far fens', '2-in-6', 'Marl', 'marl', 'share', 'usual', 'price_set', 'stock_set', 'sold', 'availability', 'added', 'made"', 'shown', 'rook-claimed', 'old-tom', '[['];

const thing = (id: string, name: string, extra: Row = {}): Row => ({ id, name, category: 'gear', value: { heron: 5 }, ...extra });
const ITEMS: Row[] = [
  thing('knife', 'Gutting knife', { availability: { chance: '2-in-6' } }),
  thing('far-lens', 'Lens of far fens', { startsUnidentified: true, appearsAs: 'Cloudy lens' }),
  thing('fen-charm', 'Fen charm', { forSale: false }),
  thing('twine', 'Tarred twine'),
];
const MARL: Row = {
  id: 'marl',
  name: 'Marl the smith',
  locationId: 'reed-smithy',
  buys: { share: 43 },
  trades: [
    {
      id: 'blades',
      name: 'Blades',
      icon: 'sword',
      specialWork: 'A week for special work',
      goods: [{ itemId: 'knife', inStock: true, note: 'Bone grip, by [[npc:old-tom|Old Tom]]' }, { itemId: 'far-lens', inStock: true, price: { heron: 10 }, note: 'It sees the far fens' }],
      // The plain make names a condition that the pack keeps for the GM.
      makes: [{ id: 'plain', name: 'Plain', conditionId: 'rook-claimed' }, { id: 'moonforged', name: 'Moonforged', factor: 300, note: 'Rings at dusk' }],
    },
    { id: 'charms', name: 'Charms', goods: [{ itemId: 'fen-charm', inStock: true }], makes: [{ id: 'hexed', name: 'Hexed' }] },
  ],
};

interface Shops extends Market {
  marl: TownShopRef;
  stall: TownShopRef;
}
/** The party in the market, where nothing but the setting's own shop is open. */
async function atTheSmithy(ctx: ScenarioContext): Promise<Shops> {
  const settlement = { size: 'Village', prices: { text: RULE, factor: 120 } };
  const inTown = (place: TownPlaceRef, extra: Row = {}): Row => ({ id: place.key.slice('place:'.length), name: place.name, type: 'location', parentId: 'market', offers: 'shop', ...extra });
  const h = await atTheHeron(ctx, [...heron(), { id: 'market', name: TOWN, type: 'location', settlement }, inTown(SMITHY), inTown(CELLAR, { hidden: true })], {
    items: ITEMS,
    conditions: [{ id: 'rook-claimed', name: 'Rook-claimed', appearsAs: 'Uneasy', gmOnly: ['name'] }],
    shops: [MARL, { id: 'smuggler', name: 'Old Pike', locationId: 'tar-cellar', trades: [{ id: 'goods', name: 'Goods', goods: [{ itemId: 'twine', inStock: true }] }] }],
    rulesSets: [{ id: 'fen-rules', name: 'Fen rules', currency: CURRENCY, settlement: { services: [{ id: 'general', name: STALL.name, kind: 'buy' }, { id: 'lender', name: 'Coin lender', kind: 'loan' }] } }],
  });
  const market = await h.place('market', { settlement: { size: 'Village' } });
  const hut = await h.place('hut');
  await arrive(ctx, market);
  const at = { campaignId: h.campaign.id, townId: market.id };
  return { h, market, hut, marl: { ...at, shop: merchantShop('marl') }, stall: { ...at, shop: commonShop('general') } };
}
const openShop = (ctx: ScenarioContext, who: Who, m: Shops, key = SMITHY.key, buyer = who === 'playerB' ? m.h.ash : m.h.wren, asPlayer?: Who): Promise<OpenShop | null> =>
  ctx.read(who, async (db) => {
    const read = await loadOpenShop(db, { campaignId: m.h.campaign.id, who: buyer.id, key }, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The shop could not be read (${ctx.side})`);
    return read.shop;
  });
/** The players' read just as it is sent: what is in it counts, not only what the app takes from it. */
const sent = (ctx: ScenarioContext, who: Who, m: Shops, key = SMITHY.key): Promise<string> =>
  ctx.read(who, async (db) => readText((await db.rpc('town_shop_for_players', { campaign: m.h.campaign.id, who: (who === 'playerB' ? m.h.ash : m.h.wren).id, entry_key: key })).data));
const make = (ctx: ScenarioContext, m: Shops, trade: string, id: string, shown = true) => ctx.as('gm', showShopMake, { ...m.marl, trade, make: id, shown });

export const scenarios: Scenario[] = [
  {
    says: 'a player at an open shop reads its open makes, their items, in or out, and the prices; a closed make is in no chip, item or price, a trade with no open make is not there, and nothing tells of the chance, the share or what the GM set (L6)',
    mirrors: mirrors('public.town_shop_for_players'),
    async run(ctx) {
      const m = await atTheSmithy(ctx);
      await eye(ctx, m, SMITHY, true);
      expect(await openShop(ctx, 'playerA', m), `open, with every make closed (${ctx.side})`).toEqual({ name: SMITHY.name, rule: RULE, buys: true, trades: [], orders: [] });
      await make(ctx, m, 'blades', 'plain');
      const shop = (await openShop(ctx, 'playerA', m))!;
      const lens = shop.trades[0]!.rows[1]!;
      const row = { make: 'plain', inStock: true };
      expect(shop, ctx.side).toEqual({
        name: SMITHY.name, rule: RULE, buys: true, orders: [],
        trades: [{
          id: 'blades', name: 'Blades', icon: 'sword', specialWork: 'A week for special work', makes: [{ id: 'plain', name: 'Plain', note: '', conditionId: '' }],
          // The unidentified thing by its face, with the merchant's price and no word of its own.
          rows: [{ ...row, ref: 'knife', name: 'Gutting knife', note: 'Bone grip, by Old Tom', price: { heron: 6 } }, { ...row, ref: lens.ref, name: 'Cloudy lens', note: '', price: { heron: 12 } }],
        }],
      });
      const before = await sent(ctx, 'playerA', m);
      expect(leaksIn(before, NEVER), `the read as it is sent (${ctx.side})`).toEqual([]);
      expect(leaksIn(await everyRead(ctx, 'playerA', m), CLOSED), `every other read (${ctx.side})`).toEqual([]);

      // What the GM sets to the value it had, and all that is set in a closed make, leaves the read as it was, to the letter.
      const knife = { ...m.marl, trade: 'blades', make: 'plain', itemId: 'knife' };
      await ctx.as('gm', setShopPrice, { ...knife, price: { heron: 6 } });
      await ctx.as('gm', setShopStock, { ...knife, inStock: true });
      await ctx.as('gm', setShopPrice, { ...knife, make: 'moonforged', price: { crown: 9 } });
      await ctx.as('gm', addShopItem, { ...m.marl, trade: 'charms', make: 'hexed', add: { made: { name: 'Fen charm of eels' } } });
      await ctx.as('gm', setShopBuying, { ...m.marl, set: { share: 77 } });
      expect(await sent(ctx, 'playerA', m), `nothing tells that the GM set it (${ctx.side})`).toBe(before);

      // Out of stock and dearer: the answer, and no more.
      await ctx.as('gm', setShopStock, { ...knife, inStock: false });
      await ctx.as('gm', setShopPrice, { ...knife, price: { crown: 2 } });
      expect((await openShop(ctx, 'playerA', m))!.trades[0]!.rows[0], ctx.side).toEqual({ ...row, ref: 'knife', name: 'Gutting knife', note: 'Bone grip, by Old Tom', price: { crown: 2 }, inStock: false });
      // The GM reads the condition, so the players' read is what leaves it out.
      expect((await ctx.read('gm', async (db) => (await loadTownShop(db, m.marl))!.shop))!.trades[0]!.makes[0]!.conditionId, ctx.side).toBe('rook-claimed');
      // Opened and closed again, the make is gone from the read.
      await make(ctx, m, 'blades', 'moonforged');
      expect((await openShop(ctx, 'playerA', m))!.trades[0]!.makes.map((k) => k.id), ctx.side).toEqual(['plain', 'moonforged']);
      await make(ctx, m, 'blades', 'moonforged', false);
      expect(leaksIn(await sent(ctx, 'playerA', m), NEVER), `closed again (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a shop that is shut, hidden, of no such name, not a shop or not in the reader's town answers the same nothing; the GM reads a shop as a player does, and an outsider reads none (L6)",
    mirrors: mirrors('public.town_shop_for_players'),
    async run(ctx) {
      const m = await atTheSmithy(ctx);
      await make(ctx, m, 'blades', 'plain');
      // The merchant's own id is no key of a player's, and tells nothing.
      const keys = [SMITHY.key, CELLAR.key, 'place:nowhere', 'service:lender', 'service:nothing', merchantShop('marl'), ''];
      for (const key of keys) expect(await openShop(ctx, 'playerA', m, key), `${key} (${ctx.side})`).toBeNull();
      await eye(ctx, m, SMITHY, true);
      const told = await openShop(ctx, 'playerA', m);
      expect(told?.name, ctx.side).toBe(SMITHY.name);
      expect(await openShop(ctx, 'playerB', m), `the other player (${ctx.side})`).toEqual(told);
      expect(await openShop(ctx, 'gm', m, SMITHY.key, m.h.wren, 'playerA'), `the GM's view as a player (${ctx.side})`).toEqual(told);
      expect(await openShop(ctx, 'outsider', m), `an outsider (${ctx.side})`).toBeNull();
      expect(await openShop(ctx, 'playerA', m, SMITHY.key, m.h.ash, 'playerB'), `a player who asks as another (${ctx.side})`).toBeNull();
      expect(await openShop(ctx, 'playerA', m, SMITHY.key, m.h.ash), `for another player's character (${ctx.side})`).toBeNull();
      // The whole shop stays the GM's.
      expect(await ctx.read('playerA', async (db) => (await loadTownShop(db, m.marl))!.shop), ctx.side).toBeNull();

      await moveOn(ctx, m.h, m.hut, 1);
      expect(await openShop(ctx, 'playerA', m), `out of town (${ctx.side})`).toBeNull();
      await moveOn(ctx, m.h, m.market, 1);
      expect(await openShop(ctx, 'playerA', m), `back (${ctx.side})`).toEqual(told);
      await eye(ctx, m, SMITHY, false);
      expect(await openShop(ctx, 'playerA', m), `shut again (${ctx.side})`).toBeNull();
    },
  },
  {
    says: 'one who stays in the town while the party is away still reads its open shops, and the one who left reads none, though both have the same group number',
    mirrors: mirrors('public.town_shop_for_players'),
    async run(ctx) {
      const m = await atTheSmithy(ctx);
      await endTrip(ctx, m);
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect((await openShop(ctx, 'playerB', m, STALL.key))?.name, `the one who stays (${ctx.side})`).toBe(STALL.name);
      expect(await openShop(ctx, 'playerA', m, STALL.key), `the one who left (${ctx.side})`).toBeNull();
    },
  },
  {
    says: "an unidentified thing in a common shop is there by its face alone: not its name, not its id, not its place in the list; and a thing the GM added stands among the others (L6)",
    mirrors: mirrors('public.town_shop_for_players'),
    async run(ctx) {
      const m = await atTheSmithy(ctx);
      await ctx.as('gm', addShopItem, { ...m.stall, trade: 'goods', make: '', add: { made: { name: 'Eel hook', category: 'gear', details: { madeValue: { bit: 3 }, description: 'Bent twice.' } } } });
      const stall = (await openShop(ctx, 'playerA', m, STALL.key))!;
      expect([stall.name, stall.buys, stall.trades.map((t) => t.id)], ctx.side).toEqual([STALL.name, true, ['goods']]);
      const rows = stall.trades[0]!.rows;
      // By the names a player reads: by its true name the lens would stand after the knife.
      expect(rows.map((r) => [r.name, r.price, r.inStock]), ctx.side).toEqual([['Cloudy lens', null, true], ['Eel hook', { bit: 3 }, true], ['Gutting knife', { heron: 6 }, false], ['Tarred twine', { heron: 6 }, true]]);
      expect(leaksIn(await sent(ctx, 'playerA', m, STALL.key), [...NEVER, 'Fen charm', 'Bent twice']), ctx.side).toEqual([]);
      // Its reference is the same at each read, so a player can buy the row they see.
      expect((await openShop(ctx, 'playerB', m, STALL.key))!.trades[0]!.rows.map((r) => r.ref), ctx.side).toEqual(rows.map((r) => r.ref));
      expect(new Set(rows.map((r) => r.ref)).size, ctx.side).toBe(rows.length);
    },
  },
  {
    says: "the town's rule on prices is read in an open shop, and in no other read while its paragraph is shut (L14)",
    mirrors: mirrors('public.town_shop_for_players'),
    async run(ctx) {
      const m = await atTheSmithy(ctx);
      const words = ['Tolls on the stilts', 'a fifth higher'];
      expect((await openShop(ctx, 'playerA', m, STALL.key))!.rule, `the setting's own shop (${ctx.side})`).toBe(RULE);
      expect(leaksIn(await everyRead(ctx, 'playerA', m), words), `every read of the page (${ctx.side})`).toEqual([]);
      await eye(ctx, m, SMITHY, true);
      expect((await openShop(ctx, 'playerA', m))!.rule, `the merchant's (${ctx.side})`).toBe(RULE);
      expect(leaksIn(await everyRead(ctx, 'playerA', m), words), `with the shop open (${ctx.side})`).toEqual([]);
      // Both shut: the rule is nowhere.
      await eye(ctx, m, SMITHY, false);
      await eye(ctx, m, STALL, false);
      for (const key of [SMITHY.key, STALL.key]) expect(await openShop(ctx, 'playerA', m, key), `${key} (${ctx.side})`).toBeNull();
    },
  },
];
