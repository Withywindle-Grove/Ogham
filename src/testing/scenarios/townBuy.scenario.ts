// A character buys a thing in a town's shop (#2259; docs/specs/town.md, TWN7 and TWN8; L15): the coins go and the thing is
// in the pack, or nothing changes and the answer says why. What nobody else learns is in townBuyHidden.scenario.ts, the
// Undo in townBuyUndo.scenario.ts. The world: buying.ts. Every name is invented.
import { expect } from 'vitest';
import { addCoin } from '../../modules/inventory/purse.ts';
import { buyInShop } from '../../modules/requests/townShopBuy.ts';
import { addShopItem, loadTownShop, setShopPrice, setShopStock } from '../../modules/requests/townShops.ts';
import { bought, buy, buyerOf, buying, carrierOf, coinsOf, packOf, purchase, refusal, rowAt, sentences, STALL } from './buying.ts';
import { leaveWithout, go } from './inTown.ts';
import type { Scenario } from './scenario.ts';
import { eye, SMITHY } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102000480_town_2259_buy.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2259-buy.test.ts' });
const NOT_HERE = "That isn't for sale here.";

export const scenarios: Scenario[] = [
  {
    says: 'a player buys 1 to 99 of a thing in one payment, with any coins and with change; it lands as Add item puts it, a bundle whole, a stackable thing on its stack; the shop stays as it was',
    mirrors: mirrors('public.buy_in_town_shop'),
    async run(ctx) {
      const m = await buying(ctx);
      const shopBefore = await ctx.read('gm', (db) => loadTownShop(db, m.stall));
      // A common shop is open from any place in the town, the smith's house too.
      const twine = await bought(ctx, 'playerA', await purchase(ctx, m, 'Tarred twine', 3));
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 1, heron: 9 }, ['Tarred twine ×3']]);
      expect(await bought(ctx, 'playerA', await purchase(ctx, m, 'Tarred twine')), `on the same stack (${ctx.side})`).toBe(twine);
      await bought(ctx, 'playerA', await purchase(ctx, m, 'Reed torches (6)', 2));
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 1, heron: 4, bit: 6 }, ['Reed torch ×12', 'Tarred twine ×4']]);
      // The purchase leaves what it was on the log line alone: another player reads the pack, not the price.
      const [line] = await ctx.stored('inventory_lines', { id: twine });
      expect([line!.how_got, line!.cost], ctx.side).toEqual(['found', '']);
      expect(await ctx.read('gm', (db) => loadTownShop(db, m.stall)), `the shop (${ctx.side})`).toEqual(shopBefore);
      expect((await sentences(ctx, 'playerA', m)).filter((s) => s.includes('bought')), ctx.side).toEqual([
        'You bought Reed torches (6) ×2 for Wren of the Lantern Wardens (4 bit, 2 heron).',
        'You bought Tarred twine for Wren of the Lantern Wardens (2 heron).',
        'You bought Tarred twine ×3 for Wren of the Lantern Wardens (6 heron).',
      ]);
    },
  },
  {
    says: 'a purchase goes into the chosen container or ready to use; 99 at once are paid with one sum, and a price of 0 takes no coin',
    mirrors: mirrors('public.buy_in_town_shop'),
    async run(ctx) {
      const m = await buying(ctx, { crown: 60 });
      const sack = await bought(ctx, 'playerA', await purchase(ctx, m, 'Eelskin sack'));
      const inside = await bought(ctx, 'playerA', { ...(await purchase(ctx, m, 'Tarred twine', 99)), containerLineId: sack });
      const knife = await bought(ctx, 'playerA', { ...(await purchase(ctx, m, 'Gutting knife', 1, { key: SMITHY.key, make: 'plain' })), equipped: true });
      const row = async (id: string) => (await ctx.stored('inventory_lines', { id }))[0]!;
      expect([(await row(inside)).container_line_id, (await row(inside)).qty, (await row(knife)).equipped], ctx.side).toEqual([sack, 99, true]);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 39, heron: 7 });
      await bought(ctx, 'playerA', await purchase(ctx, m, 'Pressed leaf', 5));
      await bought(ctx, 'playerA', await purchase(ctx, m, 'Pressed leaf', 5));
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ crown: 39, heron: 7 }, ['Eelskin sack ×1', 'Gutting knife ×1', 'Pressed leaf ×10', 'Tarred twine ×99']]);
      expect((await sentences(ctx, 'playerA', m)).slice(0, 2), ctx.side).toEqual(Array(2).fill('You bought Pressed leaf ×5 for Wren of the Lantern Wardens.'));
      for (const count of [0, 100, 1.5]) expect(await refusal(buy(ctx, 'playerA', await purchase(ctx, m, 'Pressed leaf', count))), `${count} (${ctx.side})`).not.toBeNull();
    },
  },
  {
    says: 'a price or a stock that changed after the buyer read it, too little coin and a price that the GM names are each an answer of their own; nothing is taken',
    mirrors: mirrors('public.buy_in_town_shop'),
    async run(ctx) {
      const m = await buying(ctx, { heron: 7 });
      const seen = await purchase(ctx, m, 'Tarred twine', 2);
      const twine = { ...m.stall, trade: 'goods', make: '', itemId: 'twine' };
      await ctx.as('gm', setShopPrice, { ...twine, price: { heron: 3 } });
      expect(await buy(ctx, 'playerA', seen), ctx.side).toEqual({ bought: false, why: 'price', price: { heron: 3 }, message: 'The price is different now. You paid nothing.' });
      // The GM's own hand meets the same check: the price they read, or none.
      expect(await buy(ctx, 'gm', seen), `the GM (${ctx.side})`).toMatchObject({ bought: false, why: 'price' });
      expect(await buy(ctx, 'playerA', await purchase(ctx, m, 'Tarred twine', 3)), ctx.side).toEqual({ bought: false, why: 'coins', missing: { heron: 2 }, message: 'Wren of the Lantern Wardens needs 2 heron more.' });
      const dearer = await purchase(ctx, m, 'Tarred twine');
      await ctx.as('gm', setShopStock, { ...twine, inStock: false });
      expect(await buy(ctx, 'playerA', dearer), ctx.side).toEqual({ bought: false, why: 'stock', message: 'This is out of stock now. You paid nothing.' });
      // A price in words, one with two ends and one that the pack keeps for the GM: the row has Ask, with one answer for all.
      for (const name of ['Net mending', 'Reed skiff', 'River pearl']) {
        const asked = await purchase(ctx, m, name);
        expect((await rowAt(ctx, m, name)).row.price, `${name} (${ctx.side})`).toBeNull();
        expect(await buy(ctx, 'playerA', { ...asked, price: { crown: 3 } }), `${name} (${ctx.side})`).toEqual({ bought: false, why: 'price', price: null, message: 'Your GM names the price of this. You paid nothing.' });
      }
      expect([await coinsOf(ctx, m.h.wren), await packOf(ctx, m.h.wren)], ctx.side).toEqual([{ heron: 7 }, []]);
      expect(await ctx.stored('events', { campaign_id: m.h.campaign.id, type: 'shop.buy' }), `no line (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'a player buys for their own character alone and the GM for anyone, in the town and at the merchant; a shop they may not read gets the answer of a shop that does not exist (L15)',
    mirrors: mirrors('public.buy_in_town_shop, private.town_where'),
    async run(ctx) {
      const m = await buying(ctx);
      const knife = await purchase(ctx, m, 'Gutting knife', 1, { key: SMITHY.key, make: 'plain' });
      const refused = (who: 'playerA' | 'playerB' | 'gm', change: object) => refusal(buy(ctx, who, { ...knife, ...change }));
      const { h } = m;
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, buyInShop, knife);
      // Ash is in the town, and not at the smith's.
      await ctx.as('gm', addCoin, { to: carrierOf(h.ash), coins: { crown: 1 } });
      expect(await refused('playerB', { buyer: buyerOf(h.ash) }), ctx.side).toBe("Ash of the Reedmouth isn't at that shop.");
      expect(await refused('gm', { buyer: buyerOf(h.ash) }), ctx.side).toBe("Ash of the Reedmouth isn't at that shop.");
      const twine = await purchase(ctx, m, 'Tarred twine');
      await bought(ctx, 'gm', { ...twine, buyer: buyerOf(h.ash) });
      expect([await coinsOf(ctx, h.ash), await packOf(ctx, h.ash)], ctx.side).toEqual([{ heron: 8 }, ['Tarred twine ×1']]);

      // The closed make, a row, a trade and a shop that are not there, the merchant's own id, and the shop once it is shut.
      await ctx.as('gm', addShopItem, { ...m.smith, trade: 'blades', make: 'odd', add: { itemId: 'twine' } });
      for (const change of [{ make: 'odd' }, { make: 'nothing' }, { ref: 'twine', make: 'odd' }, { ref: 'far-lens' }, { trade: 'nothing' }, { key: 'place:nowhere' }, { key: 'service:nothing' }, { key: 'shop:marl' }]) {
        expect(await refused('playerA', change), `${JSON.stringify(change)} (${ctx.side})`).toBe(NOT_HERE);
      }
      await eye(ctx, m, SMITHY, false);
      await eye(ctx, m, STALL, false);
      expect(await refusal(buy(ctx, 'playerA', twine)), `a common shop, shut (${ctx.side})`).toBe(NOT_HERE);
      // The GM shut the smith's after Wren came there: Wren's player still has its name from their own move, and buys on.
      expect(await coinsOf(ctx, h.wren), ctx.side).toEqual({ crown: 2, heron: 5 });
    },
  },
  {
    says: 'one who stays in the town while the party is away buys there; the one who left buys nothing, though both have the same group number',
    mirrors: mirrors('private.town_where'),
    async run(ctx) {
      const m = await buying(ctx);
      const twine = await purchase(ctx, m, 'Tarred twine');
      const knife = await purchase(ctx, m, 'Gutting knife', 1, { key: SMITHY.key, make: 'plain' });
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.ash), coins: { crown: 1 } });
      await leaveWithout(ctx, m, m.h.wren, m.hut);
      await bought(ctx, 'playerA', twine);
      await bought(ctx, 'playerA', knife);
      expect(await refusal(buy(ctx, 'playerB', { ...twine, buyer: buyerOf(m.h.ash) })), ctx.side).toBe(NOT_HERE);
      expect(await packOf(ctx, m.h.wren), ctx.side).toEqual(['Gutting knife ×1', 'Tarred twine ×1']);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect(await refusal(buy(ctx, 'playerA', knife)), `gone from the smith's (${ctx.side})`).toBe("Wren of the Lantern Wardens isn't at that shop.");
    },
  },
  {
    says: 'the condition that a make names comes on the thing, and is never named when the pack keeps it for the GM; a thing that the GM wrote is bought as they wrote it',
    mirrors: mirrors('public.buy_in_town_shop'),
    async run(ctx) {
      const m = await buying(ctx, { crown: 9 });
      const at = { key: SMITHY.key };
      const marks = async (id: string) => ((await ctx.stored('inventory_lines', { id }))[0]!.conditions as { name: string }[]).map((c) => c.name);
      expect(await marks(await bought(ctx, 'playerA', await purchase(ctx, m, 'Gutting knife', 1, { ...at, make: 'bright' }))), ctx.side).toEqual(['Bright']);
      for (const make of ['plain', 'claimed']) expect(await marks(await bought(ctx, 'playerA', await purchase(ctx, m, 'Gutting knife', 1, { ...at, make }))), `${make} (${ctx.side})`).toEqual([]);
      const made = { name: 'Eel hook', category: 'gear', weightCoin: 20, details: { madeValue: { heron: 3 }, description: 'Bent twice.' } };
      await ctx.as('gm', addShopItem, { ...m.stall, trade: 'goods', make: '', add: { made } });
      const [hook] = await ctx.stored('inventory_lines', { id: await bought(ctx, 'playerA', await purchase(ctx, m, 'Eel hook', 2)) });
      expect([hook!.name, hook!.category, hook!.weight_coin, hook!.qty, hook!.library_entry_id, (hook!.item_data as Record<string, unknown>).description], ctx.side).toEqual(['Eel hook', 'gear', 20, 2, null, 'Bent twice.']);
      expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ crown: 6, heron: 4 });
    },
  },
];
