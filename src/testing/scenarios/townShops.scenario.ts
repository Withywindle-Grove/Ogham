// The prices and the stock of a town's shop, and what the GM sets there (#2257; docs/specs/town.md, TWN7). The prices are
// the one table of cases, src/testing/townPriceCases.ts, which the app's readers are held to as well. Invented names.
import { expect } from 'vitest';
import { setStock } from '../../modules/requests/shopStock.ts';
import { addShopItem, commonShop, merchantShop, setShopBuying, setShopPrice, setShopStock, showShopMake, type ShopAddition, type TownShop,type TownShopRef } from '../../modules/requests/townShops.ts';
import { TOWN_PRICE_CASES } from '../townPriceCases.ts';
import { atTheMarket, casePrices, MARKET_RULE, readShop, rowOf, type MothMarket } from './mothMarket.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102001720_town_2257_prices_and_stock.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2257-prices-and-stock.test.ts' });

const NOT_HERE = "That shop isn't in this town.";
const names = (shop: TownShop | null, trade: string, keep: (row: TownShop['trades'][number]['rows'][number]) => boolean) => (shop?.trades.find((t) => t.id === trade)?.rows ?? []).filter(keep).map((r) => r.itemId).sort();
const knife = (m: MothMarket, make = 'plain') => ({ ...m.marl, trade: 'blades', make, itemId: 'knife' });
/** Undoes the newest line of this kind on a mark, from the log. */
const undoLast = async (ctx: ScenarioContext, m: MothMarket, id: string | null, type: string, who: Who = 'gm') =>
  ctx.undo(who, { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'town_shop_marks', id: id! }, type) });

