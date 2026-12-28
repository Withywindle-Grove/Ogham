// The names of a town, on the real database alone (#2243; migration 20270102000090_town_2243_names.sql). What a player reads
// before and after each eye is in the shared scenarios (townNames.scenario.ts, townNamesRules.scenario.ts). Here:
//   1. a campaign from before keeps what the GM had shown, and nothing that was hidden opens (the migration's own
//      statements, replayed on a copy of the places);
//   2. a group that splits off in the town reads the same open eyes;
//   3. a player can't read as another, nor write an eye straight at the database;
//   4. an eye reaches the devices of the groups in the town, one at a place inside it too, and of no other group.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { sceneBuilder, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { apart, moveOn } from '../../src/testing/scenarios/heron.ts';
import { CHAPEL, eye, HEALER, inTheMarket, keyEye, LENDER, lists, type Market, NOTHING, NUMBERS, SERVICES, SMITHY, TRADER } from '../../src/testing/scenarios/stiltMarket.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';

const MIGRATION = Object.values(import.meta.glob<string>('../migrations/20270102000090_town_2243_names.sql', { query: '?raw', import: 'default', eager: true }))[0]!;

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

/** A row of a town's list as the old screens stored it. */
const stored = (name: string, kind: string, shown: boolean) => ({ name, kind, shown, open: true });
const OLD_LIST = {
  [CHAPEL.key]: stored(CHAPEL.name, 'other', true),
  [SMITHY.key]: stored(SMITHY.name, 'shop', false),
  [LENDER.key]: stored(LENDER.name, 'other', true),
};

describe('a campaign from before the eyes', () => {
  /** The migration's statements between its two marker lines, on a copy of one campaign's places: the rows after them. */
  const replay = (campaign: string): Row[] => {
    const from = MIGRATION.indexOf('-- The towns from before (#2243).');
    const to = MIGRATION.indexOf('-- The towns from before end.');
    const statements = MIGRATION.slice(from, to).replaceAll('update public.places p', 'update pg_temp.t2243_places p');
    expect(statements.match(/update pg_temp/g), 'its two statements').toHaveLength(2);
    // The copy goes back in an error's words, so nothing the statements did is kept.
    try {
      runSql(
        sqlTarget(),
        `do $$ declare after jsonb; begin
           create temp table t2243_places on commit drop as select * from public.places where campaign_id = '${campaign}';
           ${statements}
           select jsonb_agg(to_jsonb(p)) into after from pg_temp.t2243_places p;
           raise exception 'AFTER%AFTER', encode(convert_to(after::text, 'UTF8'), 'hex');
         end $$`,
      );
    } catch (error) {
      const hex = /AFTER([0-9a-f]+)AFTER/.exec(String(error))?.[1];
      if (!hex) throw error;
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16)))) as Row[];
    }
    throw new Error('The replay said nothing.');
  };

  // Purpose: what players had read stays read, with the common shops that nobody showed still shut.
  it('keeps what was shown in a town that a group saw open, and opens nothing else', async () => {
    const m = await inTheMarket(ctx, { services: SERVICES, row: { town: OLD_LIST } });
    must(await world.admin.from('group_places').update({ town_shown_at: new Date().toISOString() }).eq('place_id', m.market.id).select('id'));
    const [before] = await ctx.stored('places', { id: m.market.id });
    const after = replay(m.h.campaign.id).find((p) => p.id === m.market.id)!;
    expect([after.town, after.version, after.common_shut, after.key_shown]).toEqual([before!.town, before!.version, true, false]);
    // As the migration leaves the row, a player reads the two that were shown, and no more.
    must(await world.admin.from('places').update({ common_shut: true, version: Number(before!.version) }).eq('id', m.market.id).select('id'));
    expect(await lists(ctx, 'playerA', m)).toEqual({ ...NOTHING, places: [CHAPEL.name], services: [LENDER.name] });
  });

  // Purpose: a mark that no player ever read, in a town never opened to them, does not open now.
  it('shuts what was marked as shown in a town that no group saw open, and a page read before it is refused', async () => {
    const m = await inTheMarket(ctx, { row: { town: OLD_LIST } });
    const [before] = await ctx.stored('places', { id: m.market.id });
    const after = replay(m.h.campaign.id).find((p) => p.id === m.market.id)!;
    expect(Object.values(after.town as Record<string, Row>).map((e) => e.shown)).toEqual([false, false, false]);
    expect(Object.fromEntries(Object.entries(after.town as Record<string, Row>).map(([k, e]) => [k, e.name]))).toEqual({ [CHAPEL.key]: CHAPEL.name, [SMITHY.key]: SMITHY.name, [LENDER.key]: LENDER.name });
    expect([after.version, after.common_shut]).toEqual([Number(before!.version) + 1, true]);
  });

  // Purpose: only a town that a group was in, or that the GM touched, counts as from before; other rows are as they were.
  it('leaves a town that nobody touched or came to, and a place that is no town, as they were', async () => {
    const m = await inTheMarket(ctx);
    const fresh = await m.h.place('gate', { settlement: { size: 'Village' } });
    const rows = replay(m.h.campaign.id);
    expect(rows.map((p) => [p.id, p.common_shut]).sort()).toEqual([[m.market.id, true], [m.hut.id, false], [fresh.id, false]].sort());
    for (const id of [m.hut.id, fresh.id]) expect(rows.find((p) => p.id === id)).toEqual((await ctx.stored('places', { id }))[0]);
  });
});

