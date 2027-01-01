// The eyes on a town's own words, on the real database alone (#2244; migration 20270102001730_town_2244_eyes.sql). What a
// player reads before and after each eye is in the shared scenarios (townEyes.scenario.ts). Here:
//   1. a campaign from before keeps what the GM had shown, and nothing that was hidden opens (the migration's own
//      statements, replayed on a copy of the rows);
//   2. a group's own row of before is still read from the town, and an old Undo can't shut a row that everyone reads;
//   3. an eye tells the devices of the groups that can read the row and no other, with a number and nothing else (L1);
//   4. two taps at once make one row; a player can't write one, nor run what is behind the eye.
// TEST project or a local stack only. Every name is invented.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { hideBookRow, showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { apart, moveOn } from '../../src/testing/scenarios/heron.ts';
import { sceneBuilder, type PlaceHandle, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { newestLine, scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { eye, HEALER, inMarket, inTheMarket, type Market, NUMBERS, SMITHY } from '../../src/testing/scenarios/stiltMarket.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';

const MIGRATION = Object.values(import.meta.glob<string>('../migrations/20270102001730_town_2244_eyes.sql', { query: '?raw', import: 'default', eager: true }))[0]!;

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
const TEXT: Row[] = [{ id: 'lamps', p: LAMPS }, { id: 'smugglers', p: 'Smugglers sleep under the boards.' }];
const town = () =>
  inTheMarket(ctx, { text: TEXT, locations: inMarket().map((l) => (l.id === 'leech-house' ? { ...l, gm: { text: { blocks: [{ id: 'jars', p: JARS }] } } } : l)) });
const healerOf = (m: Market) => m.h.place('hut', { name: HEALER.name, pack_entry_id: 'leech-house', pack_parent_id: 'market', pack_key: NUMBERS.healer });
const row = (m: Market, place: PlaceHandle, rowId: string, group = 1) => ({ campaignId: m.h.campaign.id, placeId: place.id, group, rowId });
/** A row as the app stored it before: one group's. */
const ofGroup = async (m: Market, place: PlaceHandle, group: number, rowId: string, p: string, more: Row = {}) =>
  String((must(await world.admin.from('place_row_shows').insert({ campaign_id: m.h.campaign.id, place_id: place.id, group_number: group, row_id: rowId, words: { blocks: [{ p }] }, book_order: 1, ...more }).select('id')) as Row[])[0]!.id);
const told = async (who: Who, m: Market) =>
  (must(await person(who).db.rpc('scene_place_rows', { campaign: m.h.campaign.id })) as { place_id: string; words: { blocks: Row[] } }[]).map((r) => String(r.words.blocks[0]!.p ?? r.words.blocks[0]!.text));

describe('a campaign from before the eyes', () => {
  /** The migration's statements between its two marker lines, on a copy of one campaign's rows: the rows they add. */
  const replay = (campaign: string): Row[] => {
    const statements = MIGRATION.slice(MIGRATION.indexOf('-- The rows from before (#2244).'), MIGRATION.indexOf('-- The rows from before end.')).replaceAll('public.place_row_shows', 'pg_temp.t2244_rows');
    expect(statements.match(/insert into pg_temp/g), 'its two statements').toHaveLength(2);
    // The copy goes back in an error's words, so nothing the statements did is kept.
    try {
      runSql(
        sqlTarget(),
        `do $$ declare added jsonb; begin
           create temp table t2244_rows (like public.place_row_shows including all) on commit drop;
           insert into pg_temp.t2244_rows select * from public.place_row_shows where campaign_id = '${campaign}';
           ${statements}
           select coalesce(jsonb_agg(to_jsonb(r)), '[]') into added from pg_temp.t2244_rows r
             where r.campaign_id = '${campaign}' and not exists (select 1 from public.place_row_shows s where s.id = r.id and to_jsonb(s) = to_jsonb(r));
           raise exception 'AFTER%AFTER', encode(convert_to(added::text, 'UTF8'), 'hex');
         end $$`,
      );
    } catch (error) {
      const hex = /AFTER([0-9a-f]+)AFTER/.exec(String(error))?.[1];
      if (!hex) throw error;
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16)))) as Row[];
    }
    throw new Error('The replay said nothing.');
  };

  // Purpose: a row that each group there was shown opens for all; one that a group there was not shown stays that of its
  // group; one hidden, undone, or of a place that is no town, adds nothing.
  it('opens for all only what every group that was there had been shown', async () => {
    const m = await town();
    const two = await apart(ctx, m.h);
    await moveOn(ctx, m.h, m.market, two);
    await ofGroup(m, m.market, 1, 'lamps', 'Lamps hang there.', { shown_at: '2026-12-01T10:00:00Z' });
    await ofGroup(m, m.market, two, 'lamps', LAMPS, { shown_at: '2026-12-02T10:00:00Z' });
    await ofGroup(m, m.market, 1, 'one-group', 'For one group.');
    await ofGroup(m, m.market, 1, 'smugglers', 'Smugglers.', { shown: false });
    await ofGroup(m, m.market, two, 'smugglers', 'Smugglers.');
    await ofGroup(m, m.market, 1, 'taken-back', 'Taken back.', { undone: true });
    await ofGroup(m, m.hut, 1, 'straw', 'Straw.');
    const added = replay(m.h.campaign.id);
    expect(added.map((r) => [r.row_id, r.group_number, r.place_id, r.shown, r.words])).toEqual([['lamps', 0, m.market.id, true, { blocks: [{ p: LAMPS }] }]]);
  });

  // Purpose: an old piece that the players of the town read becomes a row of their group; a hidden one, and one of a place
  // whose own eye is shut, become nothing.
  it('makes a row of a shown piece of a place in the town, for its group alone', async () => {
    const m = await town();
    const [healer, smithy] = [await healerOf(m), await m.h.place('hut', { name: 'The Reed Smithy', pack_entry_id: 'reed-smithy', pack_parent_id: 'market' })];
    await eye(ctx, m, HEALER, true);
    await eye(ctx, m, SMITHY, true);
    const [visit] = await ctx.stored('group_places', { place_id: m.market.id });
    must(await world.admin.from('group_places').update({ town_shown_at: new Date().toISOString() }).eq('id', String(visit!.id)).select('id'));
    const piece = async (place: PlaceHandle, body: string, shown: boolean, kind = 'description') => {
      const id = String((must(await world.admin.from('place_pieces').insert({ campaign_id: m.h.campaign.id, place_id: place.id, kind, body, position: 1 }).select('id')) as Row[])[0]!.id);
      must(await world.admin.from('town_piece_shows').insert({ campaign_id: m.h.campaign.id, group_place_id: visit!.id, piece_id: id, shown }).select('id'));
      return id;
    };
    const open = await piece(healer, 'A green lamp burns.', true);
    await piece(healer, 'A trapdoor under the rug.', false);
    await piece(smithy, 'The forge is cold.', true);
    await eye(ctx, m, SMITHY, false);
    const added = replay(m.h.campaign.id);
    expect(added.map((r) => [r.row_id, r.group_number, r.place_id, r.words])).toEqual([[`piece-${open}`, 1, healer.id, { blocks: [{ p: 'A green lamp burns.' }] }]]);
    // As the migration leaves it, the group in the town reads it, and no other piece.
    await ofGroup(m, healer, 1, `piece-${open}`, 'A green lamp burns.');
    expect(await told('playerA', m)).toEqual(['A green lamp burns.']);
  });

  // Purpose: what the GM had shown to a group in the town stays read there, also when the GM opens the same row for all,
  // which the group in the town does not read by itself (twn-55); its old Undo can't shut for one what everyone reads.
  it("keeps a group's own row, read from the town, beside the row for everyone", async () => {
    const m = await town();
    const healer = await healerOf(m);
    await eye(ctx, m, HEALER, true);
    const old = await ofGroup(m, healer, 1, 'jars', JARS);
    expect(await told('playerA', m)).toEqual([JARS]);
    await ctx.as('gm', showBookRow, row(m, healer, 'jars'));
    expect(await told('playerA', m), 'open for all too').toEqual([JARS]);
    await moveOn(ctx, m.h, healer, 1);
    expect(await told('playerA', m), 'once, at the place').toEqual([JARS]);
    const line = must(await world.admin.from('events').insert({ campaign_id: m.h.campaign.id, type: 'place.showRow', target_table: 'place_row_shows', target_id: old, actor_user_id: world.gm.id, audience: 'gm', level: 'verbose', before: null, after: { shown: true } }).select('id'));
    await expect(ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: String((line as Row[])[0]!.id) })).rejects.toThrow('Everyone can read that now. Hide it with its eye.');
    await ctx.as('gm', hideBookRow, row(m, healer, 'jars'));
    expect(await told('playerA', m), 'the eye shuts both').toEqual([]);
  });
});

