// Fast travel on a known road (#2255; docs/specs/town.md, "TWN14: Start expedition, and those who stay"): what the player
// of one who stays reads of where the party went comes first. Then the clock, each dawn on the road, the arrival, and the
// one Undo. The same request twice, and two starts at once, are in supabase/tests/town-2255-known-road.test.ts. The world:
// inTown.ts, and dawns.ts for the nights. Every name is invented.
import { expect } from 'vitest';
import { fastTravel, loadScene, startExpedition } from '../../modules/expedition/play.ts';
import { sentences } from './buying.ts';
import { atNoon, dawn, DAY, dusk, HOUR, NOON, nightsOf } from './dawns.ts';
import { apart, everything } from './heron.ts';
import { ask, taken } from './inns.ts';
import { everyTownRead, inTown, seen, whereabouts } from './inTown.ts';
import type { CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { inTheMarket, type Market, TOWN } from './stiltMarket.ts';

const mirrors = (rule = 'public.fast_travel') => ({ rule: `${rule} in supabase/migrations/20270102001150_town_2255_known_road.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2255-known-road.test.ts' });
const allOf = async (ctx: ScenarioContext, who: Who, m: Market) => (await everything(ctx, who, m.h)).all + (await everyTownRead(ctx, who, m)) + (await logRead(ctx, who, m.h.campaign.id)).all;
const travel = (ctx: ScenarioContext, m: Market, to: PlaceHandle, travelSeconds: number, goes?: CharacterHandle[]) =>
  ctx.as('gm', fastTravel, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: to.id, travelSeconds, ...(goes ? { who: goes.map((c) => c.id) } : {}) });
const seconds = async (ctx: ScenarioContext, m: Market) => Number((await ctx.stored('campaign_clocks', { campaign_id: m.h.campaign.id }))[0]?.seconds ?? 0);
const tripNow = async (ctx: ScenarioContext, m: Market) => (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!.expedition;
/** Where each group stands now: the names of the places, by group. An ended expedition leaves its last visit open, and a table answers in no order, so the newest visit of each group counts. */
const stands = async (ctx: ScenarioContext, m: Market) => {
  const places = await ctx.stored('places', { campaign_id: m.h.campaign.id });
  const visits = (await ctx.stored('group_places', { campaign_id: m.h.campaign.id, moved_on: false, undone: false })).sort((a, b) => Date.parse(String(a.created_at)) - Date.parse(String(b.created_at)));
  return Object.fromEntries(visits.map((v) => [String(v.group_number), String(places.find((p) => p.id === v.place_id)?.name)]));
};
const undoTravel = async (ctx: ScenarioContext, m: Market, trip: string) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'expeditions', id: trip }, 'expedition.fastTravel') });
/** What the database says to a call as it stands. */
const answerTo = (ctx: ScenarioContext, who: Who, m: Market, place: string, travel_seconds: number, going?: string[]) =>
  ctx.read(who, async (db) => {
    const { error } = await db.rpc('fast_travel', { campaign: m.h.campaign.id, mode_id: 'wilderness', place, travel_seconds, ...(going ? { who: going } : {}) });
    return error?.message ?? null;
  });
const HEAD = { heron: 60 };
const ATTIC = { heron: 3 };

export const scenarios: Scenario[] = [
  {
    says: 'the party travels fast without Ash: the player of Ash reads neither where to nor what is there, by any read or log line, and Ash stays where they are; the player who goes reads it',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      const gate = await m.h.place('gate');
      const trip = await travel(ctx, m, gate, 2 * DAY, [m.h.wren]);
      expect(trip.whoWent, ctx.side).toEqual([m.h.wren.id]);
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['The Reed Gate', gate.id]), `the one who goes (${ctx.side})`).not.toEqual([]);
      expect(leaksIn(await allOf(ctx, 'playerB', m), ['The Reed Gate', gate.id]), `the one who stays (${ctx.side})`).toEqual([]);
      expect(leaksIn((await everything(ctx, 'gm', m.h, 'playerB')).all, ['The Reed Gate', gate.id]), `the GM as the one who stays (${ctx.side})`).toEqual([]);
      expect(await seen(ctx, 'playerB', m), ctx.side).toEqual({ wren: 'nowhere', ash: null });
    },
  },
  {
    says: 'a travel time of 0 leaves the clock as it is, and the party stands at the place at once, as after Start expedition; the GM reads one line',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      const before = await seconds(ctx, m);
      const trip = await travel(ctx, m, m.hut, 0);
      expect([await seconds(ctx, m), await stands(ctx, m), [...trip.whoWent].sort()], ctx.side).toEqual([before, { 1: 'The Eel Hut' }, [m.h.wren.id, m.h.ash.id].sort()]);
      expect((await sentences(ctx, 'gm', m)).filter((s) => s.includes(' started an expedition')), ctx.side).toEqual([expect.stringMatching(/started an expedition at The Eel Hut \(2 characters went\)\.$/)]);
    },
  },
  {
    says: 'the clock moves by the travel time, from the moment the party left, in one line that says both; a player reads the same line without the place',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      const before = await seconds(ctx, m);
      const trip = await travel(ctx, m, m.hut, DAY + 2 * HOUR);
      expect([await seconds(ctx, m), trip.startedAt, await stands(ctx, m)], ctx.side).toEqual([before + DAY + 2 * HOUR, before, { 1: 'The Eel Hut' }]);
      const requests = new Set((await ctx.stored('events', { campaign_id: m.h.campaign.id, type: 'expedition.fastTravel' })).map((e) => e.request_id));
      expect(requests.size, `one request (${ctx.side})`).toBe(1);
      const line = async (who: Who) => (await sentences(ctx, who, m)).filter((s) => s.includes(' started an expedition'));
      expect(await line('gm'), ctx.side).toEqual([expect.stringMatching(/ at The Eel Hut \(2 characters went\), after 1 day 2 hours on the road\.$/)]);
      expect(leaksIn((await line('playerA')).join(), ['The Eel Hut']), ctx.side).toEqual([]);
    },
  },
  ...[1, 3].map((dawns): Scenario => ({
    says: `over ${dawns === 1 ? 'one dawn' : 'three dawns'} the one who stays pays each night of their room, and one who goes pays none on the road; Undo gives the nights and the time back`,
    mirrors: mirrors('public.fast_travel, private.town_dawn'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HEAD });
      await taken(ctx, 'playerA', await ask(ctx, m, 'The attic'));
      const trip = await travel(ctx, m, m.hut, dawn(dawns) + HOUR - NOON, [m.h.ash]);
      expect(await nightsOf(ctx, m, [m.h.wren, m.h.ash]), `Wren stays (${ctx.side})`).toEqual(Array.from({ length: dawns }, (_, n) => [dawn(n + 1), 'Wren', 'paid', ATTIC]));
      expect([await seconds(ctx, m), await seen(ctx, 'gm', m)], ctx.side).toEqual([dawn(dawns) + HOUR, { wren: 'The Heron Rest', ash: 'nowhere' }]);
      await undoTravel(ctx, m, trip.id);
      expect([await nightsOf(ctx, m), await seconds(ctx, m), await tripNow(ctx, m)], `Undo (${ctx.side})`).toEqual([[], NOON, null]);
      expect(await seen(ctx, 'gm', m), `Undo (${ctx.side})`).toEqual({ wren: 'The Heron Rest', ash: null });

      const n = await atNoon(ctx, { coins: HEAD });
      await taken(ctx, 'playerA', await ask(ctx, n, 'The attic'));
      await travel(ctx, n, n.hut, dawn(dawns) + HOUR - NOON);
      expect(await nightsOf(ctx, n, [n.h.wren, n.h.ash]), `Wren goes (${ctx.side})`).toEqual([]);
    },
  })),
  {
    says: 'to a settlement: the whole party stands on its page, the dawns of the road are not its dawns, and the first dawn there is; Undo after the arrival puts everybody back in the town they left',
    mirrors: mirrors('public.fast_travel, private.town_where'),
    async run(ctx) {
      const m = await atNoon(ctx, { coins: HEAD });
      const cross = await ctx.build.place(m.h.campaign, { name: 'Reed Cross', settlement: { size: 'Village' } });
      const was = await seen(ctx, 'gm', m);
      const trip = await travel(ctx, m, cross, dusk(2) - NOON);
      expect([await stands(ctx, m), await seconds(ctx, m)], ctx.side).toEqual([{ 1: 'Reed Cross' }, dusk(2)]);
      const visits = await ctx.stored('group_places', { expedition_id: trip.id, undone: false });
      expect(visits.map((v) => v.place_id), `at no other place on the way (${ctx.side})`).toEqual([cross.id]);
      await undoTravel(ctx, m, trip.id);
      expect([await seen(ctx, 'gm', m), await seconds(ctx, m), await tripNow(ctx, m)], `Undo (${ctx.side})`).toEqual([was, NOON, null]);
      expect([...(await whereabouts(ctx, 'gm', m)).values()].map((at) => at.townName), `Undo (${ctx.side})`).toEqual([TOWN, TOWN]);
    },
  },
  {
    says: 'a split party goes as it is: every group that goes stands at the place',
    mirrors: mirrors('public.fast_travel, private.travelling_groups'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Briar of the Stair' });
      const two = await apart(ctx, m.h);
      const { expedition } = (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!;
      await ctx.read('gm', async (db) => {
        const { error } = await db.rpc('end_expedition', { expedition: expedition!.id });
        if (error) throw new Error(error.message);
      });
      await travel(ctx, m, m.hut, HOUR);
      expect(await stands(ctx, m), ctx.side).toEqual({ 1: 'The Eel Hut', [two]: 'The Eel Hut' });
    },
  },
  {
    says: "a time below 0, another campaign's place, nobody to go, and a second expedition are refused with the reason, and neither the clock nor the party moves; a player travels nowhere",
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      const other = await inTown(ctx);
      const before = [await seconds(ctx, m), await stands(ctx, m)];
      expect(await answerTo(ctx, 'gm', m, m.hut.id, -1), ctx.side).toBe("The travel time can't be below 0.");
      expect(await answerTo(ctx, 'gm', m, other.hut.id, HOUR), `another campaign's place (${ctx.side})`).not.toBeNull();
      expect(await answerTo(ctx, 'gm', m, m.hut.id, HOUR, []), ctx.side).toBe('Pick who goes first.');
      expect(await answerTo(ctx, 'playerA', m, m.hut.id, HOUR), ctx.side).toBe("You don't have permission to do that.");
      await ctx.refused('playerA', fastTravel, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: m.hut.id, travelSeconds: HOUR });
      await expect(ctx.as('gm', fastTravel, { campaignId: m.h.campaign.id, mode: 'wilderness', travelSeconds: HOUR }), ctx.side).rejects.toThrow('Pick where the party goes.');
      expect([await seconds(ctx, m), await stands(ctx, m)], `nothing moved (${ctx.side})`).toEqual(before);

      await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: m.hut.id });
      expect(await answerTo(ctx, 'gm', m, m.market.id, HOUR), ctx.side).toBe('An expedition is already under way. End it first.');
      expect([await seconds(ctx, m), await stands(ctx, m)], `nothing moved then (${ctx.side})`).toEqual([before[0], { 1: 'The Eel Hut' }]);
    },
  },
];
