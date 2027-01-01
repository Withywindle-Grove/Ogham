// The Undo of each step of an ask at a shop (#2261; docs/specs/town.md, TWN8; hard rule 4): the newest first, whole or not at
// all. The world: orders.ts. Every name is invented.
import { expect } from 'vitest';
import { setItemQty } from '../../modules/inventory/inventory.ts';
import { carrierOf, sentences, undoBuy } from './buying.ts';
import { answer, ask, asksOf, atTheForge, boughtAsk, drop, giveTo, gmAsks, gmNotices, morning, now, order, ordered, time, undo } from './orders.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2261 (…_town_2261_orders.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2261-orders.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const NOTHING = [{ crown: 2, heron: 5 }, []];

export const scenarios: Scenario[] = [
  {
    says: 'each step goes back, the newest first, by the one who took it or by the GM, and none before what came after it',
    mirrors: mirrors('private.request_rules_shop_ask'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      for (const who of ['playerA', 'gm'] as const) {
        const id = await ordered(ctx, m, { heron: 1 }, 1);
        await time(ctx, m, morning(who === 'gm' ? 2 : 1));
        const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
        const stands = await now(ctx, m);
        for (const type of ['shop.order', 'shop.answer', 'shop.ask']) expect(await undo(ctx, 'gm', m, id, type), `${type}, bought (${ctx.side})`).toBe(CHANGED);
        expect([await now(ctx, m), await asksOf(ctx, m)], ctx.side).toEqual([stands, []]);

        expect(await undoBuy(ctx, who, m, line), ctx.side).toBeNull();
        expect([await now(ctx, m), (await asksOf(ctx, m)).map((a) => [a.state, a.ready])], ctx.side).toEqual([NOTHING, [['order', true]]]);
        expect(await undo(ctx, 'gm', m, id, 'shop.answer'), ctx.side).toBe(CHANGED);
        await drop(ctx, 'playerA', m, id);
        expect(await undo(ctx, who, m, id, 'shop.order'), `cancelled (${ctx.side})`).toBe(CHANGED);
        expect(await undo(ctx, who, m, id, 'shop.drop'), ctx.side).toBeNull();
        expect((await asksOf(ctx, m)).map((a) => a.state), ctx.side).toEqual(['order']);
        expect(await undo(ctx, who, m, id, 'shop.order'), ctx.side).toBeNull();
        expect((await asksOf(ctx, m)).map((a) => [a.state, a.days]), ctx.side).toEqual([['offer', 1]]);
        expect(await undo(ctx, 'playerA', m, id, 'shop.answer'), `the GM's own (${ctx.side})`).not.toBeNull();
        expect(await undo(ctx, 'gm', m, id, 'shop.answer'), ctx.side).toBeNull();
        expect([(await asksOf(ctx, m)).map((a) => a.state), (await gmNotices(ctx, m)).length], ctx.side).toEqual([['waiting'], 1]);
        expect(await undo(ctx, who, m, id, 'shop.ask'), ctx.side).toBeNull();
        expect([await asksOf(ctx, m), await gmAsks(ctx, m), await gmNotices(ctx, m)], ctx.side).toEqual([[], [], []]);
        expect(await undo(ctx, who, m, id, 'shop.ask'), `again (${ctx.side})`).not.toBeNull();
      }
      const undid = (await sentences(ctx, 'playerA', m)).filter((s) => /^You undid/.test(s)).slice(0, 5);
      expect(undid.sort(), ctx.side).toEqual(['You undid an order at a shop.', 'You undid asking a shop for an item.', 'You undid buying Gutting knife ×2.', 'You undid letting go of an ask at a shop.']);
    },
  },
  {
    says: 'an ask taken back and an offer left come back; an answer that took the place of another goes back to it; an answer that the player left stays until the player opens it again',
    mirrors: mirrors('private.request_rules_shop_ask, private.undo_check_change'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ask(ctx, m);
      await drop(ctx, 'playerA', m, id);
      expect(await undo(ctx, 'playerA', m, id, 'shop.drop'), ctx.side).toBeNull();
      expect((await gmNotices(ctx, m)).map((a) => a.id), ctx.side).toEqual([id]);
      await answer(ctx, m, id, { price: { heron: 1 }, days: 0 });
      await answer(ctx, m, id, null);
      expect(await undo(ctx, 'gm', m, id, 'shop.answer'), ctx.side).toBeNull();
      expect((await asksOf(ctx, m)).map((a) => [a.state, a.price]), ctx.side).toEqual([['offer', { heron: 1 }]]);
      await drop(ctx, 'playerA', m, id);
      expect(await undo(ctx, 'playerA', m, id, 'shop.ask'), ctx.side).toBe(CHANGED);
      expect(await undo(ctx, 'playerA', m, id, 'shop.drop'), ctx.side).toBeNull();
      await order(ctx, 'playerA', m, id);
      expect((await asksOf(ctx, m)).map((a) => a.state), ctx.side).toEqual(['order']);
    },
  },
  {
    says: 'an offer that was bought with no order is an offer again when the purchase is undone; a purchase whose thing was used since stays, and so does its order',
    mirrors: mirrors('public.buy_shop_ask, private.undo_payment'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ask(ctx, m);
      await answer(ctx, m, id, { price: { heron: 1 }, days: 0 });
      const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      expect(await undoBuy(ctx, 'playerA', m, line), ctx.side).toBeNull();
      expect([await now(ctx, m), (await asksOf(ctx, m)).map((a) => a.state)], ctx.side).toEqual([NOTHING, ['offer']]);
      const again = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      await ctx.as('playerA', setItemQty, { line: { id: again, carrier: carrierOf(m.h.wren) }, qty: 1 });
      const stands = await now(ctx, m);
      for (const who of ['playerA', 'gm'] as const) expect(await undoBuy(ctx, who, m, again), `${who} (${ctx.side})`).toBe(CHANGED);
      expect([await now(ctx, m), await asksOf(ctx, m)], ctx.side).toEqual([stands, []]);
    },
  },
  {
    says: 'a player no longer undoes a purchase of an order once the character is another player’s; the GM does',
    mirrors: mirrors('private.undo_payment, private.town_request_for_me'),
    async run(ctx) {
      const m = await atTheForge(ctx);
      const id = await ordered(ctx, m, { heron: 1 }, 0);
      const line = await boughtAsk(ctx, 'playerA', m, id, { heron: 1 });
      await giveTo(ctx, m, 'playerB');
      expect(await undoBuy(ctx, 'playerA', m, line), ctx.side).not.toBeNull();
      expect(await undoBuy(ctx, 'gm', m, line), ctx.side).toBeNull();
      expect((await asksOf(ctx, m, 'playerB')).map((a) => a.id), ctx.side).toEqual([id]);
    },
  },
];
