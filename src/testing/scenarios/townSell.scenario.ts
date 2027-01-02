// A character sells a thing at a shop of a town, or asks what the shop gives for it (#2263, which closes #1642;
// docs/specs/town.md, TWN8): what a shop pays, what is an Ask, what is refused, and that the thing and the coins move in one
// step. What nobody may learn is in townSellHidden.scenario.ts, the Undo in townSellUndo.scenario.ts. The world: selling.ts.
import { expect } from 'vitest';
import { countedTreasure, loadPartyXpLines } from '../../modules/characters/partyXp.ts';
import { lightLight } from '../../modules/expedition/lightPlay.ts';
import type { Coins } from '../../modules/inventory/purse.ts';
import { answerSale, askSale, sellInShop } from '../../modules/requests/townSell.ts';
import { setShopBuying } from '../../modules/requests/townShops.ts';
import { buyerOf, coinsOf, packOf, refusal, sentences, STALL, updateWithout } from './buying.ts';
import { go } from './inTown.ts';
import { FORGE, KNIFE, now, refTo } from './orders.ts';
import type { Scenario } from './scenario.ts';
import {
  askToSell, carries, GM_NAMES, gmSaleAsks, gmSaleNotices, keep, name, offered, saleAsksOf, saleAt, saleOf, sell, sellRefused, setQty, sold, takeOffer, toSell, worthAt,
} from './selling.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2263 (…_town_2263_sell.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2263-sell.test.ts' });
const GONE = "That isn't there any more. You sold nothing.";
const PURSE = { crown: 2, heron: 5 };

