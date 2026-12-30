// The way back of leaving a town with a room (#2272; docs/specs/town.md, TWN11, "Leaving"): the Undo of the answer, and the
// Undo of Start expedition with the question open and after the answer. The world: leavings.ts. Every name is invented.
import { expect } from 'vitest';
import { coinsOf } from './buying.ts';
import { atNoon, clockTo, dawn, nightsOf, standing } from './dawns.ts';
import { ask, eat, shareWith, taken, type Way } from './inns.ts';
import { ATTIC } from './living.ts';
import { allLeave, answered, asked, questions, sharing, undoAnswer, undoStart } from './leavings.ts';
import { atBed, gainsOf, rests, standingOf } from './rests.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2272 (…_town_2272_leave.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2272-leave.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const HERONS = { heron: 100 };

export const scenarios: Scenario[] = [
  {
    says: 'the Undo of Start with the question open takes it away and puts the room, the share and the rest back; the next dawn is as if nobody had left',
    mirrors: mirrors('private.start_undone'),
    async run(ctx) {
      const m = await atBed(ctx);
      const room = String((await ctx.stored('town_rooms', { actor_id: m.h.wren.id }))[0]!.id);
      await shareWith(ctx, 'playerA', m.h.wren, room, [m.h.ash]);
      const rest = await rests(ctx, m, 'sleep');
      await allLeave(ctx, m);
      expect([(await questions(ctx, 'gm', m)).length, await sharing(ctx, room), (await standingOf(ctx, rest))[1]], ctx.side).toEqual([1, 0, 'left']);
      expect(await undoStart(ctx, m), ctx.side).toBeNull();
      expect([await questions(ctx, 'gm', m), await sharing(ctx, room), await standingOf(ctx, rest)], ctx.side).toEqual([[], 1, [null, null, null]]);
      await clockTo(ctx, m, dawn(1));
      expect([await standing(ctx, m, room), (await gainsOf(ctx, m)).length], ctx.side).toEqual([[{ heron: 297 }, 1, null, null], 1]);
      // Another start asks again.
      await allLeave(ctx, m);
      expect((await questions(ctx, 'gm', m)).length, ctx.side).toBe(1);
    },
  },
  {
    says: 'the Undo of Start after an answer gives the coins back and opens the room again: kept, given up, paid afterwards, and kept until its nights were over',
    mirrors: mirrors('private.start_undone'),
    async run(ctx) {
      const byDay: Way = { pay: 'byDay' };
      for (const [way, keep, until] of [[byDay, 3, 0], [byDay, 0, 0], [{ pay: 'afterwards' }, 0, 0], [byDay, 1, 2]] as [Way, number, number][]) {
        const m = await atNoon(ctx, { coins: { crown: 1, heron: 20 } });
        const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC), way);
        await clockTo(ctx, m, dawn(1));
        const before = await standing(ctx, m, room);
        await allLeave(ctx, m);
        await answered(ctx, 'playerA', m, keep);
        if (until) await clockTo(ctx, m, dawn(until));
        const of = `${way.pay}, ${keep} (${ctx.side})`;
        expect((await standing(ctx, m, room))[2], of).toBe(until ? 'over' : keep ? null : 'left');
        // The dawn that ended the nights stands: it counted one.
        if (until) before[1] = Number(before[1]) + 1;
        expect([await undoStart(ctx, m), await standing(ctx, m, room), await questions(ctx, 'gm', m)], of).toEqual([null, before, []]);
      }
    },
  },
  {
    says: 'when other coins were spent since the answer, the Undo of Start gives back what the answer took and no more',
    mirrors: mirrors('private.start_undone'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HERONS });
      const stew = await ask(ctx, m, 'Eel stew');
      await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      await answered(ctx, 'playerA', m, 2);
      const [purse] = await ctx.stored('purses', { actor_id: m.h.wren.id });
      expect((await eat(ctx, 'playerA', stew)).bought, `nobody eats there from the road (${ctx.side})`).toBe(false);
      expect((purse!.coins as typeof HERONS).heron, ctx.side).toBe(94);
      expect([await undoStart(ctx, m), await coinsOf(ctx, m.h.wren)], ctx.side).toEqual([null, HERONS]);
    },
  },
  {
    says: 'the Undo of an answer, by the player or the GM, gives the coins and the room back and opens the question again; that Undo is final, as for any payment',
    mirrors: mirrors('private.town_leaving_rules, public.undoable_makings'),
    async run(ctx) {
      for (const who of ['playerA', 'gm'] as const) {
        const m = await atNoon(ctx, { coins: HERONS });
        const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
        await allLeave(ctx, m);
        for (const keep of [4, 0]) {
          const id = await answered(ctx, 'playerA', m, keep);
          expect(await undoAnswer(ctx, 'playerB', m, id), ctx.side).not.toBeNull();
          expect([await undoAnswer(ctx, who, m, id), await standing(ctx, m, room), await asked(ctx, 'playerA', m)], `${who}, ${keep} (${ctx.side})`).toEqual([null, [HERONS, 0, null, null], [[ATTIC, 'byDay', { heron: 3 }, 0]]]);
        }
        const last = await answered(ctx, 'playerA', m, 2);
        expect(await undoAnswer(ctx, who, m, last), ctx.side).toBeNull();
        await answered(ctx, 'gm', m, 3);
        expect(await undoAnswer(ctx, who, m, last, 'event.undo'), `${who} (${ctx.side})`).toMatch(/^An Undo of a payment can't be undone/);
        expect(await coinsOf(ctx, m.h.wren), ctx.side).toEqual({ heron: 91 });
      }
    },
  },
  {
    says: 'an answer whose nights are over can not be undone any more, and nothing changes',
    mirrors: mirrors('private.town_leaving_rules'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HERONS });
      const room = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await allLeave(ctx, m);
      const id = await answered(ctx, 'playerA', m, 1);
      await clockTo(ctx, m, dawn(1));
      expect((await nightsOf(ctx, m)).map((n) => (n as unknown[])[2]), ctx.side).toEqual(['over']);
      expect([await undoAnswer(ctx, 'gm', m, id), await standing(ctx, m, room)], ctx.side).toEqual([CHANGED, [{ heron: 97 }, 1, 'over', dawn(1)]]);
    },
  },
];
