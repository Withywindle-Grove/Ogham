// A character's rest in a town (#2273; docs/specs/town.md, TWN11; twn-37, twn-38, twn-52, twn-63, twn-75): who can begin one,
// when it ends, who changes that, and what each night and each full day gives. What nobody else is told is in
// townRestHidden.scenario.ts, the Undo in townRestUndo.scenario.ts; leaving with an expedition and two requests at once are in
// supabase/tests/town-2273-rest.test.ts. The world: rests.ts. Every name is invented.
import { expect } from 'vitest';
import { setDawnAndDusk } from '../../modules/expedition/dawnAndDusk.ts';
import { endRest, restHere, setRestEnd } from '../../modules/requests/townRest.ts';
import { buyerOf, refusal, sentences } from './buying.ts';
import { clockOf, clockTo, DAY, dawn, dusk, HOUR, NOON } from './dawns.ts';
import { ask, eat, leaveIt, REST, shareWith, taken, TAVERN } from './inns.ts';
import { go, leaveWithout } from './inTown.ts';
import { ATTIC, lives, switched } from './living.ts';
import { LIVING_OPTION } from '../lifestyleCases.ts';
import { atBed, DAY_WORDS, endIt, FULL_DAY, gainsOf, gmRests, nightOf, rest, restFor, rests, setEnd, standingOf } from './rests.ts';
import type { Scenario } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2273 (…_town_2273_rest.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2273-rest.test.ts' });
const night = (n: number, heal: unknown = 1) => [dawn(n), 'night', heal];
const fullDay = (at: number, heal: unknown = '1d4') => [at, 'day', heal];

export const scenarios: Scenario[] = [
  {
    says: 'a sleep moves no clock, ends at the next dawn, and gives what a night in a settlement gives; the player and the GM read until when',
    mirrors: mirrors('public.rest_in_town, private.dawn_rest, public.town_rest_for_players, public.town_rests_for_gm'),
    async run(ctx) {
      const m = await atBed(ctx);
      expect(await restFor(ctx, 'playerA', m), ctx.side).toEqual({ mine: null, sleepEnds: dawn(1), fullDay: { ends: dawn(2), text: DAY_WORDS } });
      const id = await rests(ctx, m, 'sleep');
      const mine = { id, kind: 'sleep', began: NOON, ends: dawn(1) };
      expect([(await clockOf(ctx, m)).seconds, await restFor(ctx, 'playerA', m), await gmRests(ctx, m)], ctx.side).toEqual([NOON, { mine, sleepEnds: null, fullDay: null }, [{ ...mine, actorId: m.h.wren.id, townId: m.market.id }]]);
      await clockTo(ctx, m, dawn(1) - 1);
      expect([await gainsOf(ctx, m), await standingOf(ctx, id)], ctx.side).toEqual([[], [null, null, null]]);
      await clockTo(ctx, m, dawn(1));
      expect([await gainsOf(ctx, m), await standingOf(ctx, id), await gmRests(ctx, m)], ctx.side).toEqual([[night(1)], [null, 'over', dawn(1)], []]);
      expect((await restFor(ctx, 'playerA', m))!.sleepEnds, ctx.side).toBe(dawn(2));
      // The room is still theirs; the next night they did not go to rest.
      await clockTo(ctx, m, dawn(2));
      expect(await gainsOf(ctx, m), ctx.side).toEqual([night(1)]);
    },
  },
  {
    says: 'a full day ends at the first dawn after one whole day and one sleep, whether it begins at dusk, in the night, at dawn or at another hour; each night in it counts, and the day once, at its end',
    mirrors: mirrors('private.full_day_end, private.dawn_rest'),
    async run(ctx) {
      for (const [began, ends, nights] of [[dusk(0), dawn(2), [1, 2]], [dawn(1) - 4 * HOUR, dawn(2), [1, 2]], [dawn(1), dawn(2), [2]], [dawn(1) + 4 * HOUR, dawn(3), [2, 3]]] as const) {
        const m = await atBed(ctx);
        await clockTo(ctx, m, began);
        expect((await restFor(ctx, 'playerA', m))!.fullDay!.ends, `from ${began} (${ctx.side})`).toBe(ends);
        const id = await rests(ctx, m, 'day');
        expect((await restFor(ctx, 'playerA', m))!.mine, `from ${began} (${ctx.side})`).toEqual({ id, kind: 'day', began, ends });
        await clockTo(ctx, m, ends - 1);
        expect([await gainsOf(ctx, m), await standingOf(ctx, id)], `from ${began} (${ctx.side})`).toEqual([nights.slice(0, -1).map((n) => night(n)), [ends, null, null]]);
        await clockTo(ctx, m, ends);
        expect([await gainsOf(ctx, m), await standingOf(ctx, id)], `from ${began} (${ctx.side})`).toEqual([[...nights.map((n) => night(n)), fullDay(ends)], [ends, 'over', ends]]);
      }
    },
  },
  {
    says: 'one step of three days over the end of a full day gives its two nights and its day, and nothing after it',
    mirrors: mirrors('private.town_dawn, private.dawn_rest'),
    async run(ctx) {
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      await clockTo(ctx, m, NOON + 3 * DAY);
      expect([await gainsOf(ctx, m), await standingOf(ctx, id)], ctx.side).toEqual([[night(1), night(2), fullDay(dawn(2))], [dawn(2), 'over', dawn(2)]]);
    },
  },
  {
    says: 'the GM changes when a full day ends: at a time between two dawns the day is given then, in a step to that time and in a step far past it, with no night of its own',
    mirrors: mirrors('public.set_town_rest_end, private.town_dawn'),
    async run(ctx) {
      for (const to of [dawn(1) + 4 * HOUR, dusk(3)]) {
        const m = await atBed(ctx);
        const id = await rests(ctx, m, 'day');
        const ends = dawn(1) + 4 * HOUR;
        expect(await setEnd(ctx, 'gm', m, id, ends), ctx.side).toEqual({ done: true, restId: id });
        expect((await restFor(ctx, 'playerA', m))!.mine!.ends, ctx.side).toBe(ends);
        await clockTo(ctx, m, ends - 1);
        expect((await standingOf(ctx, id))[1], ctx.side).toBeNull();
        await clockTo(ctx, m, to);
        expect([await gainsOf(ctx, m), await standingOf(ctx, id)], ctx.side).toEqual([[night(1), fullDay(ends)], [ends, 'over', ends]]);
      }
      // Later than it was: each night until then counts, the day once.
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      await setEnd(ctx, 'gm', m, id, dusk(3));
      await clockTo(ctx, m, dawn(5));
      expect(await gainsOf(ctx, m), ctx.side).toEqual([night(1), night(2), night(3), fullDay(dusk(3))]);
    },
  },
  {
    says: 'an end that is now or past is refused, so is an end of a sleep, and a change of a rest that is over; nothing changes',
    mirrors: mirrors('public.set_town_rest_end, public.end_town_rest, private.rest_to_change'),
    async run(ctx) {
      const m = await atBed(ctx);
      const day = await rests(ctx, m, 'day');
      const past = { done: false, message: 'That time is past. Nothing changed.' };
      expect([await setEnd(ctx, 'gm', m, day, NOON), await setEnd(ctx, 'gm', m, day, NOON - HOUR)], ctx.side).toEqual([past, past]);
      expect(await standingOf(ctx, day), ctx.side).toEqual([dawn(2), null, null]);
      expect(await endIt(ctx, 'gm', m, day), ctx.side).toEqual({ done: true, restId: day });
      const over = { done: false, message: 'That rest is over. Nothing changed.' };
      expect([await setEnd(ctx, 'gm', m, day, dawn(3)), await endIt(ctx, 'gm', m, day)], ctx.side).toEqual([over, over]);
      const sleep = await rests(ctx, m, 'sleep', 'gm');
      expect(await setEnd(ctx, 'gm', m, sleep, dawn(3)), ctx.side).toEqual({ done: false, message: 'A sleep ends at dawn. Nothing changed.' });
    },
  },
  {
    says: "only the character's player and the GM begin a rest, and only the GM changes its end or ends it early: another gets the usual refusal, and so does the player",
    mirrors: mirrors('private.inn_guest, public.set_town_rest_end, public.end_town_rest'),
    async run(ctx) {
      const m = await atBed(ctx);
      await ctx.refused('playerB', restHere, { guest: buyerOf(m.h.wren), kind: 'sleep' });
      const restId = await rests(ctx, m, 'day');
      for (const who of ['playerA', 'playerB'] as const) {
        await ctx.refused(who, setRestEnd, { campaignId: m.h.campaign.id, restId, ends: dawn(4) });
        await ctx.refused(who, endRest, { campaignId: m.h.campaign.id, restId });
      }
      expect(await standingOf(ctx, restId), ctx.side).toEqual([dawn(2), null, null]);
    },
  },
  {
    says: 'a rest that is cut short gives nothing for the day that is not finished; a night that was slept counts, and so does an earlier full day',
    mirrors: mirrors('public.end_town_rest, private.dawn_rest'),
    async run(ctx) {
      const m = await atBed(ctx);
      const first = await rests(ctx, m, 'day');
      await clockTo(ctx, m, dawn(1) + 2 * HOUR);
      await endIt(ctx, 'gm', m, first);
      expect([await gainsOf(ctx, m), await standingOf(ctx, first)], ctx.side).toEqual([[night(1)], [dawn(2), 'gm', dawn(1) + 2 * HOUR]]);
      // A full day finished, then a second cut short in its afternoon.
      await rests(ctx, m, 'day');
      await clockTo(ctx, m, dawn(3) + HOUR);
      const slept = [night(1), night(2), night(3), fullDay(dawn(3))];
      expect(await gainsOf(ctx, m), ctx.side).toEqual(slept);
      const second = await rests(ctx, m, 'day');
      await clockTo(ctx, m, dusk(3) - 2 * HOUR);
      await endIt(ctx, 'gm', m, second);
      await clockTo(ctx, m, dawn(6));
      expect(await gainsOf(ctx, m), ctx.side).toEqual(slept);
      // A sleep that the GM ended gives nothing.
      await endIt(ctx, 'gm', m, await rests(ctx, m, 'sleep'));
      await clockTo(ctx, m, dawn(7));
      expect(await gainsOf(ctx, m), ctx.side).toEqual(slept);
    },
  },
  {
    says: 'two rests one after the other each give their own; while one is under way another is refused',
    mirrors: mirrors('public.rest_in_town'),
    async run(ctx) {
      const m = await atBed(ctx);
      await rests(ctx, m, 'sleep');
      const already = { done: false, message: `${m.h.wren.name} is resting already. Nothing changed.` };
      expect([await rest(ctx, 'playerA', m, 'day'), await rest(ctx, 'gm', m, 'sleep')], ctx.side).toEqual([already, already]);
      await clockTo(ctx, m, dawn(1));
      await rests(ctx, m, 'day');
      await clockTo(ctx, m, dawn(2));
      expect(await gainsOf(ctx, m), ctx.side).toEqual([night(1), night(2), fullDay(dawn(2))]);
    },
  },
  {
    says: 'a resting character walks about the town, eats and gives up the inn for another house, and rests on',
    mirrors: mirrors('public.town_rest_for_players (nothing in the town ends a rest)'),
    async run(ctx) {
      const m = await atBed(ctx);
      const id = await rests(ctx, m, 'day');
      const stew = await ask(ctx, m, 'Barley soup');
      expect((await eat(ctx, 'playerA', stew)).bought, ctx.side).toBe(true);
      for (const to of [TAVERN, null, REST]) await go(ctx, 'playerA', m, [m.h.wren], to);
      expect((await restFor(ctx, 'playerA', m))!.mine!.id, ctx.side).toBe(id);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      await clockTo(ctx, m, dawn(2));
      expect(await gainsOf(ctx, m), ctx.side).toEqual([night(1), night(2), fullDay(dawn(2))]);
    },
  },
  {
    says: 'a character needs a room in the town, their own or shared; paying for one is no rest',
    mirrors: mirrors('private.town_to_rest_in'),
    async run(ctx) {
      const m = await atBed(ctx, { room: false });
      const none = { done: false, message: `${m.h.wren.name} has no room in this town. Nothing changed.` };
      expect([await rest(ctx, 'playerA', m, 'sleep'), await rest(ctx, 'gm', m, 'day'), await restFor(ctx, 'playerA', m)], ctx.side).toEqual([none, none, { mine: null, sleepEnds: null, fullDay: null }]);
      const attic = await taken(ctx, 'playerA', await ask(ctx, m, ATTIC));
      await clockTo(ctx, m, dawn(1));
      expect(await gainsOf(ctx, m), `a room alone (${ctx.side})`).toEqual([]);
      expect((await rest(ctx, 'playerB', m, 'sleep', m.h.ash)).done, ctx.side).toBe(false);
      await shareWith(ctx, 'playerA', m.h.wren, attic, [m.h.ash]);
      await rests(ctx, m, 'sleep', 'playerB', m.h.ash);
      // Leaving the room is no end of the rest.
      await leaveIt(ctx, 'playerB', m.h.ash, attic);
      await clockTo(ctx, m, dawn(2));
      expect([await gainsOf(ctx, m), await gainsOf(ctx, m, m.h.ash)], ctx.side).toEqual([[], [night(2)]]);
    },
  },
  {
    says: 'with no full day in the setting there is only the sleep; a setting that gives no healing still counts the night, with nothing',
    mirrors: mirrors('private.full_day_rest, private.town_rest_heals'),
    async run(ctx) {
      const m = await atBed(ctx, { fullDay: null, rules: {} });
      expect((await restFor(ctx, 'playerA', m))!, ctx.side).toEqual({ mine: null, sleepEnds: dawn(1), fullDay: null });
      expect(await rest(ctx, 'playerA', m, 'day'), ctx.side).toEqual({ done: false, message: 'This setting has no full day of rest. Nothing changed.' });
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1));
      expect(await gainsOf(ctx, m), ctx.side).toEqual([night(1, null)]);
    },
  },
  {
    says: "a full day behind an option is there while the option is on; a way of living's own healing counts in place of the settlement's, for the one who lives so",
    mirrors: mirrors('private.full_day_rest, private.town_rest_heals'),
    async run(ctx) {
      const m = await atBed(ctx, {
        fullDay: { ...FULL_DAY, heal: 3, option: 'fen-living=on' }, rules: nightOf('1d3'), options: [LIVING_OPTION],
        lifestyles: [{ name: 'Fancy', rate: '–', option: 'fen-living=on', onGoodRest: [{ heal: 5 }] }, { name: 'Poor', rate: '–', option: 'fen-living=on', onGoodRest: [] }],
      });
      expect((await restFor(ctx, 'playerA', m))!.fullDay, ctx.side).toBeNull();
      await switched(ctx, m, true);
      await shareWith(ctx, 'playerA', m.h.wren, String((await ctx.stored('town_rooms', { actor_id: m.h.wren.id }))[0]!.id), [m.h.ash]);
      await lives(ctx, m, 'fancy');
      await rests(ctx, m, 'day');
      await rests(ctx, m, 'sleep', 'playerB', m.h.ash);
      await clockTo(ctx, m, dawn(1));
      await lives(ctx, m, 'poor');
      await clockTo(ctx, m, dawn(2));
      expect([await gainsOf(ctx, m), await gainsOf(ctx, m, m.h.ash)], ctx.side).toEqual([[night(1, 5), night(2, null), fullDay(dawn(2), 3)], [night(1, '1d3')]]);
    },
  },
  {
    says: "with the GM's own hour of dawn, the end that the app fills in and the end of a sleep follow it, and no day has two nights",
    mirrors: mirrors('private.next_dawn_or_dusk, private.dawn_rest'),
    async run(ctx) {
      const m = await atBed(ctx);
      const campaignId = m.h.campaign.id;
      await ctx.as('gm', setDawnAndDusk, { campaignId, hours: { dawn: 8 * HOUR, dusk: 20 * HOUR } });
      expect((await restFor(ctx, 'playerA', m))!, ctx.side).toMatchObject({ sleepEnds: dawn(1) + 2 * HOUR, fullDay: { ends: dawn(2) + 2 * HOUR } });
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dawn(1) + 2 * HOUR);
      await rests(ctx, m, 'sleep');
      await clockTo(ctx, m, dusk(1));
      await ctx.as('gm', setDawnAndDusk, { campaignId, hours: null });
      await clockTo(ctx, m, dawn(2) + 3 * HOUR);
      expect(await gainsOf(ctx, m), ctx.side).toEqual([[dawn(1) + 2 * HOUR, 'night', 1], night(2)]);
    },
  },
  {
    says: 'one who leaves the town rests no longer from then on, and gets nothing at the dawn; one who stayed behind does',
    mirrors: mirrors('private.dawn_rest; and private.leave_towns of #2272'),
    async run(ctx) {
      const m = await atBed(ctx);
      const attic = String((await ctx.stored('town_rooms', { actor_id: m.h.wren.id }))[0]!.id);
      await shareWith(ctx, 'playerA', m.h.wren, attic, [m.h.ash]);
      const wren = await rests(ctx, m, 'day');
      await go(ctx, 'playerB', m, [m.h.ash], REST);
      const ash = await rests(ctx, m, 'sleep', 'playerB', m.h.ash);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect([await restFor(ctx, 'playerA', m), (await gmRests(ctx, m)).map((r) => r.id)], ctx.side).toEqual([null, [ash]]);
      await clockTo(ctx, m, dawn(1));
      expect([await gainsOf(ctx, m), await gainsOf(ctx, m, m.h.ash)], ctx.side).toEqual([[], [night(1)]]);
      expect([await standingOf(ctx, wren), await standingOf(ctx, ash)], ctx.side).toEqual([[dawn(2), 'left', NOON], [null, 'over', dawn(1)]]);
    },
  },
  {
    says: 'the log says who went to rest, what the clock brought, and what the GM changed',
    mirrors: mirrors('public.logged_commands (its sentences: src/modules/requests/townRest.ts)'),
    async run(ctx) {
      const m = await atBed(ctx);
      const wren = m.h.wren.name;
      const id = await rests(ctx, m, 'day');
      await setEnd(ctx, 'gm', m, id, dawn(1) + HOUR);
      await clockTo(ctx, m, dawn(1) + HOUR);
      await endIt(ctx, 'gm', m, await rests(ctx, m, 'sleep'));
      const said = (await sentences(ctx, 'playerA', m)).filter((s) => /\brest|slept/.test(s)).map((s) => s.replace(/^gm\S* /, 'gm ')).reverse();
      expect(said, ctx.side).toEqual([
        `You put ${wren} to rest for a full day.`, `gm changed when the full day of rest of ${wren} ends.`, `${wren} slept a night in the town.`, `${wren} finished a full day of rest.`,
        `You put ${wren} to rest until dawn.`, `gm ended the rest of ${wren}.`,
      ]);
      expect((await sentences(ctx, 'playerB', m)).filter((s) => /\brest\b|slept/.test(s)), ctx.side).toEqual([]);
      expect(await refusal(ctx.as('playerA', restHere, { guest: buyerOf(m.h.wren), kind: 'sleep' })), ctx.side).toBeNull();
    },
  },
];
