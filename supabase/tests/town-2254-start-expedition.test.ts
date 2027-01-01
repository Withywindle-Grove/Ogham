// Start expedition with who goes, on the real database alone (#2254; migration
// 20270102001870_town_2254_start_with_who_goes.sql). What each person reads, who goes and who stays, and the Undo are in the
// shared scenarios (whoGoes.scenario.ts). Here:
//   1. one who stays reads none of the party's rows by id, is told nothing live, and is no reader of the party by a hireling;
//   2. the same request sent twice starts once, two starts at one moment start one, and a request of another campaign
//      answers nothing;
//   3. a move and a start of one moment leave each character at one place;
//   4. an app of before, which sends no list, starts with everybody;
//   5. one who changes group: with the party or not, they take along what is theirs alone.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { apart, everything } from '../../src/testing/scenarios/heron.ts';
import { everyTownRead, inTown, leaveWith } from '../../src/testing/scenarios/inTown.ts';
import { leaksIn, scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { sceneBuilder, type PlaceHandle, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { eye, type Market, SMITHY } from '../../src/testing/scenarios/stiltMarket.ts';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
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

const campaignOf = (m: Market) => m.h.campaign.id;
const live = async (m: Market) => (await ctx.stored('character_settlements', { campaign_id: campaignOf(m) })).filter((r) => r.left_by === null && !r.undone);
const trips = async (m: Market) => (await ctx.stored('expeditions', { campaign_id: campaignOf(m) })).filter((x) => x.ended_at === null && !x.undone);
const standsAt = async (m: Market, group: number) => (await ctx.stored('group_places', { campaign_id: campaignOf(m), group_number: group, undone: false, moved_on: false })).map((v) => v.place_id);
const start = (who: Person, requestId: string, m: Market, place: PlaceHandle, going?: string[]) =>
  tagged(who, 'expedition.start', requestId).rpc('start_expedition_at', { campaign: campaignOf(m), mode_id: 'wilderness', place: place.id, ...(going ? { who: going } : {}) });
const readersOf = (m: Market, group: number): string[] => JSON.parse(runSql(sqlTarget(), `select to_json(private.group_readers('${campaignOf(m)}', ${group})) as readers`))[0].readers as string[];

describe('one who stays', () => {
  // Purpose: neither a row's id nor a list of readers lets the player of one who stays into the party, with a hireling too.
  it("reads none of the party's rows by id, and their hireling makes them no reader of the party", async () => {
    const m = await inTown(ctx);
    await ctx.build.character(m.h.campaign, { owner: 'playerB', name: 'Moth the porter', kind: 'hireling' });
    expect(readersOf(m, 1).sort(), 'before the start').toEqual([world.playerA.id, world.playerB.id].sort());
    const gate = await m.h.place('gate');
    await leaveWith(ctx, m, [m.h.wren], gate);
    const shown = await ctx.as('gm', showBookRow, { campaignId: campaignOf(m), placeId: gate.id, group: 1, rowId: 'posts' });
    const visit = (await ctx.stored('group_places', { place_id: gate.id }))[0]!;
    const ids = [gate.id, String(visit.id), String(shown)];
    const all = async (who: Who) => (await everything(ctx, who, m.h)).all + (await everyTownRead(ctx, who, m));
    expect(leaksIn(await all('playerA'), ids), 'the one who goes, so the ids are there to be found').not.toEqual([]);
    expect(leaksIn(await all('playerB'), ids)).toEqual([]);
    expect(readersOf(m, 1)).toEqual([world.playerA.id]);
  });

  // Purpose: what reaches a device without a read of its own holds numbers alone, never a place or a word of the party.
  it('gets live numbers only while the party goes on, and none for that player by name', async () => {
    const m = await inTown(ctx);
    const gate = await m.h.place('gate');
    await leaveWith(ctx, m, [m.h.wren], gate);
    await ctx.as('gm', showBookRow, { campaignId: campaignOf(m), placeId: gate.id, group: 1, rowId: 'posts' });
    const ticks = must(await world.playerB.db.from('campaign_ticks').select('*').eq('campaign_id', campaignOf(m))) as Row[];
    expect(ticks.length).toBeGreaterThan(0);
    expect(leaksIn(JSON.stringify(ticks), ['The Reed Gate', 'Two posts lean together.', gate.id])).toEqual([]);
    // Every line of the log that this player's device may be sent.
    const lines = must(await world.playerB.db.from('events').select('*').eq('campaign_id', campaignOf(m))) as Row[];
    expect(leaksIn(JSON.stringify(lines), ['The Reed Gate', 'Two posts lean together.', gate.id])).toEqual([]);
  });
});

describe('a start', () => {
  // Purpose: a start sent again after a lost answer, also at the same moment, makes no second expedition and no second record.
  it('happens once when the same request comes twice at one moment, and answers the same expedition', async () => {
    const m = await inTown(ctx);
    const gate = await m.h.place('gate');
    const requestId = crypto.randomUUID();
    const send = () => start(world.gm, requestId, m, gate, [m.h.wren.id]);
    const [one, two] = (await sendTwiceAtOnce(`public.actors where id = '${m.h.wren.id}'`, send)) as [Row, Row];
    expect(one.id).toBe(two.id);
    expect((must(await send()) as unknown as Row).id, 'and once more, later').toBe(one.id);
    expect([(await trips(m)).length, (await live(m)).map((r) => r.actor_id)]).toEqual([1, [m.h.ash.id]]);
  });

  // Purpose: two GM devices that start at one moment never leave two expeditions, nor the records of the one refused.
  it('happens once when two different requests come at one moment: the other is told why', async () => {
    const m = await inTown(ctx);
    const gate = await m.h.place('gate');
    const answers = await Promise.all([start(world.gm, crypto.randomUUID(), m, gate, [m.h.wren.id]), start(world.gm, crypto.randomUUID(), m, gate, [m.h.ash.id])]);
    expect(answers.filter((a) => a.error === null)).toHaveLength(1);
    expect(answers.find((a) => a.error)!.error!.message).toBe('An expedition is already under way. End it first.');
    const [trip] = await trips(m);
    expect((await trips(m)).length).toBe(1);
    const went = trip!.who_went as string[];
    expect((await live(m)).map((r) => r.actor_id)).toEqual([m.h.wren.id, m.h.ash.id].filter((id) => !went.includes(id)));
  });

  // Purpose: the id of a request that started an expedition in one campaign opens nothing in another (#2487).
  it('answers nothing to the same request for another campaign, and nothing to a player', async () => {
    const [m, other] = [await inTown(ctx), await inTown(ctx)];
    const gate = await m.h.place('gate');
    const requestId = crypto.randomUUID();
    must(await start(world.gm, requestId, m, gate, [m.h.wren.id]));
    const elsewhere = await start(world.gm, requestId, other, await other.h.place('gate'), [other.h.wren.id]);
    expect([elsewhere.data, elsewhere.error?.code]).toEqual([null, '42501']);
    const player = await start(world.playerA, requestId, m, gate, [m.h.wren.id]);
    expect([player.data, player.error?.code]).toEqual([null, '42501']);
    expect((await trips(other)).length).toBe(0);
  });

  // Purpose: a character who moves in the town at the moment the party leaves without them has one record, not two.
  it('and a move of the one who stays, at one moment, leave that character at one place', async () => {
    const m = await inTown(ctx);
    await eye(ctx, m, SMITHY, true);
    const gate = await m.h.place('gate');
    const move = tagged(world.playerB, 'town.moveTo', crypto.randomUUID()).rpc('move_in_town', { campaign: campaignOf(m), who: [m.h.ash.id], spot: SMITHY.key });
    const [left] = await Promise.all([start(world.gm, crypto.randomUUID(), m, gate, [m.h.wren.id]), move]);
    expect(left.error).toBeNull();
    expect((await live(m)).map((r) => [r.actor_id, r.place_id])).toEqual([[m.h.ash.id, m.market.id]]);
  });

  // Purpose: a device with the app of before sends no list; it starts as it did, with everybody.
  it('takes everybody along when the app sends no list, by either function', async () => {
    for (const byName of [true, false]) {
      const m = await inTown(ctx);
      const db = tagged(world.gm, 'expedition.start', crypto.randomUUID());
      const made = must(
        await (byName
          ? db.rpc('start_expedition', { campaign: campaignOf(m), mode_id: 'wilderness', place_name: 'The far bank' })
          : db.rpc('start_expedition_at', { campaign: campaignOf(m), mode_id: 'wilderness', place: (await m.h.place('gate')).id })),
      ) as unknown as Row;
      expect([...(made.who_went as string[])].sort(), `by name: ${byName}`).toEqual([m.h.wren.id, m.h.ash.id].sort());
      expect(await live(m)).toEqual([]);
    }
  });
});

describe('a change of group while one stays', () => {
  // Purpose: the party's place goes along with one of the party, and one who stays never carries it to a new group.
  it("takes the party's place along for one who travels, and not for the one who stays", async () => {
    const m = await inTown(ctx);
    // A third who travels, so that the last change leaves two groups: one group alone takes the number 1 again.
    const moss = await ctx.build.character(m.h.campaign, { owner: 'playerA', name: 'Moss' });
    const gate = await m.h.place('gate');
    await leaveWith(ctx, m, [m.h.wren, moss], gate);
    const two = await apart(ctx, m.h);
    expect(await standsAt(m, two), 'the one who stayed set off alone').toEqual([]);
    // Then the one who travels joins that number, where only the one who stays is: the party's place comes with them.
    must(await world.gm.db.rpc('choose_party_group', { actor: m.h.wren.id, to_group: two }));
    expect(await standsAt(m, two)).toEqual([gate.id]);
    expect(readersOf(m, two)).toEqual([world.playerA.id]);
  });
});