export const scenarios: Scenario[] = [
  {
    says: 'a player sells 1 to 99 of a thing and has the coins at once: half of its price for all of them, in the coins of the price; a stack sold in part keeps the rest, a thing in use goes too, and the shop has nothing more to sell',
    mirrors: mirrors('public.sell_in_town_shop, private.sale_sum'),
    async run(ctx) {
      const m = await toSell(ctx);
      const { wren } = m.h;
      const twine = await carries(ctx, m, 'twine', 100);
      const knife = await carries(ctx, m, 'knife');
      const shop = (await saleAt(ctx, m))!;
      expect([shop.asks, shop.rows.map((r) => [r.name, r.count, r.prices!.length])], ctx.side).toEqual([[], [[KNIFE, 1, 1], ['Tarred twine', 100, 99]]]);
      expect([await worthAt(ctx, m, twine), await worthAt(ctx, m, twine, 99)], ctx.side).toEqual([{ heron: 1 }, { heron: 99 }]);
      await sold(ctx, 'playerA', await saleOf(ctx, m, twine, 99));
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 104 }, [`${KNIFE} ×1`, 'Tarred twine ×1']]);
      const used = await ctx.build.item(wren, { name: 'Reed cloak', equipped: true, item_data: { madeValue: { crown: 3, heron: 1 } } });
      await sold(ctx, 'gm', await saleOf(ctx, m, used.id));
      await sold(ctx, 'playerA', await saleOf(ctx, m, knife, 1, { key: FORGE }));
      // 310 bits by half are 155: a crown, 5 herons and 5 bits.
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 3, heron: 111, bit: 5 }, ['Tarred twine ×1']]);
      const lines = (await sentences(ctx, 'playerA', m)).filter((s) => s.startsWith('You sold')).map((s) => s.replaceAll(wren.name, 'Wren'));
      expect(lines, ctx.side).toEqual([`You sold ${KNIFE} for Wren (2 heron).`, 'You sold Tarred twine ×99 for Wren (99 heron).']);
      expect((await ctx.stored('town_shop_marks', { campaign_id: m.h.campaign.id })).filter((mark) => mark.what === 'stock' || mark.what === 'item'), ctx.side).toEqual([]);
    },
  },
  {
    says: 'the share is rounded down once, for all of them together: exactly one of the least coin is a price, a little less is an Ask, and one more of the thing can make a price of it',
    mirrors: mirrors('private.sale_sum, private.sale_prices'),
    async run(ctx) {
      const m = await toSell(ctx);
      const torch = await ctx.build.item(m.h.wren, { name: 'Rushlight', qty: 3, stack: 6, per_units: 6, item_data: { madeValue: { heron: 1, bit: 2 } } });
      // Six cost 12 bits: half of one is one bit, and half of three is three.
      expect((await saleAt(ctx, m))!.rows[0]!.prices, ctx.side).toEqual([{ bit: 1 }, { bit: 2 }, { bit: 3 }]);
      await ctx.as('gm', setShopBuying, { ...m.stall, set: { share: 49 } });
      expect((await saleAt(ctx, m))!.rows[0]!.prices, ctx.side).toEqual([null, { bit: 1 }, { bit: 2 }]);
      expect(await sellRefused(sell(ctx, 'playerA', await saleOf(ctx, m, torch.id))), ctx.side).toBe(GM_NAMES);
      await sold(ctx, 'playerA', await saleOf(ctx, m, torch.id, 2));
      expect(await now(ctx, m), ctx.side).toEqual([{ ...PURSE, bit: 1 }, ['Rushlight ×1']]);
      // One is left, and it is less than one bit: the whole row is an Ask.
      expect((await saleAt(ctx, m))!.rows[0]!.prices, ctx.side).toBeNull();
    },
  },
  {
    says: "a thing with a condition, with no price, with a price of nothing, with one that the GM keeps, or not of a merchant's trade is an Ask; and all is, where the shop buys nothing or pays no known share; none is sold without the GM",
    mirrors: mirrors('private.sale_prices, private.sale_shop'),
    async run(ctx) {
      const m = await toSell(ctx);
      const { wren } = m.h;
      const worth = { madeValue: { heron: 8 } };
      const asks = [
        (await ctx.build.item(wren, { name: 'Dented bowl', item_data: worth, conditions: [{ id: 'dent', name: 'Dented', entryId: null }] })).id,
        (await ctx.build.item(wren, { name: 'Odd stone' })).id,
        await carries(ctx, m, 'mending'),
        await carries(ctx, m, 'leaf', 3),
        await carries(ctx, m, 'pearl'),
        await carries(ctx, m, 'far-lens'),
      ];
      const twine = await carries(ctx, m, 'twine');
      const knife = await carries(ctx, m, 'knife');
      const before = await now(ctx, m);
      for (const line of asks) {
        expect(await worthAt(ctx, m, line), ctx.side).toBeNull();
        expect(await sell(ctx, 'playerA', { seller: buyerOf(wren), key: STALL.key, lineId: line, count: 1, price: { heron: 1 } }), ctx.side).toEqual({ sold: false, why: 'price', price: null, message: GM_NAMES });
      }
      // The smith buys knives, and things of a kind that these are not.
      await updateWithout(ctx, m, [], { buys: { kinds: ['weapon'], items: ['knife'] } });
      expect([await worthAt(ctx, m, knife, 1, { key: FORGE }), await worthAt(ctx, m, twine, 1, { key: FORGE }), await worthAt(ctx, m, twine)], ctx.side).toEqual([{ heron: 2 }, null, { heron: 1 }]);
      await updateWithout(ctx, m, [], { buys: { kinds: ['gear'] } });
      expect(await worthAt(ctx, m, twine, 1, { key: FORGE }), ctx.side).toEqual({ heron: 1 });
      for (const set of [{ buys: false }, { share: 0 }]) {
        await ctx.as('gm', setShopBuying, { ...m.stall, set });
        expect((await saleAt(ctx, m))!.rows.map((r) => r.prices), ctx.side).toEqual(Array.from({ length: 8 }, () => null));
        await ctx.as('gm', setShopBuying, { ...m.stall, set: { buys: true } });
      }
      await ctx.as('gm', setShopBuying, { ...m.stall, set: { share: null } });
      expect((await saleAt(ctx, m))!.rows.map((r) => r.prices), `no share is known (${ctx.side})`).toEqual(Array.from({ length: 8 }, () => null));
      expect(await now(ctx, m), ctx.side).toEqual(before);
    },
  },
  {
    says: 'nothing moves for a thing that holds others, one that is lit, one of another, one that is gone, more than there are, another price, a shop where the character is not, and a person who may not sell it',
    mirrors: mirrors('public.sell_in_town_shop, private.do_sale'),
    async run(ctx) {
      const m = await toSell(ctx);
      const { wren, ash } = m.h;
      const sack = await carries(ctx, m, 'sack');
      await ctx.build.item(wren, { name: 'Reed pipe', container_line_id: sack });
      const twine = await carries(ctx, m, 'twine', 2);
      const theirs = await carries(ctx, m, 'twine', 1, ash);
      const lamp = await ctx.build.item(wren, { name: 'Rushlight', category: 'light', item_data: { madeValue: { heron: 4 } } });
      const [line] = await ctx.stored('inventory_lines', { id: lamp.id });
      await ctx.as('gm', lightLight, {
        character: { id: wren.id, campaignId: m.h.campaign.id, ownerUserId: wren.ownerId }, light: null,
        option: { line: { id: lamp.id, name: 'Rushlight', qty: 1, version: Number(line!.version), needsFuel: false, fuelLeftSeconds: null }, type: { id: 'rushlight', name: 'Rushlight', seconds: 3600, warnSeconds: 600, consumed: false, fuel: null }, unit: { name: 'turn', seconds: 600 }, radius: null },
      });
      const before = [await now(ctx, m), await packOf(ctx, ash)];
      const sale = await saleOf(ctx, m, twine);
      const why = (change: Partial<typeof sale>) => sellRefused(sell(ctx, 'playerA', { ...sale, ...change }));
      expect(await sellRefused(sell(ctx, 'playerA', await saleOf(ctx, m, sack))), ctx.side).toBe('There are things in it. Take them out first. You sold nothing.');
      expect(await sellRefused(sell(ctx, 'playerA', await saleOf(ctx, m, lamp.id))), ctx.side).toBe("It's lit. Put it out first. You sold nothing.");
      for (const change of [{ lineId: theirs }, { lineId: crypto.randomUUID() }, { count: 3 }]) expect(await why(change), ctx.side).toBe(GONE);
      for (const count of [0, 100]) expect(await why({ count }), ctx.side).toBe('You can sell 1 to 99 at a time.');
      expect(await sell(ctx, 'playerA', { ...sale, price: { heron: 9 } }), ctx.side).toMatchObject({ sold: false, why: 'price', price: { heron: 1 } });
      expect(await why({ key: 'service:none' }), ctx.side).toBe("That shop isn't open here.");
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, sellInShop, sale);
      // The share changed since the seller read it.
      await ctx.as('gm', setShopBuying, { ...m.stall, set: { share: 100 } });
      expect(await sell(ctx, 'playerA', sale), ctx.side).toEqual({ sold: false, why: 'price', price: { heron: 2 }, message: 'The price is different now. You sold nothing.' });
      await go(ctx, 'playerA', m, [wren], null);
      expect(await why({ key: FORGE }), ctx.side).toBe(`${wren.name} isn't at that shop.`);
      expect([await now(ctx, m), await packOf(ctx, ash)], ctx.side).toEqual(before);
      expect(await saleAt(ctx, m, { who: 'playerB' }), ctx.side).toBeNull();
    },
  },
  {
    says: 'a sale accepted at 5 coins leaves the purse 5 coins richer and the thing gone, in one step (#1642): the GM names a price for what was asked about, and names another, until the player takes it',
    mirrors: mirrors('public.ask_town_shop_to_buy, public.answer_shop_sale, public.sell_shop_offer'),
    async run(ctx) {
      const m = await toSell(ctx);
      const stones = await ctx.build.item(m.h.wren, { name: 'Odd stone', qty: 3, stack: 5 });
      const id = await askToSell(ctx, m, stones.id, 2);
      const asked = { id, actorId: m.h.wren.id, lineId: stones.id, name: 'Odd stone', count: 2, price: null, state: 'waiting' };
      expect([await saleAsksOf(ctx, m), (await saleAt(ctx, m, { key: FORGE }))!.asks, (await saleAt(ctx, m))!.asks], ctx.side).toMatchObject([[{ ...asked, here: true, at: { key: FORGE } }], [asked], []]);
      expect([await gmSaleAsks(ctx, m), await gmSaleNotices(ctx, m)], ctx.side).toMatchObject([[{ ...asked, trueName: null, usualPrice: null, townId: m.market.id }], [{ id, name: 'Odd stone', count: 2 }]]);
      expect(await sellRefused(takeOffer(ctx, 'playerA', m, id, { heron: 5 })), ctx.side).toBe(GM_NAMES);
      await name(ctx, m, id, { heron: 9 });
      await name(ctx, m, id, { heron: 5 });
      expect([(await saleAsksOf(ctx, m)).map((a) => [a.state, a.price]), await gmSaleNotices(ctx, m)], ctx.side).toEqual([[['offer', { heron: 5 }]], []]);
      // The sum is the GM's: another one that a device sends moves nothing.
      expect(await takeOffer(ctx, 'playerA', m, id, { heron: 9 }), ctx.side).toMatchObject({ sold: false, why: 'price', price: { heron: 5 } });
      expect(await now(ctx, m), ctx.side).toEqual([PURSE, ['Odd stone ×3']]);
      expect(await takeOffer(ctx, 'playerA', m, id, { heron: 5 }), ctx.side).toMatchObject({ sold: true });
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 10 }, ['Odd stone ×1']]);
      expect([await saleAsksOf(ctx, m), await gmSaleAsks(ctx, m)], ctx.side).toEqual([[], []]);
      expect(await sellRefused(takeOffer(ctx, 'playerA', m, id, { heron: 5 })), `again (${ctx.side})`).toBe('That was closed already. You sold nothing.');
      const said = (await sentences(ctx, 'playerA', m)).slice(0, 4).map((s) => s.replaceAll(m.h.wren.name, 'Wren').replace(/^.*?(?=sold|offered|asked)/, ''));
      expect(said, ctx.side).toEqual(['sold Odd stone ×2 for Wren (5 heron).', 'offered to buy Odd stone ×2 from Wren (5 heron).', 'offered to buy Odd stone ×2 from Wren (9 heron).', 'asked a shop to buy Odd stone ×2 from Wren.']);
    },
  },
  {
    says: 'the player keeps the thing, after an offer, after Not available, or before any answer; an offer for a thing that is gone, fewer, or not as it was is refused, and so is one taken away from the shop',
    mirrors: mirrors('public.drop_shop_sale, public.sell_shop_offer, private.sale_look'),
    async run(ctx) {
      const m = await toSell(ctx);
      const { wren } = m.h;
      const stones = await ctx.build.item(wren, { name: 'Odd stone', qty: 2, stack: 5 });
      for (const answer of [undefined, null, { heron: 5 }]) {
        const id = await askToSell(ctx, m, stones.id);
        if (answer !== undefined) await name(ctx, m, id, answer);
        expect((await saleAsksOf(ctx, m)).map((a) => a.state), ctx.side).toEqual([answer === undefined ? 'waiting' : answer ? 'offer' : 'notAvailable']);
        if (answer === null) expect(await sellRefused(takeOffer(ctx, 'playerA', m, id, { heron: 5 })), ctx.side).toBe(GM_NAMES);
        await keep(ctx, 'playerA', m, id);
        expect(await saleAsksOf(ctx, m), ctx.side).toEqual([]);
        expect(await refusal(keep(ctx, 'playerA', m, id)), ctx.side).toBe('That was closed already.');
        expect(await refusal(name(ctx, m, id, { heron: 1 })), ctx.side).toBe(answer === undefined ? 'Nobody asks for that any more.' : 'The player has answered already.');
      }
      const id = await offered(ctx, m, stones.id, { heron: 5 }, 2);
      const why = () => sellRefused(takeOffer(ctx, 'playerA', m, id, { heron: 5 }));
      await go(ctx, 'playerA', m, [wren], null);
      expect([(await saleAsksOf(ctx, m))[0]!.here, await why()], ctx.side).toEqual([false, `${wren.name} isn't at that shop.`]);
      await go(ctx, 'playerA', m, [wren], { key: FORGE } as Parameters<typeof go>[4]);
      await setQty(ctx, wren, stones.id, 1);
      expect(await why(), ctx.side).toBe(GONE);
      await setQty(ctx, wren, stones.id, 3);
      await ctx.read('gm', async (db) => {
        const { error } = await db.from('inventory_lines').update({ name: 'Cracked stone' }).eq('id', stones.id).select('id');
        if (error) throw new Error(error.message);
      });
      expect(await why(), ctx.side).toBe('It has changed since the offer. You sold nothing.');
      expect(await now(ctx, m), ctx.side).toEqual([PURSE, ['Cracked stone ×3']]);
    },
  },
  {
    says: 'the character’s player alone asks, about what the shop has no price for, and the GM alone answers, in coins of the setting; a wrong step writes nothing',
    mirrors: mirrors('public.ask_town_shop_to_buy, public.answer_shop_sale, private.shop_sale_for'),
    async run(ctx) {
      const m = await toSell(ctx);
      const { wren } = m.h;
      const stone = await ctx.build.item(wren, { name: 'Odd stone' });
      const twine = await carries(ctx, m, 'twine');
      expect(await refusal(askToSell(ctx, m, twine)), ctx.side).toBe('The shop has a price for this. You can sell it now.');
      expect(await refusal(askToSell(ctx, m, crypto.randomUUID())), ctx.side).toBe("That isn't there any more.");
      const asking = { seller: buyerOf(wren), key: FORGE, lineId: stone.id, count: 1 };
      for (const who of ['gm', 'playerB', 'outsider'] as const) await ctx.refused(who, askSale, asking);
      const id = await askToSell(ctx, m, stone.id);
      for (const price of [{ heron: 0 }, {}] as Coins[]) expect(await refusal(name(ctx, m, id, price)), ctx.side).toBe('Write a price of one coin or more, or say Not available.');
      for (const price of [{ heron: 1.5 }, { shell: 2 }, { heron: -1 }] as Coins[]) expect(await refusal(name(ctx, m, id, price)), ctx.side).toBe('Write the price in whole coins.');
      const ask = await refTo(ctx, m, id);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) await ctx.refused(who, answerSale, { ask, price: { heron: 5 } });
      expect(await refusal(ctx.as('gm', answerSale, { ask: { ...ask, version: 9 }, price: { heron: 5 } })), ctx.side).toMatch(/That's changed since/);
      expect((await saleAsksOf(ctx, m)).map((a) => a.state), ctx.side).toEqual(['waiting']);
      expect(await coinsOf(ctx, wren), ctx.side).toEqual(PURSE);
    },
  },
  {
    says: 'the coins of a sale are no treasure: no line of experience comes of them',
    mirrors: mirrors('private.do_sale'),
    async run(ctx) {
      const m = await toSell(ctx);
      const counted = () => ctx.read('gm', async (db) => {
        const lines = await loadPartyXpLines(db, m.h.campaign.id);
        return [lines, [...countedTreasure(lines ?? [])], (await ctx.stored('party_xp_lines', { campaign_id: m.h.campaign.id })).length];
      });
      const before = await counted();
      const stone = await ctx.build.item(m.h.wren, { name: 'Odd stone', category: 'treasure' });
      const id = await offered(ctx, m, stone.id, { crown: 9 });
      expect(await takeOffer(ctx, 'playerA', m, id, { crown: 9 }), ctx.side).toMatchObject({ sold: true });
      expect([await counted(), await coinsOf(ctx, m.h.wren)], ctx.side).toEqual([before, { crown: 11, heron: 5 }]);
    },
  },
];