export const scenarios: Scenario[] = [
  {
    says: "a price in a town's shop is the pack's price, times the make, times the town's rule, in whole smallest coins, rounded up; a price that cannot be worked out is an Ask",
    mirrors: mirrors('private.town_price and private.town_shop'),
    async run(ctx) {
      const m = await atTheMarket(ctx);
      const rows = await casePrices(ctx, m);
      TOWN_PRICE_CASES.forEach((c, at) => expect({ says: c.says, price: rows[at]?.price }, ctx.side).toEqual({ says: c.says, price: c.price }));
    },
  },
  {
    says: "a common shop has in stock everything that a town of this size sells, and not the rest; what is sold in other sizes is not sold here; with no size known, a thing sold by size starts out",
    mirrors: mirrors('private.town_shop, private.town_items and private.common_shop'),
    async run(ctx) {
      const m = await atTheMarket(ctx);
      const market = await readShop(ctx, 'gm', m.market);
      const all = ['eel-kite', 'goat', 'heron-kite', 'knife', 'lamp', 'lens', 'pearl', 'pick', 'salt', 'silk', 'skiff', 'sluice', 'spear', 'twine'];
      // Nothing of magic, nothing the pack keeps off the market, no room and no dish.
      expect(names(market, 'goods', () => true), `every thing for sale (${ctx.side})`).toEqual(all);
      expect(names(market, 'goods', (r) => r.inStock), `the market (${ctx.side})`).toEqual(['heron-kite', 'knife', 'lamp', 'lens', 'salt', 'skiff', 'spear', 'twine']);
      // By size (the silk, the pick), and by the town's rule: a kind it does not sell, and a kind it sells one thing of.
      expect(names(market, 'goods', (r) => !r.sold), `not sold at the market (${ctx.side})`).toEqual(['eel-kite', 'goat', 'pick', 'silk']);
      const hamlet = await readShop(ctx, 'gm', m.hamlet);
      expect(names(hamlet, 'goods', (r) => r.inStock), `the hamlet (${ctx.side})`).toEqual(['eel-kite', 'goat', 'heron-kite', 'knife', 'lamp', 'lens', 'salt', 'skiff', 'spear', 'twine']);
      expect(names(hamlet, 'goods', (r) => !r.sold), `not sold in the hamlet (${ctx.side})`).toEqual(['pearl', 'pick', 'silk']);
      const nowhere = await readShop(ctx, 'gm', m.nowhere);
      expect(names(nowhere, 'goods', (r) => r.inStock), `no size (${ctx.side})`).toEqual(['eel-kite', 'goat', 'heron-kite', 'knife', 'lens', 'salt', 'skiff', 'spear', 'twine']);
      expect(names(nowhere, 'goods', (r) => !r.sold), `no size, nothing ruled out (${ctx.side})`).toEqual([]);

      // The town's rule is on the prices of its own shops alone, and in words for the GM.
      expect([rowOf(market, 'goods', 'skiff')!.price, rowOf(hamlet, 'goods', 'skiff')!.price], ctx.side).toEqual([{ heron: 10 }, { heron: 5 }]);
      expect(rowOf(market, 'goods', 'twine')!.price, `a kind that the rule does not name (twn-46; ${ctx.side})`).toEqual({ heron: 5 });
      expect([market!.rule, hamlet!.rule], ctx.side).toEqual([MARKET_RULE, '']);
      // A thing whose price would say what it is: an Ask.
      expect(rowOf(market, 'goods', 'lens')!.price, ctx.side).toBeNull();
      // What the setting says a buyer pays, by the shop, else for all; a common shop buys.
      expect([market!.buys, market!.share], ctx.side).toEqual([true, 50]);
      expect((await readShop(ctx, 'gm', { ...m.market, shop: commonShop('stall') }))!.share, ctx.side).toBe(30);
      // No shop: a service that sells nothing, one whose option is off, an unknown one, and the merchant in another town.
      for (const shop of [commonShop('ferry'), commonShop('night'), commonShop('nothing'), 'marl', '']) expect(await readShop(ctx, 'gm', { ...m.market, shop }), `${shop} (${ctx.side})`).toBeNull();
      expect(await readShop(ctx, 'gm', { ...m.hamlet, shop: merchantShop('marl') }), ctx.side).toBeNull();
    },
  },
  {
    says: "a merchant's stock starts from the usual stock of the pack: the make's word, then the merchant's, then the size of the town; the town's rule comes before them, and the old stock of a day is not carried over",
    mirrors: mirrors('private.town_shop'),
    async run(ctx) {
      const m = await atTheMarket(ctx);
      for (const serviceId of ['marl', 'place:smithy', 'shop:marl']) await ctx.as('gm', setStock, { campaignId: m.campaign.id, serviceId, itemId: 'knife', day: 1, answer: 'out' });
      const marl = (await readShop(ctx, 'gm', m.marl))!;
      expect([marl.name, marl.buys, marl.share, marl.usualShare], ctx.side).toEqual(['Marl the smith', true, 40, 40]);
      expect(marl.trades.map((t) => [t.id, t.name, t.icon, t.specialWork]), ctx.side).toEqual([['blades', 'Blades', 'sword', 'A week for special work'], ['tools', 'Tools', '', '']]);
      expect(marl.trades[0]!.makes, ctx.side).toEqual([
        { id: 'plain', name: 'Plain', note: '', conditionId: '', shown: false },
        { id: 'silvered', name: 'Silvered', note: 'Cuts what iron does not', conditionId: 'silvered', shown: false },
        { id: 'blessed', name: 'Blessed 7k', note: '', conditionId: '', shown: false },
      ]);
      const lines = (trade: number) => marl.trades[trade]!.rows.map((r) => [r.make, r.itemId, r.inStock, r.sold, r.price]);
      // A thing the campaign has not is left out; the blessed make takes only the knife.
      expect(lines(0), ctx.side).toEqual([
        ['plain', 'knife', true, true, { heron: 5 }],
        ['plain', 'spear', false, true, { heron: 5 }],
        ['silvered', 'knife', false, true, { heron: 15 }],
        ['silvered', 'spear', true, true, { heron: 15 }],
        ['blessed', 'knife', false, true, { crown: 9 }],
      ]);
      // Sold in cities alone; the merchant's own price; and a beast, which the market never sells, though Marl has it.
      expect(lines(1), ctx.side).toEqual([['', 'pick', false, false, { heron: 5 }], ['', 'twine', true, true, { bit: 8 }], ['', 'goat', false, false, { heron: 5 }],
        // The book says nothing about their stock (twn-45): in, where the town can sell it; out, with a chance.
        ['', 'skiff', true, true, { heron: 10 }], ['', 'pearl', false, true, { heron: 5 }]]);
      expect(marl.trades[0]!.rows[0]!.note, ctx.side).toBe('Bone grip');
    },
  },
  {
    says: "the GM's own price and stock win until they are cleared, in that town alone, and each has its Undo",
    mirrors: mirrors('public.set_in_town_shop'),
    async run(ctx) {
      const m = await atTheMarket(ctx);
      const row = async () => rowOf(await readShop(ctx, 'gm', m.marl), 'blades', 'knife', 'plain')!;
      const price = await ctx.as('gm', setShopPrice, { ...knife(m), price: { crown: 2, bit: 1 } });
      expect(await row(), ctx.side).toMatchObject({ price: { crown: 2, bit: 1 }, usualPrice: { heron: 5 }, priceSet: true });
      expect(rowOf(await readShop(ctx, 'gm', m.marl), 'blades', 'knife', 'silvered')!.price, `another make (${ctx.side})`).toEqual({ heron: 15 });
      // A change of it is on the same row; Undo puts the first back, and Undo of the first puts the pack's back.
      expect(await ctx.as('gm', setShopPrice, { ...knife(m), price: { heron: 0 } }), ctx.side).toBe(price);
      expect((await row()).price, ctx.side).toEqual({ heron: 0 });
      await undoLast(ctx, m, price, 'shop.setPrice');
      expect((await row()).price, ctx.side).toEqual({ crown: 2, bit: 1 });
      await ctx.as('gm', setShopPrice, { ...knife(m), price: null });
      expect(await row(), `cleared (${ctx.side})`).toMatchObject({ price: { heron: 5 }, priceSet: false });
      await undoLast(ctx, m, price, 'shop.setPrice');
      expect((await row()).price, `the clearing undone (${ctx.side})`).toEqual({ crown: 2, bit: 1 });
      // Nothing to clear: nothing is written.
      expect(await ctx.as('gm', setShopPrice, { ...knife(m, 'silvered'), price: null }), ctx.side).toBeNull();

      const stock = await ctx.as('gm', setShopStock, { ...knife(m), inStock: false });
      expect(await row(), ctx.side).toMatchObject({ inStock: false, usualStock: true, stockSet: true });
      await undoLast(ctx, m, stock, 'shop.setStock');
      expect(await row(), ctx.side).toMatchObject({ inStock: true, stockSet: false });
      // Undone, it can be set again: a new row.
      expect(await ctx.as('gm', setShopStock, { ...knife(m), inStock: false }), ctx.side).not.toBe(stock);
      expect((await row()).inStock, ctx.side).toBe(false);

      // A thing the town does not sell, put in stock by the GM; and the same common shop in another town keeps its own.
      const goat = { trade: 'goods', make: '', itemId: 'goat' };
      await ctx.as('gm', setShopStock, { ...m.market, ...goat, inStock: true });
      expect(rowOf(await readShop(ctx, 'gm', m.market), 'goods', 'goat'), ctx.side).toMatchObject({ inStock: true, sold: false });
      await ctx.as('gm', setShopPrice, { ...m.market, ...goat, price: { heron: 9 } });
      expect(rowOf(await readShop(ctx, 'gm', m.hamlet), 'goods', 'goat'), ctx.side).toMatchObject({ price: { heron: 5 }, priceSet: false, stockSet: false });
      // An Ask becomes a price by the GM's word.
      await ctx.as('gm', setShopPrice, { ...m.market, trade: 'goods', make: '', itemId: 'lens', price: { crown: 1 } });
      expect(rowOf(await readShop(ctx, 'gm', m.market), 'goods', 'lens'), ctx.side).toMatchObject({ price: { crown: 1 }, usualPrice: null });
    },
  },
  {
    says: "the GM opens and closes a make, sets if a shop buys and the share it pays, and adds an item of the campaign's or one of their own; each has its Undo",
    mirrors: mirrors('public.set_in_town_shop and public.add_to_town_shop'),
    async run(ctx) {
      const m = await atTheMarket(ctx);
      const shop = async () => (await readShop(ctx, 'gm', m.marl))!;
      const shown = async () => (await shop()).trades[0]!.makes.filter((k) => k.shown).map((k) => k.id);
      const eye = (make: string, open: boolean) => ctx.as('gm', showShopMake, { ...m.marl, trade: 'blades', make, shown: open });
      const plain = await eye('plain', true);
      await eye('silvered', true);
      expect(await shown(), ctx.side).toEqual(['plain', 'silvered']);
      expect(await eye('plain', false), ctx.side).toBe(plain);
      expect(await shown(), ctx.side).toEqual(['silvered']);
      await undoLast(ctx, m, plain, 'shop.showMake');
      expect(await shown(), ctx.side).toEqual(['plain', 'silvered']);

      const buys = await ctx.as('gm', setShopBuying, { ...m.marl, set: { buys: false } });
      const share = await ctx.as('gm', setShopBuying, { ...m.marl, set: { share: 65 } });
      expect(await shop(), ctx.side).toMatchObject({ buys: false, share: 65, usualShare: 40 });
      await undoLast(ctx, m, buys, 'shop.setBuying');
      expect(await shop(), `the switch alone (${ctx.side})`).toMatchObject({ buys: true, share: 65 });
      await undoLast(ctx, m, share, 'shop.setBuying');
      expect(await shop(), ctx.side).toMatchObject({ buys: true, share: 40 });
      await ctx.as('gm', setShopBuying, { ...m.marl, set: { share: 0 } });
      expect((await shop()).share, `nothing paid is an answer (${ctx.side})`).toBe(0);

      const add = (trade: string, make: string, what: ShopAddition) => ctx.as('gm', addShopItem, { ...m.marl, trade, make, add: what });
      // In a make: with the make's price and the town's rule; a kind the town does not sell too, since the GM says so.
      const lamp = await add('blades', 'silvered', { itemId: 'lamp' });
      expect(rowOf(await shop(), 'blades', 'lamp', 'silvered'), ctx.side).toMatchObject({ name: 'Lantern', price: { heron: 15 }, inStock: true, sold: true, added: true, made: null });
      expect(rowOf(await shop(), 'blades', 'lamp', 'plain'), ctx.side).toBeUndefined();
      const made = { name: 'Marl’s own hook', category: 'gear', details: { description: 'Bent twice.', madeValue: { heron: 3 } } };
      const hook = await add('tools', '', { made });
      const own = (await shop()).trades[1]!.rows.find((r) => r.name === made.name)!;
      expect(own, ctx.side).toMatchObject({ price: { heron: 3 }, inStock: true, sold: true, added: true, made });
      expect(own.itemId, ctx.side).toMatch(/^made:/);
      // It can be out of stock and have another price, as any row.
      await ctx.as('gm', setShopStock, { ...m.marl, trade: 'tools', make: '', itemId: own.itemId, inStock: false });
      expect(rowOf(await shop(), 'tools', own.itemId), ctx.side).toMatchObject({ inStock: false });
      await expect(add('blades', 'silvered', { itemId: 'lamp' }), ctx.side).rejects.toThrow('This shop has that item already.');
      await expect(add('blades', 'plain', { itemId: 'knife' }), ctx.side).rejects.toThrow('This shop has that item already.');
      await undoLast(ctx, m, lamp, 'shop.addItem');
      await undoLast(ctx, m, hook, 'shop.addItem');
      expect((await shop()).trades.flatMap((t) => t.rows).filter((r) => r.added), ctx.side).toEqual([]);
      await add('blades', 'silvered', { itemId: 'lamp' });
      expect(rowOf(await shop(), 'blades', 'lamp', 'silvered'), ctx.side).toBeDefined();
    },
  },
  {
    says: "a wrong price, share, shop, make or item is refused, and nothing is written",
    mirrors: mirrors('public.set_in_town_shop and public.add_to_town_shop'),
    async run(ctx) {
      const m = await atTheMarket(ctx);
      const refused = async (run: Promise<unknown>, message: string) => expect(run, `${message} (${ctx.side})`).rejects.toThrow(message);
      const coins = "A price is a whole number of the setting's coins, 0 or more.";
      for (const price of [{ heron: 1.5 }, { heron: -1 }, { shell: 2 }, {}]) await refused(ctx.as('gm', setShopPrice, { ...knife(m), price }), coins);
      for (const share of [101, -1, 12.5]) await refused(ctx.as('gm', setShopBuying, { ...m.marl, set: { share } }), 'A share is a whole number, 0 to 100.');
      const elsewhere: TownShopRef[] = [{ ...m.hamlet, shop: m.marl.shop }, { ...m.market, shop: commonShop('nothing') }, { ...m.marl, townId: crypto.randomUUID() }];
      for (const ref of elsewhere) await refused(ctx.as('gm', setShopBuying, { ...ref, set: { buys: false } }), NOT_HERE);
      await refused(ctx.as('gm', showShopMake, { ...m.marl, trade: 'blades', make: 'golden', shown: true }), "That make isn't sold here.");
      for (const where of [{ ...knife(m), itemId: 'lamp' }, { ...knife(m), make: 'golden' }, { ...knife(m), trade: 'tools' }, { ...knife(m, 'blessed'), itemId: 'spear' }]) {
        await refused(ctx.as('gm', setShopStock, { ...where, inStock: true }), "That item isn't in this shop.");
      }
      const add = (trade: string, make: string, itemId: string) => ctx.as('gm', addShopItem, { ...m.marl, trade, make, add: { itemId } });
      await refused(add('blades', '', 'lamp'), "That make isn't sold here.");
      await refused(add('tools', 'plain', 'lamp'), "That make isn't sold here.");
      await refused(add('tools', '', 'missing-thing'), "That item isn't in this campaign.");
      await refused(ctx.as('gm', addShopItem, { ...m.marl, trade: 'tools', make: '', add: { made: { name: '  ' } } }), 'The item needs a name.');
      expect(await ctx.stored('town_shop_marks', { campaign_id: m.campaign.id }), ctx.side).toEqual([]);
    },
  },
  {
    says: "no player reads a shop, a mark of it or a line of the log about it, and none can change one",
    mirrors: mirrors('public.town_shop_for_gm, public.set_in_town_shop, public.add_to_town_shop and the rules of public.town_shop_marks'),
    async run(ctx) {
      const m = await atTheMarket(ctx);
      await ctx.as('gm', showShopMake, { ...m.marl, trade: 'blades', make: 'plain', shown: true });
      await ctx.as('gm', setShopPrice, { ...knife(m, 'blessed'), price: { crown: 77 } });
      await ctx.as('gm', addShopItem, { ...m.marl, trade: 'tools', make: '', add: { made: { name: 'Hook 7q' } } });
      for (const who of ['playerA', 'outsider'] as const) {
        expect(await readShop(ctx, who, m.marl), `${who} (${ctx.side})`).toBeNull();
        expect(await ctx.read(who, async (db) => (await db.from('town_shop_marks').select('id')).data), `${who} (${ctx.side})`).toEqual([]);
        expect((await logRead(ctx, who, m.campaign.id)).all, `${who}'s log (${ctx.side})`).not.toMatch(/shop\.|Hook 7q|blessed|town_shop/);
        await ctx.refused(who, setShopStock, { ...knife(m), inStock: false });
        await ctx.refused(who, setShopPrice, { ...knife(m), price: null });
        await ctx.refused(who, showShopMake, { ...m.marl, trade: 'blades', make: 'plain', shown: false });
        await ctx.refused(who, setShopBuying, { ...m.marl, set: { buys: false } });
        await ctx.refused(who, addShopItem, { ...m.marl, trade: 'tools', make: '', add: { itemId: 'lamp' } });
      }
      const gm = await logRead(ctx, 'gm', m.campaign.id);
      expect(gm.events.filter((e) => e.targetTable === 'town_shop_marks').map((e) => e.type).sort(), ctx.side).toEqual(['shop.addItem', 'shop.setPrice', 'shop.showMake']);
    },
  },
];
