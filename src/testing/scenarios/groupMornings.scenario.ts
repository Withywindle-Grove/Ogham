// The morning beside what else is under way (M13 of the Scene build, #1804; docs/specs/scene-build.md, SB26): two groups
// asleep, a group awake, a travel day and the town switches, the count to a rest day, a plan on a dungeon map, a night started since, and all of a
// night or none of it. The night's own rules are groupNights.scenario.ts's. Every name is invented.
import { expect } from 'vitest';
import type { Json } from '../../core/database.types.ts';
import { runCommand } from '../../core/commands.ts';
import { loadGridMoves, markersOf } from '../../modules/expedition/bigMap.ts';
import { addLevelGrid, placeParty } from '../../modules/expedition/dungeonMaps.ts';
import { endNight, type NightResult } from '../../modules/expedition/groupNights.ts';
import { loadGroupPlans, setGroupPlan } from '../../modules/expedition/groupPlans.ts';
import { advanceTime, latestClockMove, startExpedition } from '../../modules/expedition/play.ts';
import { answerRest, callRest, restArg, restFlows } from '../../modules/expedition/restFlow.ts';
import { loadSceneSuggestions, sendSceneSuggestion } from '../../modules/expedition/sceneSuggestions.ts';
import { addStatus, loadRests } from '../../modules/expedition/statusPlay.ts';
import { setOutDay } from '../../modules/expedition/townPlay.ts';
import { startTravelDay } from '../../modules/expedition/travelPlay.ts';
import {
  atTheTable, clockOf, HOUR, kept, later, lieDown, mirrors, morning, newestWords, NIGHT, open, readClock, refOf, registry, restOf, rollBack, running, SORE, split, targetOf, undoFromLog, undoFromToast,
} from './groupNights.scenario.ts';
import type { Scenario } from './scenario.ts';