/** How often each group's devices were told of a change. */
const signals = async (m: Market) => (must(await world.admin.from('group_place_signals').select('*').eq('campaign_id', m.h.campaign.id)) as Row[]).sort((a, b) => Number(a.group_number) - Number(b.group_number));
const ticks = async (m: Market) => Object.fromEntries((await signals(m)).map((s) => [Number(s.group_number), Number(s.tick)])) as Record<number, number>;

describe('who is told of an eye', () => {
  // Purpose: a live message goes to a group that can read the row and to no other, and says a number alone: no row, no
  // place, no count (L1).
  it('tells each group that is or was at the place once, one in the town around it nothing, and with a number only', async () => {
    const m = await town();
    const healer = await healerOf(m);
    await eye(ctx, m, HEALER, true);
    const two = await apart(ctx, m.h);
    await moveOn(ctx, m.h, m.market, two);
    await moveOn(ctx, m.h, healer, 1);
    const start = await ticks(m);
    await ctx.as('gm', showBookRow, row(m, healer, 'jars', two));
    const opened = await ticks(m);
    expect([opened[1]! - start[1]!, opened[two]! - start[two]!]).toEqual([1, 0]);
    await ctx.as('gm', showBookRow, row(m, m.market, 'lamps'));
    const both = await ticks(m);
    expect([both[1]! - opened[1]!, both[two]! - opened[two]!]).toEqual([1, 1]);
    const mine = must(await world.playerA.db.from('group_place_signals').select('*').eq('campaign_id', m.h.campaign.id)) as Row[];
    expect(mine.map((s) => Object.keys(s).filter((k) => !['campaign_id', 'group_number', 'tick', 'updated_at'].includes(k)))).toEqual([[]]);
    expect(JSON.stringify(mine)).not.toMatch(new RegExp(`jars|lamps|${healer.id}|${m.market.id}`));
  });
});

