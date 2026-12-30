// A thing asked for at a shop of a town, offered, ordered and bought at the agreed price (#2261; docs/specs/town.md, TWN8;
// twn-60, twn-61). The world: orders.ts. Every name is invented.
import { expect } from 'vitest';
import { answerShopAsk, askInShop, dropShopAsk, orderShopAsk } from '../../modules/requests/townOrders.ts';
import { withdrawRequest } from '../../modules/requests/requests.ts';
import { addCoin } from '../../modules/inventory/purse.ts';
import { showShopMake } from '../../modules/requests/townShops.ts';
import { buyerOf, carrierOf, refusal, sentences, STALL, updateWithout } from './buying.ts';
import { DAY, NOON } from './dawns.ts';
import { go, leaveWithout } from './inTown.ts';
import { answer, ask, askingFor, asksAt, asksOf, atTheForge, boughtAsk, buyRefused, drop, FORGE, gmAsks, gmNotices, KNIFE, morning, now, order, ordered, outOfStock, refTo, time } from './orders.ts';
import type { Scenario } from './scenario.ts';
import { eye, SMITHY } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2261 (…_town_2261_orders.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2261-orders.test.ts' });
const COINS = { crown: 2, heron: 5 };
const NOTHING = [COINS, []];

export const scenarios: Scenario[] = [
  {
    says: 'a thing out of stock is asked for, offered with days, ordered with no coin, ready from the start of its day, and bought once at the agreed price for all of it, with the condition of its make',
    mirrors: mirrors('public.ask_in_town_shop, public.answer_shop_ask, public.order_shop_ask, public.buy_shop_ask, private.shop_ready_at'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      await outOfStock(ctx, m, 'knife', { shop: 'smith', trade: 'blades', make: 'bright' });
      const id = await ask(ctx, m, KNIFE, { make: 'bright' });
      const [read] = await asksOf(ctx, m);
      expect(read, ctx.side).toMatchObject({ id, actorId: m.h.wren.id, at: { key: FORGE, shop: SMITHY.name, trade: 'blades' }, make: { id: 'bright', name: 'Bright' }, name: KNIFE, count: 2, state: 'waiting', price: null, days: null, readyAt: null, ready: false, here: true });
      expect([await asksAt(ctx, m), await asksAt(ctx, m, STALL.key)], ctx.side).toEqual([[read], []]);
      expect(await gmNotices(ctx, m), ctx.side).toEqual([{ id, actorId: m.h.wren.id, name: KNIFE, words: null, count: 2, shop: SMITHY.name, make: 'Bright' }]);
      expect((await gmAsks(ctx, m))![0], ctx.side).toMatchObject({ id, townId: m.market.id, itemId: 'knife', trueName: null, usualPrice: { heron: 24 }, state: 'waiting' });
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 9 }), ctx.side).toBe('Your GM names the price of this. You paid nothing.');

      await answer(ctx, m, id, { price: { heron: 9 }, days: 3 });
      expect([await gmNotices(ctx, m), (await gmAsks(ctx, m))!.map((a) => a.state)], ctx.side).toEqual([[], ['offer']]);
      expect((await asksOf(ctx, m))[0], ctx.side).toMatchObject({ state: 'offer', price: { heron: 9 }, days: 3, readyAt: morning(3), ready: false });
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 9 }), ctx.side).toBe('Order this first. You paid nothing.');
      // The days count from the order, not from the offer.
      await time(ctx, m, NOON + DAY);
      await order(ctx, 'playerA', m, id);
      expect([await now(ctx, m), (await asksOf(ctx, m))[0]], ctx.side).toMatchObject([NOTHING, { state: 'order', readyAt: morning(4), ready: false }]);
      await time(ctx, m, morning(4) - 1);
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 9 }), ctx.side).toBe("It isn't ready yet. You paid nothing.");
      await time(ctx, m, morning(4));
      expect((await asksOf(ctx, m))[0]!.ready, ctx.side).toBe(true);
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 8 }), ctx.side).toBe('The price is different now. You paid nothing.');
      const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 9 });
      expect(((await ctx.stored('inventory_lines', { id: line }))[0]!.conditions as { id: string }[]).map((c) => c.id), ctx.side).toEqual(['bright']);
      expect([(await now(ctx, m))[1], await asksOf(ctx, m), await gmAsks(ctx, m)], ctx.side).toEqual([[`${KNIFE} ×2`], [], []]);
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 9 }), ctx.side).toBe('That was closed already. You paid nothing.');
      expect((await sentences(ctx, 'playerA', m)).slice(0, 4).filter((s) => /knife/.test(s)), ctx.side).toEqual([`You bought ${KNIFE} ×2 for ${m.h.wren.name} (9 heron).`, expect.stringMatching(/^You ordered Gutting knife ×2 for Wren.*, ready in 3 days \(9 heron\)\.$/)]);
    },
  },
  {
    says: 'an offer that is ready now is bought at once, or ordered and then bought; one that has no price in the shop is asked for in the same way, and its price is for all of it',
    mirrors: mirrors('public.buy_shop_ask, public.order_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const [one, two] = [await ask(ctx, m, 'Net mending', { key: STALL.key, count: 3 }), await ask(ctx, m)];
      expect((await gmAsks(ctx, m))!.map((a) => a.usualPrice), ctx.side).toEqual([null, { heron: 8 }]);
      for (const id of [one, two]) await answer(ctx, m, id, { price: { heron: 1 }, days: 0 });
      expect((await asksOf(ctx, m)).map((a) => [a.id, a.ready, a.readyAt]), ctx.side).toEqual([[one, true, NOON], [two, true, NOON]]);
      await boughtAsk(ctx, 'playerA', m, one, { heron: 1 });
      await order(ctx, 'playerA', m, two);
      expect((await asksOf(ctx, m)).map((a) => [a.state, a.ready]), ctx.side).toEqual([['order', true]]);
      await boughtAsk(ctx, 'gm', m, two, { heron: 1 });
      expect(await now(ctx, m), ctx.side).toEqual([{ crown: 2, heron: 3 }, [`${KNIFE} ×2`, 'Net mending ×3']]);
    },
  },
  {
    says: "the GM's answer can change until the player has answered, and then no more; an answer to words that changed since is refused; the agreed price is not changed by what the GM or the shop does later",
    mirrors: mirrors('public.answer_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ask(ctx, m);
      const first = await refTo(ctx, m, id);
      await answer(ctx, m, id, { price: { heron: 9 }, days: 0 });
      const offered = await refTo(ctx, m, id);
      await answer(ctx, m, id, null);
      expect((await asksOf(ctx, m)).map((a) => [a.state, a.price, a.days, a.readyAt, a.ready]), ctx.side).toEqual([['notAvailable', null, null, null, false]]);
      expect(await refusal(order(ctx, 'playerA', m, id)), ctx.side).toBe('There is no offer to order.');
      const STALE = "stale, That's changed since. Here's the latest.";
      expect(await refusal(ctx.as('gm', answerShopAsk, { ask: first, answer: null })), ctx.side).toBe(STALE);
      for (const command of [orderShopAsk, dropShopAsk]) expect(await refusal(ctx.as('playerA', command, { ask: offered })), `${command.name} (${ctx.side})`).toBe(STALE);
      await answer(ctx, m, id, { price: { heron: 2 }, days: 1 });
      await order(ctx, 'playerA', m, id);
      expect(await refusal(answer(ctx, m, id, { price: { heron: 3 }, days: 1 })), ctx.side).toBe('The player has answered already.');
      await time(ctx, m, morning(1));
      await boughtAsk(ctx, 'playerA', m, id, { heron: 2 });
      expect(await refusal(answer(ctx, m, id, null)), ctx.side).toBe('The player has answered already.');
    },
  },
  {
    says: 'an ask is taken back, an offer or Not available is left, and an order is cancelled until it is paid: each is closed, takes no coin, and is not let go twice',
    mirrors: mirrors('public.drop_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const closed = async (id: string, why: string, who: 'playerA' | 'gm' = 'playerA') => {
        await drop(ctx, who, m, id);
        expect([await asksOf(ctx, m), await gmAsks(ctx, m), await gmNotices(ctx, m), await now(ctx, m)], `${why} (${ctx.side})`).toEqual([[], [], [], NOTHING]);
        expect(await refusal(drop(ctx, 'playerA', m, id)), `${why} (${ctx.side})`).toBe('That was closed already.');
        expect(await buyRefused(ctx, 'playerA', m, id, { heron: 1 }), `${why} (${ctx.side})`).toBe('That was closed already. You paid nothing.');
      };
      const back = await ask(ctx, m);
      await closed(back, 'taken back');
      expect(await refusal(answer(ctx, m, back, null)), ctx.side).toBe('Nobody asks for that any more.');
      for (const given of [{ price: { heron: 1 }, days: 0 }, null]) {
        const id = await ask(ctx, m);
        await answer(ctx, m, id, given);
        await closed(id, given ? 'left' : 'not available');
      }
      const id = await ordered(ctx, m, { heron: 1 }, 2);
      await time(ctx, m, morning(2));
      await closed(id, 'cancelled');
      await closed(await ordered(ctx, m, { heron: 1 }, 2), 'cancelled by the GM', 'gm');
      const said = (await sentences(ctx, 'playerA', m)).filter((s) => /^You (took|left|cancelled)/.test(s)).map((s) => s.replace(m.h.wren.name, 'Wren'));
      expect(said, ctx.side).toEqual([
        `You cancelled the order for ${KNIFE} ×2 for Wren.`, `You left a shop's answer for ${KNIFE} ×2 for Wren.`, `You left a shop's answer for ${KNIFE} ×2 for Wren.`, `You took back the ask for ${KNIFE} ×2 for Wren.`,
      ]);
    },
  },
  {
    says: 'only a row that its player can read now, where the character stands, and that can not simply be bought, is asked for: anything else has the answer of a thing that does not exist (L15)',
    mirrors: mirrors('public.ask_in_town_shop, private.town_shop_row'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const asked = await askingFor(ctx, m);
      const tried = (over: object) => refusal(ctx.as('playerA', askInShop, { ...asked, ...over }));
      const NONE = "That isn't for sale here.";
      for (const over of [{ key: 'place:none' }, { trade: 'none' }, { ref: 'none' }, { ref: 'twine' }, { make: 'none' }, { trade: 'blades', make: 'odd' }, { trade: 'blades', make: '' }]) expect(await tried(over), `${JSON.stringify(over)} (${ctx.side})`).toBe(NONE);
      for (const count of [0, 100]) expect(await tried({ count }), `${count} (${ctx.side})`).toBe('You can ask for 1 to 99 at a time.');
      expect(await tried({ trade: 'blades', make: 'plain' }), ctx.side).toBe('This is in stock. You can buy it now.');
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect(await tried({}), ctx.side).toBe(`${m.h.wren.name} isn't at that shop.`);
      await eye(ctx, m, SMITHY, false);
      expect(await tried({}), ctx.side).toBe(NONE);
      for (const who of ['gm', 'playerB'] as const) await ctx.refused(who, askInShop, asked);
      expect(await gmAsks(ctx, m), ctx.side).toEqual([]);
      // The common shop is open from any place in the town.
      await ask(ctx, m, 'Reed skiff', { key: STALL.key, count: 1 });
      expect((await asksOf(ctx, m)).map((a) => [a.name, a.here]), ctx.side).toEqual([['Reed skiff', true]]);
    },
  },
  {
    says: 'the price is whole coins of the setting and the days 0 to 999; the coins are paid as in any purchase, and too few buy nothing and leave the order',
    mirrors: mirrors('public.answer_shop_ask, public.buy_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx, { heron: 1 });
      const id = await ask(ctx, m);
      for (const price of [{}, { shell: 1 }, { heron: 1.5 }, { heron: -1 }]) expect(await refusal(answer(ctx, m, id, { price: price as never, days: 0 })), `${JSON.stringify(price)} (${ctx.side})`).toBe('Write the price in whole coins.');
      for (const days of [-1, 1000]) expect(await refusal(answer(ctx, m, id, { price: { heron: 1 }, days })), `${days} (${ctx.side})`).toBe('The days are a whole number from 0 to 999.');
      await answer(ctx, m, id, { price: { crown: 1 }, days: 0 });
      expect(await buyRefused(ctx, 'playerA', m, id, { crown: 1 }), ctx.side).not.toBeNull();
      expect([await now(ctx, m), (await asksOf(ctx, m)).map((a) => a.state)], ctx.side).toEqual([[{ heron: 1 }, []], ['offer']]);
      await ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { crown: 1 } });
      await boughtAsk(ctx, 'playerA', m, id, { crown: 1 });
      expect(await now(ctx, m), ctx.side).toEqual([{ heron: 1 }, [`${KNIFE} ×2`]]);
    },
  },
  {
    says: 'an order waits when the character leaves the town, and is there when they are back; a merchant sells it at its own place alone (twn-61)',
    mirrors: mirrors('private.shop_asks_read, private.at_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ordered(ctx, m, { heron: 1 }, 1);
      await time(ctx, m, morning(1));
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect((await asksOf(ctx, m)).map((a) => [a.ready, a.here]), ctx.side).toEqual([[true, false]]);
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 1 }), ctx.side).toBe(`${m.h.wren.name} isn't at that shop.`);
      await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect([await asksOf(ctx, m), (await gmAsks(ctx, m))!.map((a) => a.state)], ctx.side).toEqual([[], ['order']]);
      expect(await buyRefused(ctx, 'playerA', m, id, { heron: 1 }), ctx.side).not.toBeNull();
      expect((await now(ctx, m))[1], ctx.side).toEqual([]);
    },
  },
  {
    says: 'a shop, a make or an item that is gone since: a closed shop is not named and its order is bought from anywhere in the town, a shut make is not named, and a thing that the pack lost is not bought but can be cancelled',
    mirrors: mirrors('private.shop_asks_read, public.buy_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      await outOfStock(ctx, m, 'knife', { shop: 'smith', trade: 'blades', make: 'bright' });
      const [bright, plain] = [await ordered(ctx, m, { heron: 1 }, 0, KNIFE, { make: 'bright' }), await ordered(ctx, m, { heron: 1 }, 0)];
      await ctx.as('gm', showShopMake, { ...m.smith, trade: 'blades', make: 'bright', shown: false });
      expect((await asksOf(ctx, m)).map((a) => [a.at?.shop, a.make]), ctx.side).toEqual([[SMITHY.name, null], [SMITHY.name, null]]);
      await eye(ctx, m, SMITHY, false);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect((await asksOf(ctx, m)).map((a) => [a.id, a.at, a.make, a.here]), ctx.side).toEqual([[bright, null, null, true], [plain, null, null, true]]);
      expect(await asksAt(ctx, m), ctx.side).toBeNull();
      expect((await gmAsks(ctx, m))!.map((a) => [a.at.shop, a.make?.name ?? null]), ctx.side).toEqual([[SMITHY.name, 'Bright'], [SMITHY.name, null]]);
      await boughtAsk(ctx, 'playerA', m, bright, { heron: 1 });
      await updateWithout(ctx, m, ['knife']);
      const stands = await now(ctx, m);
      expect(await buyRefused(ctx, 'playerA', m, plain, { heron: 1 }), ctx.side).toBe("That isn't there any more. You paid nothing.");
      expect([await now(ctx, m), (await asksOf(ctx, m)).map((a) => a.name)], ctx.side).toEqual([stands, [KNIFE]]);
      await drop(ctx, 'playerA', m, plain);
      expect(await asksOf(ctx, m), ctx.side).toEqual([]);
    },
  },
  {
    says: 'when the clock goes back over the day of an order it is not ready any more, and is again on its day',
    mirrors: mirrors('private.shop_asks_read, public.buy_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ordered(ctx, m, { heron: 1 }, 2);
      for (const [at, ready] of [[morning(2), true], [morning(2) - 1, false], [NOON, false], [morning(2), true]] as const) {
        await time(ctx, m, at);
        expect((await asksOf(ctx, m)).map((a) => [a.readyAt, a.ready]), `${at} (${ctx.side})`).toEqual([[morning(2), ready]]);
        if (!ready) expect(await buyRefused(ctx, 'playerA', m, id, { heron: 1 }), `${at} (${ctx.side})`).toBe("It isn't ready yet. You paid nothing.");
      }
      await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
    },
  },
  {
    says: "the older requests keep their own lists and commands: an ask at a shop is in none of them, and the usual Take back can't reach it",
    mirrors: mirrors('private.town_request_by_functions, private.scene_part_requests'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ask(ctx, m);
      const kept = JSON.stringify((await ctx.stored('requests', { id }))[0]);
      expect(await refusal(ctx.as('playerA', withdrawRequest, { request: { id, campaignId: m.h.campaign.id, requesterId: buyerOf(m.h.wren).ownerUserId, direction: 'playerAsks', status: 'waiting', version: 1 } as never })), ctx.side).not.toBeNull();
      expect(JSON.stringify((await ctx.stored('requests', { id }))[0]), ctx.side).toBe(kept);
    },
  },
];