export const scenarios: Scenario[] = [
  {
    says: "two groups asleep at once each have a night and a morning: the second finds the clock at its end and moves nothing, its group still rests, and Undo and roll back take it as one",
    mirrors: mirrors('public.end_night'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const other = await split(ctx, t);
      const first = await lieDown(ctx, t);
      const second = await lieDown(ctx, t, { group: other });
      expect(await open(ctx, t)).toEqual([[1, 0, NIGHT, false], [other, 0, NIGHT, false]]);
      await morning(ctx, t, first);
      expect((await restOf(ctx, t, t.ash)).rested_at, `the other group got nothing (${ctx.side})`).toBeNull();
      expect(await open(ctx, t), `the other still sleeps (${ctx.side})`).toEqual([[other, 0, NIGHT, false]]);

      const before = await kept(ctx, t);
      const clock = await readClock(ctx, t);
      expect(await morning(ctx, t, second, [{ characterId: t.ash.id, well: true, heal: 1 }]), `the clock as it was (${ctx.side})`).toMatchObject({ seconds: NIGHT, version: clock.version });
      expect((await restOf(ctx, t, t.ash)).rested_at, `and rested (${ctx.side})`).toBe(NIGHT);
      // No clock moved: every player's line is the rest's, and only Ash's player reads the result.
      expect(await newestWords(ctx, 'playerA', t), ctx.side).toBe('The party rested until morning.');
      expect(await newestWords(ctx, 'playerB', t), ctx.side).toBe(`The party rested until morning. ${t.ash.name}: 1 HP back.`);
      await undoFromToast(ctx, t, second);
      expect(await kept(ctx, t), `the toast's Undo (${ctx.side})`).toEqual(before);

      await morning(ctx, t, second);
      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `the log's Undo (${ctx.side})`).toEqual(before);

      await morning(ctx, t, second);
      expect((await rollBack(ctx, t)).result).toBe('undone');
      expect(await kept(ctx, t), `roll back, the second night (${ctx.side})`).toEqual(before);
      expect((await rollBack(ctx, t)).result).toBe('undone');
      expect(await open(ctx, t), `roll back, the first (${ctx.side})`).toEqual([[1, 0, NIGHT, false], [other, 0, NIGHT, false]]);
      expect((await readClock(ctx, t)).seconds).toBe(0);
      expect(await ctx.read('gm', (db, user) => latestClockMove(db, t.campaign.id, user.id)), `nothing more to roll back (${ctx.side})`).toBeNull();
    },
  },
  {
    says: 'a group that is awake plays on through the night, which then goes only the rest of the way, and past its end none',
    mirrors: mirrors('public.end_night'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const other = await split(ctx, t);
      const night = await lieDown(ctx, t);
      await later(ctx, t, 4 * HOUR);
      expect((await morning(ctx, t, night)).seconds, ctx.side).toBe(NIGHT);
      expect((await restOf(ctx, t, t.ash)).rested_at, `awake (${ctx.side})`).toBeNull();
      const next = await lieDown(ctx, t, { group: other });
      await later(ctx, t, 11 * HOUR);
      expect((await morning(ctx, t, next)).seconds, `past its end (${ctx.side})`).toBe(NIGHT + 11 * HOUR);
      expect((await restOf(ctx, t, t.ash)).rested_at).toBe(NIGHT + 11 * HOUR);
    },
  },
  {
    says: "a night that reaches a new day starts its travel day and turns the town switch off in the one request, sent twice does it once, and one Undo by either GM's door takes it all back",
    mirrors: mirrors('public.end_night'),
    async run(ctx) {
      const t = await atTheTable(ctx, { out: false });
      const campaignId = t.campaign.id;
      await ctx.as('gm', startExpedition, { campaignId, mode: 'wilderness' });
      await ctx.as('gm', setOutDay, { campaignId, on: true });
      // The travel card made the group's row; the night moves it on to its next day.
      await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 0, total: 6, pace: 'foot', gmPerDay: null });
      const travel = async () => (await ctx.stored('travel_groups', { campaign_id: campaignId })).filter((r) => !r.undone).map((r) => [r.group_number, r.day, r.total]);
      const outDay = async () => (await ctx.stored('campaigns', { id: campaignId }))[0]!.out_day;
      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      expect([await travel(), await outDay()], ctx.side).toEqual([[[1, 0, 6]], true]);

      const results: NightResult[] = [{ characterId: t.wren.id, well: true, heal: 1 }, { characterId: t.ash.id, well: false, conditions: [SORE] }];
      const input = { campaignId, nightId: night.id, clock: await readClock(ctx, t), results, days: [{ group: 1, day: 1, total: 8, pace: 'foot' as const, gmPerDay: null }], resetTown: true };
      const requestId = crypto.randomUUID();
      const send = () => ctx.read('gm', (db, user) => runCommand(registry, db, user, endNight, input, { requestId }));
      const first = await send();
      expect(first, ctx.side).toMatchObject({ ok: true, value: { seconds: NIGHT } });
      const after = { ...(await kept(ctx, t)), travel: await travel(), outDay: await outDay() };
      expect([after.clock, after.nights, after.travel, after.outDay], ctx.side).toEqual([NIGHT, [], [[1, 1, 8]], false]);
      const lines = (await ctx.stored('events', { campaign_id: campaignId })).length;
      expect(await send(), `the same answer (${ctx.side})`).toEqual(first);
      expect({ ...(await kept(ctx, t)), travel: await travel(), outDay: await outDay() }, `and nothing more (${ctx.side})`).toEqual(after);
      expect((await ctx.stored('events', { campaign_id: campaignId })).length, `no line more (${ctx.side})`).toBe(lines);

      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `the log's Undo (${ctx.side})`).toEqual(before);
      expect([await travel(), await outDay()], ctx.side).toEqual([[[1, 0, 6]], true]);
      await ctx.as('gm', endNight, { ...input, clock: await readClock(ctx, t) });
      expect([await travel(), await outDay()], ctx.side).toEqual([[[1, 1, 8]], false]);
      await undoFromToast(ctx, t, night);
      expect(await kept(ctx, t), `the toast's Undo (${ctx.side})`).toEqual(before);
      expect([await travel(), await outDay()], ctx.side).toEqual([[[1, 0, 6]], true]);
    },
  },
  {
    says: 'a party that sleeps outdoors each night gets its rest day when it is due: a night that names no next rest leaves the countdown and an answer given, only the rest day starts it again, and a dungeon counts from the night',
    mirrors: { rule: 'private.apply_rest_flow in supabase/migrations/20261226021634_scene_2106_night_keeps_rest_day.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const t = await atTheTable(ctx, { out: false });
      const campaignId = t.campaign.id;
      await ctx.as('gm', startExpedition, { campaignId, mode: 'wilderness' });
      const party = [t.wren, t.ash, t.moss];
      const characters = party.map(targetOf);
      // A way of exploring by the day, with a rest day in every three.
      const DAY = 24 * HOUR;
      const flow = async () => {
        const now = (await readClock(ctx, t)).seconds;
        const rests = (await ctx.read('gm', (db) => loadRests(db, campaignId)))!;
        const [one] = restFlows({ groups: [{ number: 1, members: party.map((c) => c.id) }], rests, startedAt: 0, now, every: 3 * DAY, step: DAY, byDays: true });
        return [now / DAY, one!.due, one!.stepsLeft, one!.answer];
      };
      const sleep = async () => morning(ctx, t, await lieDown(ctx, t));
      const day = async () => {
        await later(ctx, t, 15 * HOUR);
        await sleep();
        return flow();
      };
      await ctx.as('gm', addStatus, { target: { campaignId, characters: [targetOf(t.ash)], secret: false }, status: { name: 'Marsh song', condition: null, timer: null, untilRest: true, secret: false } });
      expect(await day(), ctx.side).toEqual([1, false, 2, null]);
      expect(await running(ctx, t.ash), `the night is a rest all the same (${ctx.side})`).toEqual([]);
      for (const c of party) expect((await restOf(ctx, t, c)).rested_at, `${c.name} (${ctx.side})`).toBe(DAY);
      expect(await day(), ctx.side).toEqual([2, false, 1, null]);
      // The evening before, the party says that it will rest: a rest called early, whose answer a night does not take away.
      await ctx.as('gm', callRest, { character: targetOf(t.wren) });
      await ctx.as('gm', answerRest, { target: { campaignId, characters }, answer: 'rest' });
      expect(await day(), `the rest day is due, and answered (${ctx.side})`).toEqual([3, true, 0, 'rest']);

      // The rest day: the party rests, the day goes by, and the count starts again where that day began.
      const nextDue = { at: 6 * DAY, unit: 'day', number: 7 };
      await ctx.as('gm', advanceTime, { campaignId, clock: await readClock(ctx, t), seconds: 15 * HOUR, rest: restArg({ actors: party.map((c) => c.id), condition: null, nextDue }) as never });
      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      await morning(ctx, t, night);
      expect(await flow(), `the day after, and the call is over (${ctx.side})`).toEqual([4, false, 2, null]);
      expect((await kept(ctx, t)).rests.map((r) => [r.period_from, r.next_due]), `the due day stands too (${ctx.side})`).toEqual(Array(3).fill([3 * DAY, nextDue]));
      await undoFromLog(ctx, 'gm', t);
      expect(await kept(ctx, t), `one Undo (${ctx.side})`).toEqual(before);
      await morning(ctx, t, night);
      expect(await day(), ctx.side).toEqual([5, false, 1, null]);
      expect(await day(), `the next rest day (${ctx.side})`).toEqual([6, true, 0, null]);
      // Into a dungeon that morning, with a rest in every six turns there: the count to that one starts from the night.
      const now = (await readClock(ctx, t)).seconds;
      const rests = (await ctx.read('gm', (db) => loadRests(db, campaignId)))!;
      expect(restFlows({ groups: [{ number: 1, members: party.map((c) => c.id) }], rests, startedAt: 0, now, every: HOUR, step: 600 }), ctx.side).toMatchObject([{ due: false, stepsLeft: 6 }]);
    },
  },
  {
    says: "a rest day taken on the first step after a night ends what was suggested that morning, though the night's rest was at that same hour, and its one Undo gives it back",
    mirrors: { rule: 'the trigger scene_suggestions_end on public.character_rests in supabase/migrations/20261227000033_scene_n12_rest_ends_suggestions.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const t = await atTheTable(ctx);
      const campaignId = t.campaign.id;
      const characters = [t.wren, t.ash, t.moss].map(targetOf);
      // Answered in the evening; a night that names no next rest keeps the answer (#2106).
      await ctx.as('gm', answerRest, { target: { campaignId, characters }, answer: 'rest' });
      await morning(ctx, t, await lieDown(ctx, t));
      expect((await restOf(ctx, t, t.ash)).rested_at, `rested by the night (${ctx.side})`).toBe(NIGHT);
      const sent = await ctx.as('playerB', sendSceneSuggestion, { character: refOf(t.ash), what: { kind: 'wait', wait: 'dusk' } });
      const standing = async () => ((await ctx.read('gm', (db) => loadSceneSuggestions(db, campaignId))) ?? []).map((s) => s.id);
      expect(await standing(), `suggested that morning (${ctx.side})`).toEqual([sent]);

      await ctx.as('gm', advanceTime, { campaignId, clock: await readClock(ctx, t), seconds: 15 * HOUR, rest: restArg({ actors: characters.map((c) => c.id), condition: null, nextDue: null }) as never });
      const ash = await restOf(ctx, t, t.ash);
      expect([ash.rested_at, ash.chosen_at], `the rest day, counted from the same hour (${ctx.side})`).toEqual([NIGHT, null]);
      expect(await standing(), `the party rested (${ctx.side})`).toEqual([]);
      await undoFromLog(ctx, 'gm', t);
      expect(await standing(), `the step's Undo (${ctx.side})`).toEqual([sent]);
    },
  },
  {
    says: 'a plan drawn before a night is not carried out by it: it stands in the morning and after the Undo, and the next turn carries it out',
    mirrors: { ...mirrors('public.end_night'), test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      // The visit brings its own expedition.
      const t = await atTheTable(ctx, { out: false });
      const campaignId = t.campaign.id;
      const cellar = await ctx.build.place(t.campaign, { name: 'The Bell Cellar' });
      await ctx.build.visit(cellar);
      const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
      const grid = await ctx.as('gm', addLevelGrid, { campaignId, placeId: cellar.id, assetId: map.id, width: 9, height: 7, feet: 5, pixels: 70, walls: [], doors: [] });
      await ctx.as('gm', placeParty, { campaignId, group: 1, gridId: grid.id, at: [1, 1] });
      await ctx.as('gm', setGroupPlan, { campaignId, group: 1, gridId: grid.id, path: [[2, 1], [3, 1]], way: null });
      const now = () =>
        ctx.read('gm', async (db) => ({
          clock: (await clockOf(db, t)).seconds,
          markers: markersOf((await loadGridMoves(db, campaignId))!).map((m) => [m.group, m.at]),
          plans: [...(await loadGroupPlans(db, campaignId))!.values()].map((p) => [p.group, p.path]),
        }));
      const evening = { clock: 0, markers: [[1, [1, 1]]], plans: [[1, [[2, 1], [3, 1]]]] };
      expect(await now(), ctx.side).toEqual(evening);
      const night = await lieDown(ctx, t);
      await morning(ctx, t, night);
      expect(await now(), `in the morning (${ctx.side})`).toEqual({ ...evening, clock: NIGHT });
      await undoFromLog(ctx, 'gm', t);
      expect(await now(), `after its Undo (${ctx.side})`).toEqual(evening);
      await morning(ctx, t, night);
      await ctx.as('gm', advanceTime, { campaignId, clock: await readClock(ctx, t), seconds: 600, plans: [{ group: 1, walked: [[2, 1], [3, 1]] }] });
      expect(await now(), `the next turn (${ctx.side})`).toEqual({ clock: NIGHT + 600, markers: [[1, [3, 1]]], plans: [] });
    },
  },
  {
    says: "the Undo of a morning is refused while a night started since is open, and goes through once that one is taken back",
    mirrors: mirrors('private.group_night_rules'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      await morning(ctx, t, night);
      const next = await lieDown(ctx, t);
      const both = await kept(ctx, t);
      await expect(undoFromToast(ctx, t, night), ctx.side).rejects.toThrow("That's changed since. Undo the later change first.");
      expect(await kept(ctx, t), `nothing changed (${ctx.side})`).toEqual(both);
      await undoFromToast(ctx, t, next, 'night.start');
      await undoFromToast(ctx, t, night);
      expect(await kept(ctx, t), ctx.side).toEqual(before);
    },
  },
  {
    says: "all of a night or none of it: another group's character, a name given twice, a key or a value the database can't read, or an old clock, and nothing changes",
    mirrors: mirrors('public.end_night and private.night_result_ok'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      await split(ctx, t);
      const night = await lieDown(ctx, t);
      const before = await kept(ctx, t);
      const wren = { actor: t.wren.id, well: true };
      const asleep = "Somebody in that night isn't in the group";
      const unread = "That night can't be read.";
      const end = (results: unknown, extra: Record<string, unknown> = {}) =>
        ctx.read('gm', async (db) => {
          const args = { campaign: t.campaign.id, night: night.id, seen_version: (await clockOf(db, t)).version, results: results as Json, ...extra };
          return (await db.rpc('end_night', args)).error?.message ?? 'answered';
        });
      const wrong: [string, unknown, string, Record<string, unknown>?][] = [
        ["the other group's", [{ ...wren, heal: 1 }, { actor: t.ash.id, well: true, heal: 1 }], asleep],
        ['the same one twice', [wren, wren], asleep],
        ['no list', {}, unread],
        ['an unknown key', [{ ...wren, fire: true }], unread],
        ['an unknown key in its spells', [{ ...wren, spells: { ready: [], lost: [] } }], unread],
        ['slept neither way', [{ actor: t.wren.id }], unread],
        ['healing for a bad night', [{ actor: t.wren.id, well: false, heal: 1 }], unread],
        ['half a hit point', [{ ...wren, heal: 1.5 }], unread],
        ['no hit points', [{ ...wren, heal: 0 }], unread],
        ['fewer hit points', [{ ...wren, heal: -3 }], unread],
        ['a spell with no level', [{ ...wren, spells: { ready: [{ spell: 'reed' }] } }], unread],
        ['uses that are no names', [{ ...wren, uses: [7] }], unread],
        ['a condition with no name', [{ ...wren, conditions: [{ note: 'x' }] }], unread],
        ['a key of a condition', [{ ...wren, conditions: [{ ...SORE, source: 'rest' }] }], unread],
        ['one condition twice', [{ ...wren, heal: 1, conditions: [SORE, SORE] }], unread],
        ['a next rest that is none', [wren], unread, { next_due: { at: 'soon', unit: 'turn', number: 3 } }],
        ['a travel day that is none', [wren], 'A day, a budget and a pace are needed.', { days: [{ group: 1 }] }],
        ['an old clock', [wren], "That's changed since. Here's the latest.", { seen_version: 99 }],
      ];
      for (const [what, results, words, extra] of wrong) {
        expect(await end(results, extra), `${what} (${ctx.side})`).toContain(words);
        expect(await kept(ctx, t), `${what}: nothing changed (${ctx.side})`).toEqual(before);
      }
      expect(await end([{ ...wren, heal: 1 }]), ctx.side).toBe('answered');
    },
  },
];
