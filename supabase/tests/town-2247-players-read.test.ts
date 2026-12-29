// What a player reads of a town, on the real database alone (#2247; migration 20270102000270_town_2247_players_read.sql).
// What each player reads and never reads is in the shared scenarios (townRead.scenario.ts) and in the hidden-values canary
// (secrets 86 to 91). Here:
//   1. nobody signed in can run what is behind the read, and the part answers an outsider and a player as another nobody's;
//   2. the small read sent on each change holds the same town as the whole one, for each reader;
//   3. a page that was open before: the first small answer after the GM's shut eye, or after an Undo of a move, holds the
//      words no more, and the campaign's number has gone up, so that the page asks;
//   4. the page itself drops what it kept at that first answer, also when no second one comes;
//   5. who is where (public.town_whereabouts) is answered as before the read was taken apart;
//   6. one who stays in the town is never told where the party went, not even by the place's id.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { hideBookRow, showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { type PlayersScene, readSceneForPlayers } from '../../src/modules/expedition/sceneForPlayers.ts';
import { showTownPlace } from '../../src/modules/expedition/townPlaces.ts';
import { moveInTown } from '../../src/modules/expedition/townWhere.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { endTrip, go, leaveWithout } from '../../src/testing/scenarios/inTown.ts';
import { sceneBuilder, type PlaceHandle, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { HEALER, inMarket, inTheMarket, type Market, SMITHY, townNow } from '../../src/testing/scenarios/stiltMarket.ts';
import { readScene, smallReadsAsTheWhole } from './sceneSmallReads.ts';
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

const LAMPS = 'Lamps hang from every stilt.';
const JARS = 'Jars of leeches line the wall.';
/** The party in the market, its expedition ended there; the healer's house has one paragraph and one rule. */
async function atTheHouse(): Promise<{ m: Market; house: PlaceHandle }> {
  const house: Row = { gm: { text: { blocks: [{ id: 'jars', p: JARS }] } }, rules: [{ id: 'house-hush', name: 'House hush', text: 'Speak low.' }] };
  const m = await inTheMarket(ctx, { text: [{ id: 'lamps', p: LAMPS }], locations: inMarket().map((l) => (l.id === 'leech-house' ? { ...l, ...house } : l)) });
  const placed = await m.h.place('leech-house');
  await endTrip(ctx, m);
  return { m, house: placed };
}
const row = (m: Market, place: PlaceHandle, rowId: string) => ({ campaignId: m.h.campaign.id, placeId: place.id, group: 1, rowId });
const show = (m: Market, place: PlaceHandle, rowId: string) => ctx.as('gm', showBookRow, row(m, place, rowId));
/** The one small read that a page that is open asks for at each change. */
const small = async (who: Who, m: Market) => {
  const answer = await readScene(person(who), 'scene_now_for_players', m.h.campaign.id);
  return { tick: answer.tick, text: JSON.stringify(answer) };
};

describe("the players' read of a town", () => {
  // Purpose: what is behind the read has no rights to pass by the reader's own; and the read itself tells an outsider, and
  // a player who names another player, nothing.
  it('cannot be asked for by anyone whose read it is not', async () => {
    const { m, house } = await atTheHouse();
    await show(m, house, 'jars');
    await go(ctx, 'gm', m, [m.h.wren], HEALER);
    const campaign = m.h.campaign.id;
    for (const who of ['playerA', 'playerB', 'outsider'] as const) {
      const hidden = (person(who).db as unknown as { schema: (name: string) => Db }).schema('private');
      for (const [name, args] of [
        ['town_places_known', { campaign, reader: world.playerA.id }],
        ['town_reader', { campaign, as_player: world.playerA.id }],
        ['rules_of_place', { campaign, group_no: 1, the_place: house.id, by_group: false }],
        ['scene_part_town', { campaign, as_player: world.playerA.id }],
        ['scene_parts_town_known', { campaign, as_player: world.playerA.id }],
        ['town_whereabouts_to', { campaign, reader: world.playerA.id }],
        ['town_names_in', { towns: [m.market.id], reader: world.playerA.id }],
        ['town_cast', { campaign }],
        ['town_part_shops', { campaign, reader: world.playerA.id }],
      ] as const) {
        const { data, error } = await hidden.rpc(name as never, args as never);
        expect({ data, refused: error !== null }, `${name}, ${who}`).toEqual({ data: null, refused: true });
      }
    }
    const as = must(await world.playerB.db.rpc('scene_for_players', { campaign, as_player: world.playerA.id })) as { parts?: Row } | null;
    expect(JSON.stringify(as ?? {})).not.toContain(house.id);
    expect(JSON.stringify(must(await world.outsider.db.rpc('scene_now_for_players', { campaign })) ?? {})).not.toContain(m.market.id);
  });

  // Purpose: a page that takes the small read shows the same town as one that asks for everything, for each reader, with
  // real rows in it.
  it('is the same in the small read as in the whole one', async () => {
    const { m, house } = await atTheHouse();
    await show(m, m.market, 'lamps');
    await show(m, house, 'jars');
    await go(ctx, 'gm', m, [m.h.wren], HEALER);
    for (const who of ['playerA', 'playerB', 'gm'] as const) await smallReadsAsTheWhole(person(who), m.h.campaign.id);
    const town = (await readScene(world.playerA, 'scene_now_for_players', m.h.campaign.id)).parts.town;
    expect(town).toMatchObject({ here: [{ actor_id: m.h.wren.id, place_id: house.id, rules: [{ name: 'House hush' }] }] });
  });

  // Purpose: a page that held a place's words before the GM shut them, or undid the move there, is told to ask again, and
  // what it gets first holds them no more.
  it('takes the words off a page that was open before, at its first small answer', async () => {
    const { m, house } = await atTheHouse();
    await show(m, house, 'jars');
    const [move] = await go(ctx, 'gm', m, [m.h.wren], HEALER);
    const open = await small('playerA', m);
    expect(open.text).toContain(JARS);
    await ctx.as('gm', hideBookRow, row(m, house, 'jars'));
    const shut = await small('playerA', m);
    expect(shut.tick).toBeGreaterThan(open.tick);
    for (const word of [JARS, 'jars', house.id]) expect(shut.text).not.toContain(word);

    await show(m, house, 'jars');
    const again = await small('playerA', m);
    expect(again.text).toContain(JARS);
    const lines = await ctx.stored('events', { campaign_id: m.h.campaign.id, target_id: move!, type: 'town.moveTo' });
    await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: String(lines.find((l) => l.before === null)?.id) });
    const undone = await small('playerA', m);
    expect(undone.tick).toBeGreaterThan(again.tick);
    for (const word of [JARS, 'jars', house.id, HEALER.name, 'House hush']) expect(undone.text).not.toContain(word);
  });

  // Purpose: the page itself, with the answers of the real database: a row or a name that the GM shuts is off the page at the
  // first small answer, before the second read and also when that one never comes; and after another character's move
  // nobody stands at the place they left.
  it('leaves the page at the first small answer, also when the second read fails', async () => {
    const { m, house } = await atTheHouse();
    const campaign = m.h.campaign.id;
    await ctx.as('gm', showTownPlace, { campaignId: campaign, place: await townNow(ctx, m), entry: HEALER, shown: true });
    await show(m, house, 'jars');
    await go(ctx, 'gm', m, [m.h.wren], HEALER);
    await go(ctx, 'gm', m, [m.h.wren], null);
    const db = world.playerA.db as unknown as Db;
    const { over, now } = readSceneForPlayers.first;
    const whole = async () => (await readSceneForPlayers(db, campaign)) as { value: PlayersScene; tick: number; kept: unknown };
    /** The page's first small answer over what it keeps; nothing of the second read. */
    const first = async (before: { tick: number; kept: unknown }) => {
      const answer = (await now(db, campaign)) as { sent: unknown; placeAt: number };
      return over(before.kept, answer.sent, null, answer.placeAt > before.tick, campaign);
    };
    const words = (scene: PlayersScene) => JSON.stringify([scene.bookRows, scene.visited, scene.town.names && [...scene.town.names]]);

    const open = await whole();
    expect(words(open.value)).toContain(JARS);
    await ctx.as('gm', hideBookRow, row(m, house, 'jars'));
    const rowShut = await first(open);
    for (const word of [JARS, house.id]) expect(words(rowShut.value) + JSON.stringify(rowShut.kept)).not.toContain(word);

    await show(m, house, 'jars');
    const again = await whole();
    expect(words(again.value)).toContain(HEALER.name);
    await ctx.as('gm', showTownPlace, { campaignId: campaign, place: await townNow(ctx, m), entry: HEALER, shown: false });
    const nameShut = await first(again);
    for (const word of [JARS, HEALER.name, house.id]) expect(words(nameShut.value) + JSON.stringify(nameShut.kept)).not.toContain(word);

    const before = await whole();
    expect(before.value.town.where!.has(m.h.ash.id)).toBe(true);
    await go(ctx, 'gm', m, [m.h.ash], HEALER);
    const moved = await first(before);
    expect(moved.value.town.where, 'who is where waits').toBeNull();
    expect(moved.value.town.names, 'the names stay').not.toBeNull();
    expect((await whole()).value.town.where!.has(m.h.ash.id)).toBe(true);
  });

  // Purpose: public.town_whereabouts was taken apart for this read; each reader gets from it, to the letter, what the
  // function of #2245 gives on the same rows.
  it('answers who is where as before', async () => {
    const { m } = await atTheHouse();
    await ctx.as('gm', showTownPlace, { campaignId: m.h.campaign.id, place: await townNow(ctx, m), entry: SMITHY, shown: true });
    await go(ctx, 'gm', m, [m.h.wren], HEALER);
    await go(ctx, 'gm', m, [m.h.ash], SMITHY);
    const OLD = Object.values(import.meta.glob<string>('../migrations/20270102000180_town_2245_who_is_where.sql', { query: '?raw', import: 'default', eager: true }))[0]!;
    const from = OLD.indexOf('create function public.town_whereabouts(');
    const old = OLD.slice(from, OLD.indexOf('$$;', from) + 3).replaceAll('public.town_whereabouts', 'pg_temp.old_whereabouts').replaceAll('town_whereabouts.', 'old_whereabouts.');
    const people = ['gm', 'playerA', 'playerB', 'outsider'] as const;
    const asked = [...people.map((who) => [who, 'null']), ['gm', `'${world.playerA.id}'`], ['gm', `'${world.playerB.id}'`], ['playerB', `'${world.playerA.id}'`]] as [Who, string][];
    const rows = (fn: string, as: string) => `(select coalesce(jsonb_agg(to_jsonb(w) order by w.actor_id), '[]') from ${fn}('${m.h.campaign.id}', ${as}) w)`;
    let answers: [unknown[], unknown[]][] | null = null;
    // The answers go back in an error's words, so the old function is not kept.
    try {
      runSql(
        sqlTarget(),
        `do $outer$ declare got jsonb := '[]'; begin
           execute $old$${old}$old$;
           ${asked.map(([who, as]) => `perform set_config('request.jwt.claims', '{"sub":"${person(who).id}","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '${person(who).id}', true);
           got := got || jsonb_build_array(jsonb_build_array(${rows('pg_temp.old_whereabouts', as)}, ${rows('public.town_whereabouts', as)}));`).join('\n')}
           raise exception 'AFTER%AFTER', encode(convert_to(got::text, 'UTF8'), 'hex');
         end $outer$`,
      );
    } catch (error) {
      const hex = /AFTER([0-9a-f]+)AFTER/.exec(String(error))?.[1];
      if (!hex) throw error;
      answers = JSON.parse(new TextDecoder().decode(Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16)))) as [unknown[], unknown[]][];
    }
    expect(answers).toHaveLength(asked.length);
    for (const [at, [before, after]] of answers!.entries()) expect(after, asked[at]!.join(' as ')).toEqual(before);
    expect(answers!.map(([before]) => before.length), 'both characters for those who may ask, nobody for the rest').toEqual([2, 2, 2, 0, 2, 2, 0]);
  });

  // Purpose: one who stays in the town while the party is away gets the town's words, and never the id of the place where
  // the party went; the stand-in can't show this, since it hands each member the raw visits.
  it('tells one who stays nothing of where the party went', async () => {
    const { m, house } = await atTheHouse();
    await show(m, house, 'jars');
    await ctx.as('gm', moveInTown, { campaignId: m.h.campaign.id, who: [{ id: m.h.ash.id, campaignId: m.h.campaign.id, ownerUserId: m.h.ash.ownerId }], to: HEALER.key });
    await leaveWithout(ctx, m, m.h.ash, m.hut);
    const [now, whole, ways] = await Promise.all((['scene_now_for_players', 'scene_for_players', 'scene_ways_for_players'] as const).map(async (name) => JSON.stringify(await readScene(world.playerB, name, m.h.campaign.id))));
    expect(now).toContain(JARS);
    for (const text of [now, whole, ways]) expect(text).not.toContain(m.hut.id);
  });
});
