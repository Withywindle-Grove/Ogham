// What an ask for a service in a town tells, and whom (#2680; docs/specs/town.md, L7, L8 and L15): the asker's player and the
// GM alone, never that a line is hidden, and never what a thing is. The world: serviceAsks.ts. Every name is invented.
import { expect } from 'vitest';
import { answerServiceAsk, askForService } from '../../modules/requests/townServiceAsks.ts';
import { buyerOf, refusal, sentences, undoBuy } from './buying.ts';
import { go } from './inTown.ts';
import { undo as undoLeft } from './leftItems.ts';
import { giveTo, refTo, undo } from './orders.ts';
import { leaksIn, partsOf, type Scenario, type Who } from './scenario.ts';
import {
  allOf, answer, askLine, askWords, asksHere, buyAsk, drop, GILD, GLASS, gmAsks, gmNotices, leaveFor, MAP, newTo, notPaid, OATH, OATH_WORDS, offered, payAsk, sceneAsks, toAsk,
} from './serviceAsks.ts';
import { DEN, openLine, QUILL, TELLER, TRUE_NAME } from './services.ts';
import { eye } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2680 (…_town_2680_service_asks.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2680-service-asks.test.ts' });
const WORDS = 'A song about the eel king';

export const scenarios: Scenario[] = [
  {
    says: 'nothing another player reads changes when a player asks for a service, is answered, pays, buys, leaves an item or lets go, by any Undo of it, or by what is refused, in the same house too: no ask, no price, no payment and no notice (L8)',
    mirrors: mirrors('private.service_asks_read, private.town_part_orders, private.is_town_request'),
    async run(ctx) {
      const m = await toAsk(ctx);
      await go(ctx, 'playerB', m, [m.h.ash], QUILL);
      const page = await ctx.build.item(m.h.wren, { name: 'Torn page' });
      const before = new Set((await allOf(ctx, 'playerB', m)).flatMap(partsOf));
      const same = async (when: string) => {
        expect(await newTo(ctx, 'playerB', m, before), `${when} (${ctx.side})`).toEqual([]);
        expect([await sceneAsks(ctx, m, 'playerB'), await gmAsks(ctx, m, 'playerB')], `${when} (${ctx.side})`).toEqual([[], null]);
      };
      const words = await askWords(ctx, m, WORDS);
      await same('asked in words');
      await answer(ctx, m, words, { heron: 4 });
      await same('answered');
      for (const run of [() => payAsk(ctx, 'playerB', m, words, { heron: 4 }), () => drop(ctx, 'playerB', m, words)]) await expect(run(), ctx.side).rejects.toThrow();
      await same('refused');
      await payAsk(ctx, 'playerA', m, words, { heron: 4 });
      await same('paid');
      expect(await undo(ctx, 'playerA', m, words, 'service.pay'), ctx.side).toBeNull();
      await same('its payment undone');
      await drop(ctx, 'playerA', m, words);
      await same('left');
      const glass = await offered(ctx, m, GLASS, { heron: 1 });
      const bought = await buyAsk(ctx, 'playerA', m, glass, { heron: 1 });
      await same('bought');
      expect(await undoBuy(ctx, 'gm', m, String(bought.bought && bought.lineId)), ctx.side).toBeNull();
      await same('the purchase undone');
      const gild = await offered(ctx, m, GILD, { heron: 2 });
      const left = await leaveFor(ctx, 'playerA', m, gild, page.id, { heron: 2 });
      expect(await undoLeft(ctx, 'playerA', m, String(left.bought && left.leftId), 'service.leaveItem'), ctx.side).toBeNull();
      await same('an item left, and that undone');
      for (const type of ['service.drop', 'service.answer', 'service.ask']) {
        expect(await undo(ctx, 'gm', m, words, type), `${type} (${ctx.side})`).toBeNull();
        await same(`${type} undone`);
      }
      expect((await sentences(ctx, 'playerB', m)).filter((s) => /service|paid|bought|gilded|glass/i.test(s)), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a hidden line, one that is not there, and one at a place that nobody was told of are refused with the same words; one that the GM opened can be asked for, and only the asker reads of it (L15)',
    mirrors: mirrors('public.ask_town_service'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const refusals = [];
      for (const [ref, key] of [[OATH, QUILL.key], ['service:scribe:none', QUILL.key], ['service:owl:owl-reading', DEN.key], ['service:none:none', 'place:none']] as const) {
        refusals.push(await refusal(askLine(ctx, m, ref, { key })));
      }
      expect(new Set(refusals), ctx.side).toEqual(new Set(["That isn't here now."]));
      await expect(askWords(ctx, m, 'Is there an owl?', { key: DEN.key }), ctx.side).rejects.toThrow("That isn't here now.");
      expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), OATH_WORDS), ctx.side).toEqual([]);
      // Open, it can be asked for; what was asked for stays the player's to read.
      await openLine(ctx, m, QUILL, OATH);
      const id = await askLine(ctx, m, OATH);
      expect((await asksHere(ctx, m))!.map((a) => [a.id, a.name]), ctx.side).toEqual([[id, 'Blood oath']]);
      expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), OATH_WORDS), ctx.side).toEqual([]);
    },
  },
  {
    says: 'a thing that players know by its look is asked for, offered and bought by the line’s own name: no read, line or refusal of any player says what it is (L7)',
    mirrors: mirrors('public.ask_town_service, public.buy_service_ask'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const quiet = async (when: string) => {
        for (const who of ['playerA', 'playerB'] as Who[]) {
          const read = (await allOf(ctx, who, m)).join('') + (await sentences(ctx, who, m)).join(' ');
          expect(leaksIn(read, [...TRUE_NAME, 'far-lens']), `${when}, ${who} (${ctx.side})`).toEqual([]);
        }
      };
      const id = await askLine(ctx, m, GLASS);
      await quiet('asked');
      await answer(ctx, m, id, { heron: 4 });
      await quiet('offered');
      expect(await buyAsk(ctx, 'playerA', m, id, { heron: 4 }), ctx.side).toMatchObject({ bought: true });
      expect((await sentences(ctx, 'playerA', m))[0]!.replaceAll(m.h.wren.name, 'Wren'), ctx.side).toBe('You bought An old glass for Wren (4 heron).');
      expect((await ctx.stored('inventory_lines', { actor_id: m.h.wren.id })).map((l) => [l.name, l.identified]), ctx.side).toEqual([['Cloudy lens', false]]);
    },
  },
  {
    says: 'a place that is shut to players since is named in no ask, and what was agreed there stands in each other place’s list and is paid from anywhere in the town; the GM reads the place and the book’s words on the line (L2)',
    mirrors: mirrors('private.service_asks_read, public.service_asks_for_gm'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const id = await offered(ctx, m, MAP, { heron: 3 });
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect([(await sceneAsks(ctx, m)).map((a) => [a.at, a.here]), await notPaid(payAsk(ctx, 'playerA', m, id, { heron: 3 }))], ctx.side).toEqual([
        [[{ key: QUILL.key, place: QUILL.name, ref: MAP }, false]],
        `${m.h.wren.name} isn't at that place.`,
      ]);
      await eye(ctx, m, QUILL, false);
      const asks = await sceneAsks(ctx, m);
      expect([asks.map((a) => [a.at, a.here]), leaksIn(JSON.stringify(asks), [QUILL.name, 'quill-house', 'map-copy'])], ctx.side).toEqual([[[null, true]], []]);
      expect(await asksHere(ctx, m, TELLER), ctx.side).toEqual(asks);
      expect((await gmAsks(ctx, m))!.map((a) => [a.at, a.bookPrice, a.startsAt, a.townId]), ctx.side).toEqual([[{ key: QUILL.key, place: QUILL.name, ref: MAP }, { from: { heron: 2 }, to: { heron: 9 } }, { heron: 2 }, m.market.id]]);
      expect(await payAsk(ctx, 'playerA', m, id, { heron: 3 }), ctx.side).toMatchObject({ bought: true });
    },
  },
  {
    says: 'the asker’s player alone asks and the GM alone answers; a character who is given to another player takes the ask with them, and the one before reads and pays nothing more of it',
    mirrors: mirrors('private.service_ask_for, private.service_asks_read'),
    async run(ctx) {
      const m = await toAsk(ctx);
      const buyer = buyerOf(m.h.wren);
      for (const who of ['playerB', 'gm', 'outsider'] as const) for (const what of [{ ref: MAP }, { words: WORDS }]) await ctx.refused(who, askForService, { buyer, key: QUILL.key, ...what });
      const id = await askWords(ctx, m, WORDS);
      expect(await gmNotices(ctx, m), ctx.side).toEqual([{ id, actorId: m.h.wren.id, name: '', words: WORDS }]);
      const ask = await refTo(ctx, m, id);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) await ctx.refused(who, answerServiceAsk, { ask, price: { heron: 0 } });
      await answer(ctx, m, id, { heron: 2 });
      await giveTo(ctx, m, 'playerB');
      expect([await sceneAsks(ctx, m), (await sceneAsks(ctx, m, 'playerB')).map((a) => a.words)], ctx.side).toEqual([[], [WORDS]]);
      expect(await notPaid(payAsk(ctx, 'playerA', m, id, { heron: 2 })), ctx.side).not.toBeNull();
      expect(leaksIn((await allOf(ctx, 'playerA', m)).slice(-1).join(''), [WORDS]), ctx.side).toEqual([]);
    },
  },
];