describe('the key’s eye in the log', () => {
  // Purpose: the line of town.showKey is the GM's alone, and Undo from the log shuts the key again.
  it('writes a GM line that Undo takes back', async () => {
    const m = await inTheMarket(ctx);
    await keyEye(ctx, m, true);
    const lines = must(await world.admin.from('events').select('id, audience, level').eq('target_id', m.market.id).eq('type', 'town.showKey'));
    expect(lines).toMatchObject([{ audience: 'gm', level: 'verbose' }]);
    expect(must(await world.playerA.db.from('events').select('id').eq('type', 'town.showKey'))).toEqual([]);
    await ctx.as('gm', undoChange, { campaignId: m.h.campaign.id, eventId: String(lines[0]!.id), authorUserId: world.gm.id });
    expect((await ctx.stored('places', { id: m.market.id }))[0]!.key_shown).toBe(false);
    expect(await lists(ctx, 'playerA', m)).toEqual(NOTHING);
  });
});

/** How often each group's devices were told of a change. */
const ticks = async (m: Market) =>
  Object.fromEntries((await ctx.stored('group_place_signals', { campaign_id: m.h.campaign.id })).map((s) => [Number(s.group_number), Number(s.tick)])) as Record<number, number>;

describe('the groups in a town', () => {
  // Purpose: one state for the campaign: a character who leaves the party in the town still reads its open eyes.
  it('a group that splits off there reads the same, and what opens after it too', async () => {
    const m = await inTheMarket(ctx, { services: SERVICES });
    await eye(ctx, m, HEALER, true);
    const two = await apart(ctx, m.h);
    const open = { ...NOTHING, shops: [TRADER.name], services: [HEALER.name, LENDER.name].sort(), places: [HEALER.name] };
    expect(await lists(ctx, 'playerB', m, two)).toEqual(open);
    await eye(ctx, m, SMITHY, true);
    const both = { ...open, shops: [TRADER.name, SMITHY.name].sort(), places: [HEALER.name, SMITHY.name].sort() };
    expect(await lists(ctx, 'playerB', m, two)).toEqual(both);
    expect(await lists(ctx, 'playerA', m)).toEqual(both);
  });

  // Purpose: the read's own gate and the row's: no player asks as another, and no player opens an eye past the command.
  it('a player reads for themselves alone, and writes no eye straight at the database', async () => {
    const m = await inTheMarket(ctx);
    await eye(ctx, m, HEALER, true);
    const as = async (who: Who, player: Who) => must(await person(who).db.rpc('town_names_for_players', { campaign: m.h.campaign.id, as_player: person(player).id }));
    expect(await as('playerB', 'playerA')).toEqual([]);
    expect(await as('outsider', 'playerA')).toEqual([]);
    expect(await as('gm', 'playerA')).toHaveLength(1);
    expect((await world.playerA.db.from('places').update({ key_shown: true }).eq('id', m.market.id).select('id')).data ?? []).toEqual([]);
    expect((await ctx.stored('places', { id: m.market.id }))[0]!.key_shown).toBe(false);
  });

  // Purpose: a page open at a place inside the town asks again when an eye changes, and a group elsewhere is told nothing.
  it('an eye tells each group in the town once, one inside a place of it too, and no group elsewhere', async () => {
    const m = await inTheMarket(ctx);
    const smithy = await m.h.place('hut', { name: SMITHY.name, pack_entry_id: 'reed-smithy', pack_parent_id: 'market', pack_key: NUMBERS.smithy });
    const two = await apart(ctx, m.h);
    await moveOn(ctx, m.h, smithy, two);
    const start = await ticks(m);
    await keyEye(ctx, m, true);
    const key = await ticks(m);
    expect([key[1]! - (start[1] ?? 0), key[two]! - (start[two] ?? 0)]).toEqual([1, 1]);
    await eye(ctx, m, HEALER, true);
    const row = await ticks(m);
    expect([row[1]! - key[1]!, row[two]! - key[two]!]).toEqual([1, 1]);
    await moveOn(ctx, m.h, m.hut, two);
    const away = await ticks(m);
    await eye(ctx, m, SMITHY, true);
    expect((await ticks(m))[two]).toBe(away[two]);
  });
});
