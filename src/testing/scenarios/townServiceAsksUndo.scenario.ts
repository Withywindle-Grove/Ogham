// The Undo of each step of an ask for a service in a town, and of its three payments (#2680; docs/specs/town.md, TWN9; hard
// rule 4): the coins, the thing or the item go back and the ask is open again, whole or not at all. The world: serviceAsks.ts.
import { expect } from 'vitest';
import { spendCoin } from '../../modules/inventory/purse.ts';
import { carrierOf, undoBuy } from './buying.ts';
import { now, set, undo as undoLeft } from './leftItems.ts';
import { giveTo, undo } from './orders.ts';
import type { Scenario } from './scenario.ts';
import { answer, askLine, askWords, asksHere, buyAsk, drop, GILD, GLASS, gmNotices, leaveFor, MAP, offered, payAsk, toAsk } from './serviceAsks.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2680 (…_town_2680_service_asks.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2680-service-asks.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";

export const scenarios: Scenario[] = [
  {
    says: 'one Undo of the payment gives the coins back and opens the offer again, by the player or the GM, once; a free service too, which moved no coin',
    mirrors: mirrors('public.pay_service_ask, private.request_rules_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const before = await now(ctx, m);
      for (const who of ['playerA', 'gm'] as const) {
        for (const price of [{ heron: 4 }, { heron: 0 }]) {
          const when = `${who}, ${price.heron} (${ctx.side})`;
          const id = await askWords(ctx, m, 'A song');
          await answer(ctx, m, id, price);
          expect(await payAsk(ctx, 'playerA', m, id, price), when).toMatchObject({ bought: true });
          expect(await undo(ctx, who, m, id, 'service.pay'), when).toBeNull();
          expect([await now(ctx, m), (await asksHere(ctx, m))!.map((a) => [a.state, a.price])], when).toEqual([before, [['offer', price]]]);
          expect(await undo(ctx, who, m, id, 'service.pay'), `again, ${when}`).not.toBeNull();
          expect(await payAsk(ctx, 'playerA', m, id, price), `paid again, ${when}`).toMatchObject({ bought: true });
          expect(await undo(ctx, who, m, id, 'service.pay'), when).toBeNull();
          await drop(ctx, 'playerA', m, id);
        }
      }
    },
  },
  {
    says: 'the Undo of an item that was left at the agreed price gives the item and the coins back and opens the offer again, and so does that of a thing bought; neither once the thing changed',
    mirrors: mirrors('private.undo_left_item, public.leave_for_service_ask, public.buy_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const page = await ctx.build.item(m.h.wren, { name: 'Torn page', qty: 2, stack: 5 });
      const before = await now(ctx, m);
      const gild = await offered(ctx, m, GILD, { heron: 3 });
      const glass = await offered(ctx, m, GLASS, { heron: 1 });
      const open = async () => (await asksHere(ctx, m))!.map((a) => [a.id, a.state]);
      const both = [[gild, 'offer'], [glass, 'offer']];
      for (const who of ['playerA', 'gm'] as const) {
        const left = await leaveFor(ctx, 'playerA', m, gild, page.id, { heron: 3 });
        expect(await open(), ctx.side).toEqual([[glass, 'offer']]);
        const id = String(left.bought && left.leftId);
        expect(await undoLeft(ctx, who, m, id, 'service.leaveItem'), `${who} (${ctx.side})`).toBeNull();
        expect([await now(ctx, m), await open()], `${who} (${ctx.side})`).toEqual([before, both]);
        const bought = await buyAsk(ctx, 'playerA', m, glass, { heron: 1 });
        expect(await undoBuy(ctx, who, m, String(bought.bought && bought.lineId)), `${who} (${ctx.side})`).toBeNull();
        expect([await now(ctx, m), await open()], `${who} (${ctx.side})`).toEqual([before, both]);
      }
      const left = await leaveFor(ctx, 'playerA', m, gild, page.id, { heron: 3 });
      const id = String(left.bought && left.leftId);
      await set(ctx, m, id, 3);
      expect([await undoLeft(ctx, 'playerA', m, id, 'service.leaveItem'), await open()], ctx.side).toEqual([CHANGED, [[glass, 'offer']]]);
    },
  },
  {
    says: 'each step of an ask goes back, the newest first, by the one who took it or by the GM; none before what came after it, and none by a player whose character it is no more',
    mirrors: mirrors('private.request_rules_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx);
      for (const who of ['playerA', 'gm'] as const) {
        const id = await askLine(ctx, m, MAP);
        await answer(ctx, m, id, { heron: 9 });
        expect(await undo(ctx, 'gm', m, id, 'service.ask'), ctx.side).toBe(CHANGED);
        await answer(ctx, m, id, { heron: 2 });
        expect(await undo(ctx, 'gm', m, id, 'service.answer'), ctx.side).toBeNull();
        expect((await asksHere(ctx, m))!.map((a) => [a.state, a.price]), ctx.side).toEqual([['offer', { heron: 9 }]]);
        await drop(ctx, 'playerA', m, id);
        expect(await undo(ctx, 'gm', m, id, 'service.answer'), ctx.side).not.toBeNull();
        expect(await undo(ctx, who, m, id, 'service.drop'), `${who} (${ctx.side})`).toBeNull();
        expect(await undo(ctx, 'playerA', m, id, 'service.answer'), `the GM's own (${ctx.side})`).not.toBeNull();
        expect((await asksHere(ctx, m))!.map((a) => a.price), ctx.side).toEqual([{ heron: 9 }]);
        await drop(ctx, 'playerA', m, id);
        const waits = await askLine(ctx, m, MAP);
        await drop(ctx, 'playerA', m, waits);
        expect(await undo(ctx, who, m, waits, 'service.drop'), `${who} (${ctx.side})`).toBeNull();
        expect((await gmNotices(ctx, m)).map((a) => a.id), ctx.side).toEqual([waits]);
        expect(await undo(ctx, who, m, waits, 'service.ask'), `${who} (${ctx.side})`).toBeNull();
        expect([await asksHere(ctx, m), await gmNotices(ctx, m)], ctx.side).toEqual([[], []]);
      }
      const id = await offered(ctx, m, MAP, { heron: 1 });
      await payAsk(ctx, 'playerA', m, id, { heron: 1 });
      await giveTo(ctx, m, 'playerB');
      expect(await undo(ctx, 'playerA', m, id, 'service.pay'), ctx.side).not.toBeNull();
      expect(await undo(ctx, 'gm', m, id, 'service.pay'), ctx.side).toBeNull();
    },
  },
  {
    says: 'a payment is taken back whole while the purse was used for another thing since: the coins that went for it come back and no others',
    mirrors: mirrors('public.pay_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const id = await offered(ctx, m, MAP, { heron: 1 });
      await payAsk(ctx, 'playerA', m, id, { heron: 1 });
      await ctx.as('playerA', spendCoin, { from: carrierOf(m.h.wren), coins: { heron: 2 }, whatFor: 'Ale' });
      const why = await undo(ctx, 'playerA', m, id, 'service.pay');
      const [coins] = await now(ctx, m);
      // Whole or not at all: the ask is open exactly when the coins are back.
      expect([(coins as { heron: number }).heron, (await asksHere(ctx, m))!.length], ctx.side).toEqual(why === null ? [3, 1] : [2, 0]);
    },
  },
];