describe('the store behind the eyes', () => {
  // Purpose: a double tap, or two of the GM's devices at once, leaves one row and both taps read the same one.
  it('two taps at once make one row', async () => {
    const m = await town();
    const ids = await Promise.all([1, 2, 3].map(() => ctx.as('gm', showBookRow, row(m, m.market, 'lamps'))));
    expect(new Set(ids).size).toBe(1);
    expect(await ctx.stored('place_row_shows', { place_id: m.market.id })).toHaveLength(1);
  });

  // Purpose: no player opens a row past the command, reads the store, or asks the functions behind it.
  it('a player writes and reads nothing of it, and runs no function behind it', async () => {
    const m = await town();
    const db = world.playerA.db;
    const shut = String(await ctx.as('gm', showBookRow, row(m, m.market, 'lamps')));
    await ctx.as('gm', hideBookRow, row(m, m.market, 'lamps'));
    expect((await db.from('place_row_shows').insert({ campaign_id: m.h.campaign.id, place_id: m.market.id, group_number: 0, row_id: 'smugglers', words: { blocks: [] } } as never)).error).not.toBeNull();
    expect((await db.from('place_row_shows').update({ shown: true } as never).eq('id', shut).select('id')).data ?? []).toEqual([]);
    expect((await ctx.stored('place_row_shows', { id: shut }))[0]!.shown).toBe(false);
    expect((await db.rpc('show_place_row', { the_place: m.market.id, party_group: 1, book_row: 'smugglers', show_it: true })).error?.message).toBe("You don't have permission to do that.");
    const may = JSON.parse(
      runSql(sqlTarget(), "select has_function_privilege('authenticated', 'private.place_in_town(uuid)', 'execute') or has_function_privilege('authenticated', 'private.special_line(uuid, text, text)', 'execute') or has_function_privilege('authenticated', 'private.tick_town_row_show()', 'execute') as may"),
    ) as Row[];
    expect(may).toEqual([{ may: false }]);
  });

  // Purpose: the log keeps a line of the eye for the GM; the hide's line too, each on the same row.
  it('writes a line for the GM alone at each tap', async () => {
    const m = await town();
    const id = String(await ctx.as('gm', showBookRow, row(m, m.market, 'lamps')));
    await ctx.as('gm', hideBookRow, row(m, m.market, 'lamps'));
    for (const type of ['place.showRow', 'place.hideRow']) {
      const line = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'place_row_shows', id }, type);
      expect(must(await world.admin.from('events').select('audience, level').eq('id', line))).toEqual([{ audience: 'gm', level: 'verbose' }]);
    }
  });
});
