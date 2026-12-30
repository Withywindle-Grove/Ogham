// What nobody else learns of a rest in a town (#2273; docs/specs/town.md, L9): who rests, until when, that a rest ended, and
// what it gave are for the character's player and the GM. Another player, one who shares the room too, reads the same word for
// word as when nobody rests. The world: rests.ts. Every name is invented.
import { expect } from 'vitest';
import { clockTo, dawn, dusk, HOUR, masked, undoClock } from './dawns.ts';
import { allOf, shareWith, type Inns } from './inns.ts';
import { leaveWithout } from './inTown.ts';
import { atBed, endIt, gainsOf, gmRests, nightOf, rest, restFor, rests, setEnd, undoRest } from './rests.ts';
import { leaksIn, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2273 (…_town_2273_rest.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2273-rest.test.ts' });
const REST_WORDS = ['town.restHere', 'town.restUntil', 'town.endRest', 'town.restNight', 'town_rests', 'town_rest_gains', '7171717'];

/** Each step in two worlds, one where Wren rests and one where nobody does: `act` is done only in the first, `both` in each. */
type Steps = (m: Inns, act: (run: () => Promise<unknown>) => Promise<void>, both: (run: () => Promise<unknown>) => Promise<void>) => Promise<void>;
async function sameForAsh(ctx: ScenarioContext, shares: boolean, steps: Steps): Promise<void> {
  const world = async (resting: boolean) => {
    const m = await atBed(ctx, { rules: nightOf(7171717), fullDay: { heal: '7171717d4', text: 'Lie still.' } });
    if (shares) await shareWith(ctx, 'playerA', m.h.wren, String((await ctx.stored('town_rooms', { actor_id: m.h.wren.id }))[0]!.id), [m.h.ash]);
    const reads: string[][] = [];
    const both = async (run: () => Promise<unknown>) => {
      await run();
      reads.push(await masked(ctx, 'playerB', m));
    };
    await steps(m, (run) => both(async () => (resting ? run() : undefined)), both);
    if (resting) expect(leaksIn((await allOf(ctx, 'playerB', m)).join(''), REST_WORDS), ctx.side).toEqual([]);
    return reads;
  };
  const [without, resting] = [await world(false), await world(true)];
  for (const [at, read] of resting.entries()) expect(read, `read ${at} (${ctx.side})`).toEqual(without[at]);
}

export const scenarios: Scenario[] = [
  ...[false, true].flatMap((shares): Scenario[] => [
    {
      says: `another character's player who ${shares ? 'shares the room' : 'has no part in the room'} reads the same word for word whether this one goes to rest, has the end changed, is woken early and has each of these undone, or never rests`,
      mirrors: mirrors('private.log_audience_town_rests, the access rules of public.town_rests'),
      run: (ctx) =>
        sameForAsh(ctx, shares, async (m, act) => {
          let id = '';
          await act(async () => undoRest(ctx, 'playerA', m, await rests(ctx, m, 'sleep')));
          await act(async () => {
            id = await rests(ctx, m, 'day');
          });
          await act(() => setEnd(ctx, 'gm', m, id, dawn(1) + HOUR));
          await act(() => endIt(ctx, 'gm', m, id));
          await act(() => undoRest(ctx, 'gm', m, id, 'town.endRest'));
        }),
    },
    {
      says: `another character's player who ${shares ? 'shares the room' : 'has no part in the room'} reads the same word for word whether this one sleeps, finishes the day, goes back over it with the clock${shares ? '' : ' and leaves the town'}, or never rests`,
      mirrors: mirrors('private.log_audience_town_rests, private.log_audience_town_rest_gains, the access rules of both tables'),
      run: (ctx) =>
        sameForAsh(ctx, shares, async (m, act, both) => {
          await act(async () => setEnd(ctx, 'gm', m, await rests(ctx, m, 'day'), dawn(1) + HOUR));
          await both(() => clockTo(ctx, m, dawn(1)));
          await both(() => clockTo(ctx, m, dawn(1) + HOUR));
          await both(async () => expect(await undoClock(ctx, m), ctx.side).toBeNull());
          await both(() => clockTo(ctx, m, dusk(1)));
          if (shares) return;
          await act(() => rests(ctx, m, 'day', 'gm'));
          await both(async () => {
            await leaveWithout(ctx, m, m.h.ash, m.hut);
            await clockTo(ctx, m, dawn(2));
          });
        }),
    },
  ]),
  {
    says: "a full day and a night's healing that the pack keeps for the GM are not there: a sleep alone, and it gives nothing",
    mirrors: mirrors('private.open_rules_sets'),
    async run(ctx) {
      const m = await atBed(ctx, { rules: { ...nightOf(7171717), gmOnly: ['settlement', 'betweenAdventures'] }, fullDay: { heal: '7171717d4', text: 'Lie still.' } });
      expect((await restFor(ctx, 'playerA', m))!.fullDay, ctx.side).toBeNull();
      expect(await rest(ctx, 'gm', m, 'day'), ctx.side).toEqual({ done: false, message: 'This setting has no full day of rest. Nothing changed.' });
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1));
      expect(await gainsOf(ctx, m), ctx.side).toEqual([[dawn(1), 'night', null]]);
      expect(leaksIn((await allOf(ctx, 'playerA', m)).join(''), ['7171717', 'Lie still']), ctx.side).toEqual([]);
    },
  },
  {
    says: 'the read of a rest is for its own player, and for the GM as that player; the GM alone reads the list; what is not theirs answers as what is not there',
    mirrors: mirrors('public.town_rest_for_players, public.town_rests_for_gm'),
    async run(ctx) {
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      expect([(await restFor(ctx, 'playerA', m))!.mine!.id, (await restFor(ctx, 'gm', m, m.h.wren, 'playerA'))!.mine!.id], ctx.side).toEqual([id, id]);
      expect([await restFor(ctx, 'playerB', m), await restFor(ctx, 'playerB', m, m.h.wren, 'playerA'), await restFor(ctx, 'gm', m), await restFor(ctx, 'outsider', m)], ctx.side).toEqual([null, null, null, null]);
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(await gmRests(ctx, m, who), `${who} (${ctx.side})`).toEqual([]);
      expect((await rest(ctx, 'playerB', m, 'sleep', m.h.ash)).done, ctx.side).toBe(false);
    },
  },
];
