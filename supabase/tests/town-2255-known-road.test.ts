// Fast travel and a player's suggestion of a place, on the real database alone (#2255; migration
// 20270102001150_town_2255_known_road.sql). What each person reads, the dawns on the road, the arrival and the Undo are in
// the shared scenarios (knownRoad.scenario.ts, townSuggest.scenario.ts). Here:
//   1. the same request sent twice moves the clock once; two starts at one moment leave one expedition and one move of the
//      clock; a request of another campaign answers nothing;
//   2. the same suggestion sent twice is one; a request of another campaign answers nothing;
//   3. a hidden place and one that does not exist get one answer after the same work, and the row holds one kind of goal.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { apart } from '../../src/testing/scenarios/heron.ts';
import { inTown } from '../../src/testing/scenarios/inTown.ts';
import { scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { sceneBuilder, type PlaceHandle, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import type { Market } from '../../src/testing/scenarios/stiltMarket.ts';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let ctx: ScenarioContext;
const person = (who: Who) => ({ gm: world.gm, playerA: world.playerA, playerB: world.playerB, outsider: world.outsider, newcomer: world.newcomer })[who];
const writer = (): SceneWriter => ({
  insert: async (table, rows) => must(await world.admin.from(table).insert(rows).select()) as Row[],
  storeFile: async (path, bytes) => void must(await world.admin.storage.from(BUCKET).upload(path, bytes)),
});

beforeAll(async () => {
  world = await buildWorld();
  const userId = (who: Who) => person(who).id;
  ctx = scenarioContext({
    side: 'database',
    userId,
    signIn: (who) => person(who).db as unknown as Db,
    stored: async (table, match) => must(await world.admin.from(table).select('*').match(match)) as Row[],
    build: sceneBuilder(writer(), userId),
  });
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const DAY = 86_400;
const campaignOf = (m: Market) => m.h.campaign.id;
const trips = async (m: Market) => (await ctx.stored('expeditions', { campaign_id: campaignOf(m) })).filter((x) => x.ended_at === null && !x.undone);
const seconds = async (m: Market) => Number((await ctx.stored('campaign_clocks', { campaign_id: campaignOf(m) }))[0]!.seconds);
const visits = async (m: Market, place: PlaceHandle) => (await ctx.stored('group_places', { campaign_id: campaignOf(m), place_id: place.id })).filter((v) => !v.undone);
const road = (who: Person, requestId: string, m: Market, place: PlaceHandle, going?: string[]) =>
  tagged(who, 'expedition.fastTravel', requestId).rpc('fast_travel', { campaign: campaignOf(m), mode_id: 'wilderness', place: place.id, travel_seconds: DAY, ...(going ? { who: going } : {}) });
const suggest = (who: Person, requestId: string, actor: string, place: string) =>
  tagged(who, 'sceneSuggestion.send', requestId).rpc('send_scene_suggestion', { actor, what: { kind: 'travel', place } });

describe('fast travel', () => {
  // Purpose: a start sent again after a lost answer, also at the same moment, moves the clock once and makes one expedition.
  it('happens once when the same request comes twice at one moment, and once more later', async () => {
    const m = await inTown(ctx);
    const before = await seconds(m);
    const requestId = crypto.randomUUID();
    const send = () => road(world.gm, requestId, m, m.hut, [m.h.wren.id]);
    const [one, two] = (await sendTwiceAtOnce(`public.actors where id = '${m.h.wren.id}'`, send)) as [Row, Row];
    expect(one.id).toBe(two.id);
    expect((must(await send()) as unknown as Row).id, 'and once more, later').toBe(one.id);
    expect([(await trips(m)).length, await seconds(m), (await visits(m, m.hut)).length]).toEqual([1, before + DAY, 1]);
  });

  // Purpose: two GM devices that start at one moment never move the clock twice; the refused one leaves nothing.
  it('happens once when two starts come at one moment, of either kind: the other is told why', async () => {
    const m = await inTown(ctx);
    const before = await seconds(m);
    const answers = await Promise.all([road(world.gm, crypto.randomUUID(), m, m.hut), road(world.gm, crypto.randomUUID(), m, await m.h.place('gate'))]);
    expect(answers.filter((a) => a.error === null)).toHaveLength(1);
    expect(answers.find((a) => a.error)!.error!.message).toBe('An expedition is already under way. End it first.');
    expect([(await trips(m)).length, await seconds(m)]).toEqual([1, before + DAY]);

    const n = await inTown(ctx);
    const was = await seconds(n);
    const start = tagged(world.gm, 'expedition.start', crypto.randomUUID()).rpc('start_expedition_at', { campaign: campaignOf(n), mode_id: 'wilderness', place: n.hut.id });
    const [fast, plain] = await Promise.all([road(world.gm, crypto.randomUUID(), n, n.hut), start]);
    expect([fast.error, plain.error].filter((e) => e === null)).toHaveLength(1);
    expect([(await trips(n)).length, await seconds(n)]).toEqual([1, fast.error ? was : was + DAY]);
  });

  // Purpose: the id of a request that travelled in one campaign opens nothing in another, and nothing for a player (#2487).
  it('answers nothing to the same request for another campaign, and nothing to a player', async () => {
    const [m, other] = [await inTown(ctx), await inTown(ctx)];
    const before = await seconds(other);
    const requestId = crypto.randomUUID();
    must(await road(world.gm, requestId, m, m.hut));
    const elsewhere = await road(world.gm, requestId, other, other.hut);
    expect([elsewhere.data, elsewhere.error?.code]).toEqual([null, '42501']);
    const player = await road(world.playerA, requestId, m, m.hut);
    expect([player.data, player.error?.code]).toEqual([null, '42501']);
    expect([(await trips(other)).length, await seconds(other)]).toEqual([0, before]);
  });
});

describe('a suggestion of a place', () => {
  // Purpose: a suggestion sent again after a lost answer is one suggestion, and its request opens nothing elsewhere.
  it('is one when the same request comes twice at one moment, and answers nothing for a character of another campaign', async () => {
    const [m, other] = [await inTown(ctx), await inTown(ctx)];
    const requestId = crypto.randomUUID();
    const send = () => suggest(world.playerA, requestId, m.h.wren.id, m.market.id);
    const [one, two] = (await sendTwiceAtOnce(`public.campaigns where id = '${campaignOf(m)}'`, send)) as [Row, Row];
    expect(one.id).toBe(two.id);
    expect(await ctx.stored('scene_suggestions', { campaign_id: campaignOf(m) })).toMatchObject([{ id: one.id, place_id: m.market.id, to_gm: true, ended_at: null }]);
    const elsewhere = await suggest(world.playerA, requestId, other.h.wren.id, other.market.id);
    expect([elsewhere.data, elsewhere.error?.code]).toEqual([null, '42501']);
    expect(await ctx.stored('scene_suggestions', { campaign_id: campaignOf(other) })).toEqual([]);
  });

  // Purpose: the answer's whole text, status included, never tells a hidden place from one that is not there (L15).
  it('gets one answer for a place that is hidden, not there, or no id at all', async () => {
    const m = await inTown(ctx);
    const gate = await m.h.place('gate');
    const answers = [];
    for (const place of [gate.id, crypto.randomUUID(), 'The Reed Gate', 'The Reed Gaet']) {
      const { data, error, status, statusText } = await suggest(world.playerA, crypto.randomUUID(), m.h.wren.id, place);
      answers.push(JSON.stringify({ data, error, status, statusText }));
    }
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toContain("You don't know that place.");
  });

  // Purpose: a kept row is a way on or a place, never both and never neither, and a rest or a wait holds no place.
  it('is kept with one goal: the table refuses any other', async () => {
    const m = await inTown(ctx);
    const row = { campaign_id: campaignOf(m), player_user_id: world.playerA.id, actor_id: m.h.wren.id, to_gm: true };
    const tries = [{ kind: 'travel' }, { kind: 'wait', wait_for: 'dusk', place_id: m.market.id }, { kind: 'rest', rest_length: 'due', place_id: m.market.id }];
    for (const more of tries) expect((await world.admin.from('scene_suggestions').insert({ ...row, ...more })).error?.code, JSON.stringify(more)).toBe('23514');
  });

  // Purpose: an outsider gets no list, and a player no other player's.
  it('has a list that answers nobody outside the group', async () => {
    const m = await inTown(ctx);
    await apart(ctx, m.h);
    const list = async (who: Person, more: object = {}) => must(await who.db.rpc('places_to_suggest', { campaign: campaignOf(m), ...more })) as Row[];
    expect((await list(world.playerA)).map((p) => p.place_id)).toEqual([m.market.id]);
    expect(await list(world.outsider)).toEqual([]);
    // Only the GM looks as another person.
    expect(await list(world.playerA, { as_player: world.playerB.id })).toEqual([]);
  });
});
