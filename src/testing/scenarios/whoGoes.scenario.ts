// Start expedition with who goes (#2254; docs/specs/town.md, "TWN14: Start expedition, and those who stay"; L3): what the
// player of one who stays reads comes first. Then who goes and who stays, the start's way, a split party, the caller who
// stays, and the one Undo. The world: inTown.ts. Every name is invented.
import { expect } from 'vitest';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { POINT_TO_POINT_ID } from '../../modules/expedition/modes.ts';
import { endExpeditionAt, loadScene, startExpedition } from '../../modules/expedition/play.ts';
import { callSceneVote } from '../../modules/expedition/sceneVotes.ts';
import { apart, everything, moveOn } from './heron.ts';
import { endTrip, everyTownRead, go, inTown, leaveWith, seen, whereabouts } from './inTown.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { eye, inTheMarket, type Market, SMITHY } from './stiltMarket.ts';

const mirrors = (rule = 'private.stay_in_towns, private.begin_expedition') => ({ rule: `${rule} in supabase/migrations/20270102001870_town_2254_start_with_who_goes.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2254-start-expedition.test.ts' });
const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });

const PARTY = ['The Reed Gate', 'Two posts lean together.', 'The Eel Hut', 'Nets dry on a line.'];
const allOf = async (ctx: ScenarioContext, who: Who, m: Market) => (await everything(ctx, who, m.h)).all + (await everyTownRead(ctx, who, m)) + (await logRead(ctx, who, m.h.campaign.id)).all;
const rows = (ctx: ScenarioContext, m: Market) => ctx.stored('character_settlements', { campaign_id: m.h.campaign.id });
const live = async (ctx: ScenarioContext, m: Market) => (await rows(ctx, m)).filter((r) => r.left_by === null && !r.undone);
const trips = async (ctx: ScenarioContext, m: Market) => (await ctx.stored('expeditions', { campaign_id: m.h.campaign.id })).filter((x) => !x.undone);
const tripNow = async (ctx: ScenarioContext, m: Market) => (await ctx.read('gm', (db) => loadScene(db, m.h.campaign.id)))!.expedition!;
const undoStart = async (ctx: ScenarioContext, m: Market, trip: string) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'expeditions', id: trip }, 'expedition.start') });
/** Where the groups of one expedition stand: the names of the places, by group. */
const stands = async (ctx: ScenarioContext, m: Market, trip: string) => {
  const places = await ctx.stored('places', { campaign_id: m.h.campaign.id });
  const visits = await ctx.stored('group_places', { expedition_id: trip, moved_on: false, undone: false });
  return Object.fromEntries(visits.map((v) => [String(v.group_number), String(places.find((p) => p.id === v.place_id)?.name)]));
};
/** The characters of each town as the GM reads them: one group a town. */
const townGroups = async (ctx: ScenarioContext, m: Market) => {
  const groups: Record<string, string[]> = {};
  for (const [id, at] of await whereabouts(ctx, 'gm', m)) (groups[String(at.townName)] ??= []).push(id);
  return Object.fromEntries(Object.entries(groups).map(([town, ids]) => [town, ids.sort()]));
};
/** The party reads what it finds at the gate, then moves on to the hut and reads there. */
async function showTheWay(ctx: ScenarioContext, m: Market, gate: PlaceHandle) {
  await ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: gate.id, group: 1, rowId: 'posts' });
  await moveOn(ctx, m.h, m.hut, 1);
  await ctx.as('gm', showBookRow, { campaignId: m.h.campaign.id, placeId: m.hut.id, group: 1, rowId: 'nets' });
}
/** What a start gets from the database as it stands: its words, or null when it started. */
const answerTo = (ctx: ScenarioContext, who: Who, m: Market, place: PlaceHandle, going: string[]) =>
  ctx.read(who, async (db) => {
    const { error } = await db.rpc('start_expedition_at', { campaign: m.h.campaign.id, mode_id: 'wilderness', place: place.id, who: going });
    return error?.message ?? null;
  });

export const scenarios: Scenario[] = [
  {
    says: 'one stays who never moved in the town, so has no record there before the start: that player reads nothing of the travelling party, by any read or log line, also after the party moves on; the player who goes reads it',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      expect(await rows(ctx, m), `no record before (${ctx.side})`).toEqual([]);
      const gate = await m.h.place('gate');
      await leaveWith(ctx, m, [m.h.wren], gate);
      expect((await live(ctx, m)).map((r) => [r.actor_id, r.place_id, r.spot ?? null]), ctx.side).toEqual([[m.h.ash.id, m.market.id, null]]);
      expect(leaksIn(await allOf(ctx, 'playerB', m), PARTY), `at the start (${ctx.side})`).toEqual([]);
      await showTheWay(ctx, m, gate);
      expect(leaksIn(await allOf(ctx, 'playerA', m), PARTY), `the one who goes (${ctx.side})`).toEqual(PARTY);
      expect(leaksIn(await allOf(ctx, 'playerB', m), PARTY), `the one who stays (${ctx.side})`).toEqual([]);
      expect(leaksIn((await everything(ctx, 'gm', m.h, 'playerB')).all, PARTY), `the GM as the one who stays (${ctx.side})`).toEqual([]);
      for (const who of ['gm', 'playerB'] as const) expect(await seen(ctx, who, m), `${who} (${ctx.side})`).toEqual({ wren: 'nowhere', ash: null });
    },
  },
  {
    says: 'the hireling of a player whose character stays is no way in: that player reads nothing of the party; the hireling of a player who goes takes nothing from them',
    mirrors: mirrors('private.stays_behind, private.in_my_group, private.group_read_as'),
    async run(ctx) {
      const m = await inTown(ctx);
      for (const [owner, name] of [['playerA', 'Tansy the porter'], ['playerB', 'Moth the porter']] as const) await ctx.build.character(m.h.campaign, { owner, name, kind: 'hireling' });
      const gate = await m.h.place('gate');
      await leaveWith(ctx, m, [m.h.wren], gate);
      await showTheWay(ctx, m, gate);
      expect(leaksIn(await allOf(ctx, 'playerA', m), PARTY), `the one who goes (${ctx.side})`).toEqual(PARTY);
      expect(leaksIn(await allOf(ctx, 'playerB', m), PARTY), `the one who stays (${ctx.side})`).toEqual([]);
      expect(leaksIn((await everything(ctx, 'gm', m.h, 'playerB')).all, PARTY), `the GM as the one who stays (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'everybody goes: with a list of all of them and with no list it is the same start, and nobody gets a record in the town',
    mirrors: mirrors(),
    async run(ctx) {
      for (const listed of [true, false]) {
        const m = await inTown(ctx);
        const started = await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: m.hut.id, ...(listed ? { who: [m.h.ash.id, m.h.wren.id] } : {}) });
        expect([...started.whoWent].sort(), `listed: ${listed} (${ctx.side})`).toEqual([m.h.wren.id, m.h.ash.id].sort());
        expect([await rows(ctx, m), (await whereabouts(ctx, 'gm', m)).size, await stands(ctx, m, started.id)], ctx.side).toEqual([[], 0, { 1: 'The Eel Hut' }]);
      }
    },
  },
  {
    says: 'a list with nobody, with one who is not in play, or that leaves behind one who is in no town is refused with the reason, and nothing has changed; a player starts nothing',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      const briar = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Briar of the Stair', status: 'archived' });
      const other = await inTown(ctx);
      const before = (await trips(ctx, m)).length;
      expect(await answerTo(ctx, 'gm', m, m.hut, []), ctx.side).toBe('Pick who goes first.');
      expect(await answerTo(ctx, 'gm', m, m.hut, [m.h.wren.id, briar.id]), `archived (${ctx.side})`).toBe('Only a character in play can go.');
      expect(await answerTo(ctx, 'gm', m, m.hut, [other.h.wren.id]), `another campaign's (${ctx.side})`).toBe('Only a character in play can go.');
      expect(await answerTo(ctx, 'playerA', m, m.hut, [m.h.wren.id]), ctx.side).toBe("You don't have permission to do that.");
      expect([(await trips(ctx, m)).length, await rows(ctx, m)], `nothing changed (${ctx.side})`).toEqual([before, []]);

      // The last expedition ended at the hut, which is in no town.
      const n = await inTheMarket(ctx);
      await moveOn(ctx, n.h, n.hut, 1);
      await endTrip(ctx, n);
      expect(await answerTo(ctx, 'gm', n, n.market, [n.h.wren.id]), `in no town (${ctx.side})`).toBe('Only a character in a town can stay behind.');
      expect([(await trips(ctx, n)).length, await rows(ctx, n)], `nothing changed there (${ctx.side})`).toEqual([1, []]);
      expect(await answerTo(ctx, 'gm', n, n.market, [n.h.wren.id, n.h.ash.id]), `all of them go from there (${ctx.side})`).toBeNull();
    },
  },
  {
    says: 'two stay in two towns: each keeps their own, each town is one group for the GM, and Undo of the start takes back the record it made and opens the one it closed',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      const briar = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Briar of the Stair' });
      await eye(ctx, m, SMITHY, true);
      // Wren walked about in the market, so an old record of theirs is open when they stay in the next town.
      await go(ctx, 'gm', m, [m.h.wren, m.h.ash], SMITHY);
      await leaveWith(ctx, m, [m.h.wren, briar], m.hut);
      await ctx.as('gm', endExpeditionAt, { campaignId: m.h.campaign.id, expedition: await tripNow(ctx, m), place: 'Reed Cross', transitSeconds: 600 });
      const towns = { 'Reed Cross': [m.h.wren.id, briar.id].sort(), 'Stilt Market': [m.h.ash.id] };
      expect(await townGroups(ctx, m), ctx.side).toEqual(towns);
      const before = (await live(ctx, m)).map((r) => r.id).sort();

      await leaveWith(ctx, m, [briar], m.hut);
      const trip = await tripNow(ctx, m);
      expect(trip.whoWent, ctx.side).toEqual([briar.id]);
      expect(await townGroups(ctx, m), `two groups in towns (${ctx.side})`).toEqual({ 'Reed Cross': [m.h.wren.id], 'Stilt Market': [m.h.ash.id] });
      expect(await seen(ctx, 'gm', m), ctx.side).toEqual({ wren: null, ash: SMITHY.name });
      expect((await live(ctx, m)).find((r) => r.actor_id === m.h.wren.id)?.arrived_seconds, `when they came to that town (${ctx.side})`).toBe(600);

      await undoStart(ctx, m, trip.id);
      expect([await townGroups(ctx, m), (await live(ctx, m)).map((r) => r.id).sort()], `after Undo (${ctx.side})`).toEqual([towns, before]);
      expect((await trips(ctx, m)).some((x) => x.id === trip.id), ctx.side).toBe(false);
      await leaveWith(ctx, m, [briar], m.hut);
      expect(await townGroups(ctx, m), `started again (${ctx.side})`).toEqual({ 'Reed Cross': [m.h.wren.id], 'Stilt Market': [m.h.ash.id] });
    },
  },
  {
    says: 'Undo of a start after which one who stayed walked on in the town is refused until that walk is undone',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      await eye(ctx, m, SMITHY, true);
      await leaveWith(ctx, m, [m.h.wren], m.hut);
      const trip = await tripNow(ctx, m);
      const [walk] = await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
      await expect(undoStart(ctx, m, trip.id), ctx.side).rejects.toThrow("That's changed since. Undo the later change first.");
      await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'character_settlements', id: walk! }, 'town.moveTo') });
      await undoStart(ctx, m, trip.id);
      expect([await seen(ctx, 'gm', m), await live(ctx, m)], ctx.side).toEqual([{ wren: null, ash: null }, []]);
    },
  },
  {
    says: 'a split party: each group with one who goes stands at the place, and a group whose characters all stay stands nowhere',
    mirrors: mirrors('private.begin_expedition'),
    async run(ctx) {
      const m = await inTheMarket(ctx);
      const briar = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Briar of the Stair' });
      const two = await apart(ctx, m.h);
      // Ash's group is in the market too: the real database takes a group that splits off along, the stand-in does not.
      await moveOn(ctx, m.h, m.market, two);
      await endTrip(ctx, m);
      await leaveWith(ctx, m, [m.h.ash, m.h.wren], m.hut);
      const first = await tripNow(ctx, m);
      expect(await stands(ctx, m, first.id), `both groups (${ctx.side})`).toEqual({ 1: 'The Eel Hut', [two]: 'The Eel Hut' });
      await undoStart(ctx, m, first.id);
      await leaveWith(ctx, m, [m.h.wren, briar], m.hut);
      expect(await stands(ctx, m, (await tripNow(ctx, m)).id), `one group (${ctx.side})`).toEqual({ 1: 'The Eel Hut' });
      expect(await townGroups(ctx, m), ctx.side).toEqual({ 'Stilt Market': [m.h.ash.id] });
    },
  },
  {
    says: 'after the end those who went are in the new town and the one who stayed did not move; the next start with no list takes them all along',
    mirrors: mirrors(),
    async run(ctx) {
      const m = await inTown(ctx);
      await leaveWith(ctx, m, [m.h.wren], m.hut);
      await ctx.as('gm', endExpeditionAt, { campaignId: m.h.campaign.id, expedition: await tripNow(ctx, m), place: 'Reed Cross', transitSeconds: 0 });
      expect(await townGroups(ctx, m), ctx.side).toEqual({ 'Reed Cross': [m.h.wren.id], 'Stilt Market': [m.h.ash.id] });
      const gate = await m.h.place('gate');
      await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: gate.id });
      expect((await whereabouts(ctx, 'gm', m)).size, ctx.side).toBe(0);
      await showTheWay(ctx, m, gate);
      expect(leaksIn(await allOf(ctx, 'playerB', m), PARTY), `with the party again (${ctx.side})`).toEqual(PARTY);
    },
  },
  {
    says: "a caller who stays calls no vote for the party that left, as the caller or by their own character; one who goes does",
    mirrors: mirrors('public.call_scene_vote'),
    async run(ctx) {
      const m = await inTown(ctx);
      const campaignId = m.h.campaign.id;
      await ctx.read('gm', async (db) => {
        const { error } = await db.from('campaigns').update({ settings: { caller: m.h.ash.id } }).eq('id', campaignId).select('id');
        if (error) throw new Error(error.message);
      });
      await leaveWith(ctx, m, [m.h.wren], m.hut);
      const call = (actor?: string) => ctx.read('playerB', async (db) => (await db.rpc('call_scene_vote', { campaign: campaignId, ...(actor ? { actor } : {}) })).error?.message ?? null);
      expect(await call(), ctx.side).toBe('Only the caller can call a vote.');
      expect(await call(m.h.ash.id), ctx.side).toBe("You don't have permission to do that.");
      expect(await ctx.stored('scene_votes', { campaign_id: campaignId }), ctx.side).toEqual([]);
      await ctx.as('playerA', callSceneVote, { campaignId, caller: refOf(m.h.wren) });
      expect(await ctx.stored('scene_votes', { campaign_id: campaignId }), ctx.side).toHaveLength(1);
    },
  },
  {
    says: "the start's way: point to point is the expedition's method with no way kept, the other three are kept as the place's way, and Undo takes back either",
    mirrors: mirrors('private.begin_expedition'),
    async run(ctx) {
      const m = await inTown(ctx);
      const ways = async () => (await ctx.stored('exploration_choices', { campaign_id: m.h.campaign.id })).filter((c) => !c.undone && c.way).map((c) => c.way);
      for (const [mode, way] of [[POINT_TO_POINT_ID, null], ['dungeon', 'dungeon'], ['wilderness', 'wilderness'], ['wilderness', 'waterborne']] as const) {
        const started = await ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode, placeId: m.hut.id, who: [m.h.wren.id], exploration: way });
        const [kept] = await ctx.stored('expeditions', { id: started.id });
        expect([kept!.mode, await ways()], `${way ?? mode} (${ctx.side})`).toEqual([mode, way ? [way] : []]);
        await undoStart(ctx, m, started.id);
        expect([await ways(), await live(ctx, m), (await trips(ctx, m)).length], `${way ?? mode}, after Undo (${ctx.side})`).toEqual([[], [], 1]);
      }
    },
  },
];
