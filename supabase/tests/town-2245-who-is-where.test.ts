// Where each character is in a town, on the real database alone (#2245; migration 20270102001740_town_2245_who_is_where.sql).
// What each person reads and who may move is in the shared scenarios (townWhere.scenario.ts, townStayers.scenario.ts). Here:
//   1. nobody writes a row straight at the database, and nobody reads another player's;
//   2. the same request sent twice moves once, and two moves at one moment leave one live row;
//   3. a move, and its Undo, count as the place's change and never as the rest; the lines of a shop's change as the clock's;
//   4. the one who stays reads none of the party's rows by id, and is with the party again when its start is undone;
//   5. a player can't ask who is where as another player.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { everything } from '../../src/testing/scenarios/heron.ts';
import { everyTownRead, go, inTown, leaveWithout, seen } from '../../src/testing/scenarios/inTown.ts';
import { leaksIn, scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { sceneBuilder, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { CHAPEL, eye, HEALER, type Market, SMITHY } from '../../src/testing/scenarios/stiltMarket.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';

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

const rowsOf = (m: Market) => ctx.stored('character_settlements', { campaign_id: m.h.campaign.id });
const live = async (m: Market) => (await rowsOf(m)).filter((r) => r.left_by === null && !r.undone);
/** The market with the smithy and the healer named to everyone. */
async function named(): Promise<Market> {
  const m = await inTown(ctx);
  for (const place of [SMITHY, HEALER]) await eye(ctx, m, place, true);
  return m;
}

describe('the table', () => {
  // Purpose: a row is written only through the function, and a player's device never holds another player's row.
  it('takes no write straight from a person, and gives a player the rows of their own characters alone', async () => {
    const m = await named();
    await go(ctx, 'gm', m, [m.h.wren, m.h.ash], SMITHY);
    const before = await rowsOf(m);
    const wrens = before.find((r) => r.actor_id === m.h.wren.id)!;
    for (const who of ['gm', 'playerA', 'playerB', 'outsider'] as const) {
      const { db } = person(who);
      const row = { campaign_id: m.h.campaign.id, actor_id: m.h.wren.id, place_id: m.market.id, spot: CHAPEL.key, arrived_seconds: 0 };
      expect((await db.from('character_settlements').insert(row).select('id')).error?.code, `${who} adds`).toBe('42501');
      await db.from('character_settlements').update({ spot: CHAPEL.key, named_by_move: true }).eq('id', String(wrens.id)).select('id');
      await db.from('character_settlements').update({ undone: true }).eq('id', String(wrens.id)).select('id');
      expect((await db.from('character_settlements').delete().eq('id', String(wrens.id)).select('id')).error?.code, `${who} removes`).toBe('42501');
    }
    expect(await rowsOf(m), 'the rows, as they were').toEqual(before);
    const actors = async (who: Who) => (must(await person(who).db.from('character_settlements').select('actor_id').eq('campaign_id', m.h.campaign.id)) as Row[]).map((r) => r.actor_id).sort();
    expect(await actors('gm')).toEqual([m.h.wren.id, m.h.ash.id].sort());
    expect(await actors('playerA')).toEqual([m.h.wren.id]);
    expect(await actors('playerB')).toEqual([m.h.ash.id]);
    expect(await actors('outsider')).toEqual([]);
  });

  // Purpose: "see as" is the GM's; a player who sends another player's id learns nothing of what that player can name.
  it('answers who is where as another player to nobody but the GM', async () => {
    const m = await named();
    const ask = async (who: Who, as: Who) => (must(await person(who).db.rpc('town_whereabouts', { campaign: m.h.campaign.id, as_player: person(as).id })) as Row[]).length;
    expect(await ask('gm', 'playerB')).toBe(2);
    expect(await ask('playerA', 'playerB')).toBe(0);
    expect(await ask('gm', 'outsider')).toBe(0);
    expect(await ask('outsider', 'playerB')).toBe(0);
  });
});

describe('a move', () => {
  // Purpose: a request sent again after a lost answer moves nobody twice, and never back to a place they have left.
  it('happens once when the same request comes twice, and answers the same row', async () => {
    const m = await named();
    const send = (requestId: string, spot: string) =>
      taggedDb(world.playerA.db as unknown as Db, { type: 'town.moveTo', level: 'simple', requestId }).rpc('move_in_town', { campaign: m.h.campaign.id, who: [m.h.wren.id], spot });
    const requestId = crypto.randomUUID();
    const first = must(await send(requestId, SMITHY.key)) as Row[];
    expect(must(await send(requestId, SMITHY.key))).toEqual(first);
    expect(await rowsOf(m)).toHaveLength(1);
    // Come again late, after another move: it takes nobody back.
    must(await send(crypto.randomUUID(), HEALER.key));
    expect(must(await send(requestId, SMITHY.key))).toEqual([]);
    expect((await live(m)).map((r) => r.spot)).toEqual([HEALER.key]);
  });

  // Purpose: a request sent again answers only the rows of the characters it asks for this time, and moves nobody (#2487).
  it('answers no other character\'s row when the same request names another one', async () => {
    const m = await named();
    const requestId = crypto.randomUUID();
    const send = (who: string) => taggedDb(world.gm.db as unknown as Db, { type: 'town.moveTo', level: 'simple', requestId }).rpc('move_in_town', { campaign: m.h.campaign.id, who: [who], spot: SMITHY.key });
    expect(must(await send(m.h.wren.id)) as Row[]).toHaveLength(1);
    expect(must(await send(m.h.ash.id))).toEqual([]);
    expect((await rowsOf(m)).map((r) => r.actor_id)).toEqual([m.h.wren.id]);
  });

  // Purpose: two people who move the same character at one moment never leave that character at two places.
  it('leaves one live row when two come at one moment', async () => {
    const m = await named();
    await Promise.all([go(ctx, 'playerA', m, [m.h.wren], SMITHY), go(ctx, 'gm', m, [m.h.wren, m.h.ash], HEALER), go(ctx, 'playerB', m, [m.h.ash], SMITHY)]);
    expect((await live(m)).map((r) => r.actor_id).sort()).toEqual([m.h.wren.id, m.h.ash.id].sort());
  });

  // Purpose: a move raises place_at and not rest_at, so it stays as fast as a move of the party (#2336).
  it('counts as the place and never as the rest, its Undo too, so no device reads the whole Scene for it', async () => {
    const m = await named();
    const told = async () => (must(await world.playerB.db.from('campaign_ticks').select('tick, place_at, rest_at').eq('campaign_id', m.h.campaign.id).is('user_id', null)) as { tick: number; place_at: number; rest_at: number }[])[0]!;
    const before = await told();
    const [id] = await go(ctx, 'playerA', m, [m.h.wren], SMITHY);
    const moved = await told();
    expect(moved.tick).toBeGreaterThan(before.tick);
    expect(moved).toEqual({ tick: moved.tick, place_at: moved.tick, rest_at: before.rest_at });
    const line = (await ctx.stored('events', { target_id: id!, type: 'town.moveTo' }))[0]!;
    await ctx.as('playerA', undoChange, { campaignId: m.h.campaign.id, eventId: String(line.id), authorUserId: world.playerA.id });
    expect(await live(m)).toEqual([]);
    const undone = await told();
    expect(undone.tick).toBeGreaterThan(moved.tick);
    expect(undone).toEqual({ tick: undone.tick, place_at: undone.tick, rest_at: before.rest_at });
  });

  // Purpose: each shop change of the GM asks a player's device for the small read only, and tells it no more than "the clock".
  it("the lines of a shop's change count as the clock's, also the line of its Undo (#2257)", async () => {
    const m = await named();
    const c = m.h.campaign.id;
    const told = async () => (must(await world.gm.db.from('campaign_ticks').select('tick, place_at, rest_at').eq('campaign_id', c).is('user_id', null)) as { tick: number; place_at: number; rest_at: number }[])[0]!;
    const before = await told();
    const line = (reverts: string) => `insert into public.events (campaign_id, type, level, target_table, reverts_event_id, audience) values ('${c}', 'shop.setPrice', 'simple', 'town_shop_marks', ${reverts}, 'gm');`;
    runSql(sqlTarget(), `do $$ begin ${line('null')} ${line(`(select e.id from public.events e where e.campaign_id = '${c}' order by e.seq desc limit 1)`)} end $$`);
    const after = await told();
    expect(after).toEqual({ tick: before.tick + 1, place_at: before.place_at, rest_at: before.rest_at });
  });
});

describe('one who stays', () => {
  // Purpose: the place the party went to does not reach the one who stayed, not even as an id; one who travels loses nothing.
  it("reads none of the party's rows by id, and is with the party again when its start is undone", async () => {
    const m = await named();
    await go(ctx, 'playerB', m, [m.h.ash], SMITHY);
    const gate = await m.h.place('gate');
    await leaveWithout(ctx, m, m.h.ash, gate);
    const visit = (await ctx.stored('group_places', { place_id: gate.id }))[0]!;
    const ids = [gate.id, String(visit.id)];
    const all = async (who: Who) => (await everything(ctx, who, m.h)).all + (await everyTownRead(ctx, who, m));
    expect(leaksIn(await all('playerB'), ids)).toEqual([]);
    const inGroup = async (who: Who) =>
      JSON.parse(runSql(sqlTarget(), `select coalesce(private.group_readers('${m.h.campaign.id}', 1) @> array['${person(who).id}'::uuid], false) as yes`))[0].yes as boolean;
    expect([await inGroup('playerA'), await inGroup('playerB')]).toEqual([true, false]);

    const start = (await ctx.stored('events', { campaign_id: m.h.campaign.id, target_table: 'expeditions', type: 'expedition.start' })).find((e) => e.before === null)!;
    await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: String(start.id) });
    expect([await inGroup('playerA'), await inGroup('playerB')]).toEqual([true, true]);
    expect(await seen(ctx, 'gm', m)).toEqual({ wren: null, ash: SMITHY.name });
  });
});
