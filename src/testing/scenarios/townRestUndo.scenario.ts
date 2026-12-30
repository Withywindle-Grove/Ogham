// The way back of a rest in a town (#2273; docs/specs/town.md, TWN11, L8): the Undo of its start, of the GM's change of the end
// and of the GM's early end, and the clock that goes back over a dawn or over the end of a full day, by its Undo or by "Set
// the time". The world: rests.ts. Every name is invented.
import { expect } from 'vitest';
import { clockTo, DAY, dawn, dusk, HOUR, NOON, undoClock } from './dawns.ts';
import { atBed, endIt, gainsOf, restFor, rests, setEnd, standingOf, undoRest } from './rests.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2273 (…_town_2273_rest.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2273-rest.test.ts' });
const CHANGED = "That's changed since. Undo the later change first.";
const night = (n: number) => [dawn(n), 'night', 1];
const fullDay = (at: number) => [at, 'day', '1d4'];

export const scenarios: Scenario[] = [
  {
    says: 'the Undo of Rest here ends it as if it had never been, for the player and for the GM, once; after a night it is refused',
    mirrors: mirrors('private.town_rest_rules, public.undoable_makings'),
    async run(ctx) {
      const m = await atBed(ctx);
      for (const who of ['playerA', 'gm'] as const) {
        const id = await rests(ctx, m, 'day', who);
        expect(await undoRest(ctx, 'playerB', m, id), ctx.side).not.toBeNull();
        expect([await undoRest(ctx, who, m, id), await standingOf(ctx, id), (await restFor(ctx, 'playerA', m))!.mine], `${who} (${ctx.side})`).toEqual([null, [dawn(2), 'undone', null], null]);
        expect(await undoRest(ctx, who, m, id), `${who} (${ctx.side})`).toBe('That was already undone.');
      }
      for (const [kind, ends] of [['day', dawn(2)], ['sleep', null]] as const) {
        const id = await rests(ctx, m, kind);
        await clockTo(ctx, m, kind === 'day' ? dawn(1) : dawn(3));
        for (const who of ['playerA', 'gm'] as const) expect(await undoRest(ctx, who, m, id), `${kind}, ${who} (${ctx.side})`).toBe(CHANGED);
        expect((await standingOf(ctx, id))[0], ctx.side).toBe(ends);
        if (kind === 'day') await clockTo(ctx, m, dawn(2));
      }
      expect(await gainsOf(ctx, m), ctx.side).toEqual([night(1), night(2), fullDay(dawn(2)), night(3)]);
    },
  },
  {
    says: "the Undo of the GM's early end opens the rest again before the next dawn, and is refused after it or while the character has another rest",
    mirrors: mirrors('private.town_rest_rules'),
    async run(ctx) {
      const m = await atBed(ctx);
      const day = await rests(ctx, m, 'day');
      await endIt(ctx, 'gm', m, day);
      expect(await undoRest(ctx, 'playerA', m, day, 'town.endRest'), `the player (${ctx.side})`).not.toBeNull();
      await clockTo(ctx, m, dusk(0));
      expect([await undoRest(ctx, 'gm', m, day, 'town.endRest'), await standingOf(ctx, day)], ctx.side).toEqual([null, [dawn(2), null, null]]);
      await endIt(ctx, 'gm', m, day);
      const sleep = await rests(ctx, m, 'sleep');
      expect(await undoRest(ctx, 'gm', m, day, 'town.endRest'), `another rest (${ctx.side})`).toBe(CHANGED);
      expect(await undoRest(ctx, 'playerA', m, sleep), ctx.side).toBeNull();
      await clockTo(ctx, m, dawn(1));
      expect([await undoRest(ctx, 'gm', m, day, 'town.endRest'), await standingOf(ctx, day), await gainsOf(ctx, m)], `a dawn since (${ctx.side})`).toEqual([CHANGED, [dawn(2), 'gm', dusk(0)], []]);
    },
  },
  {
    says: "the Undo of the GM's change puts the end back, the newest first, and is refused once that end is past; the start can't go back under a change that stands",
    mirrors: mirrors('private.town_rest_rules'),
    async run(ctx) {
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      await setEnd(ctx, 'gm', m, id, dusk(1));
      expect(await undoRest(ctx, 'playerA', m, id), ctx.side).toBe(CHANGED);
      expect([await undoRest(ctx, 'gm', m, id, 'town.restUntil'), (await standingOf(ctx, id))[0]], ctx.side).toEqual([null, dawn(2)]);
      await setEnd(ctx, 'gm', m, id, dawn(4));
      await clockTo(ctx, m, dawn(3));
      expect([await undoRest(ctx, 'gm', m, id, 'town.restUntil'), await standingOf(ctx, id)], ctx.side).toEqual([CHANGED, [dawn(4), null, null]]);
    },
  },
  {
    says: 'one Undo of a step of three days, and "Set the time" to before the first dawn, take every night and the day back and open the rest again; the same step gives the same again, once',
    mirrors: mirrors('private.take_back_town_rests'),
    async run(ctx) {
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      for (const back of ['undo', 'set', 'undo'] as const) {
        await clockTo(ctx, m, NOON + 3 * DAY);
        expect(await gainsOf(ctx, m), `${back} (${ctx.side})`).toEqual([night(1), night(2), fullDay(dawn(2))]);
        if (back === 'undo') expect(await undoClock(ctx, m), ctx.side).toBeNull();
        else await clockTo(ctx, m, NOON + HOUR);
        expect([await gainsOf(ctx, m), await standingOf(ctx, id)], `${back} (${ctx.side})`).toEqual([[], [dawn(2), null, null]]);
      }
      // Back to between its two dawns: the first night stays. The Undo of that goes forward again.
      await clockTo(ctx, m, dawn(2) + HOUR);
      await clockTo(ctx, m, dawn(1) + HOUR);
      expect([await gainsOf(ctx, m), (await standingOf(ctx, id))[1]], ctx.side).toEqual([[night(1)], null]);
      expect(await undoClock(ctx, m, 'time.set'), ctx.side).toBeNull();
      expect([await gainsOf(ctx, m), (await standingOf(ctx, id))[1]], ctx.side).toEqual([[night(1), night(2), fullDay(dawn(2))], 'over']);
    },
  },
  {
    says: 'the way back over an end between two dawns takes the day alone back',
    mirrors: mirrors('private.take_back_town_rests'),
    async run(ctx) {
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      await setEnd(ctx, 'gm', m, id, dusk(1) - HOUR);
      await clockTo(ctx, m, dawn(1));
      await clockTo(ctx, m, dusk(1));
      expect((await gainsOf(ctx, m)).length, ctx.side).toBe(2);
      expect([await undoClock(ctx, m), await gainsOf(ctx, m), await standingOf(ctx, id)], ctx.side).toEqual([null, [night(1)], [dusk(1) - HOUR, null, null]]);
    },
  },
  {
    says: 'while the character has a later rest, the Undo of the clock is refused whole; "Set the time" goes through, takes the nights back and leaves the earlier rest ended',
    mirrors: mirrors('private.take_back_town_rests (strict and not)'),
    async run(ctx) {
      const m = await atBed(ctx);
      const first = await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1));
      const second = await rests(ctx, m, 'day');
      expect([await undoClock(ctx, m), await gainsOf(ctx, m)], ctx.side).toEqual([CHANGED, [night(1)]]);
      await clockTo(ctx, m, NOON);
      expect([await gainsOf(ctx, m), await standingOf(ctx, first), (await standingOf(ctx, second))[1]], ctx.side).toEqual([[], [null, 'over', dawn(1)], null]);
    },
  },
  {
    says: 'a rest that the GM ended stays ended when the clock goes back over that hour, and one that ended before it is not touched',
    mirrors: mirrors('private.take_back_town_rests'),
    async run(ctx) {
      const m = await atBed(ctx);
      const sleep = await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1));
      const day = await rests(ctx, m, 'day');
      await clockTo(ctx, m, dawn(1) + 3 * HOUR);
      await endIt(ctx, 'gm', m, day);
      await clockTo(ctx, m, dawn(1) + HOUR);
      expect([await standingOf(ctx, sleep), (await standingOf(ctx, day))[1], await gainsOf(ctx, m)], ctx.side).toEqual([[null, 'over', dawn(1)], 'gm', [night(1)]]);
    },
  },
];
