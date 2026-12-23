// The players' reads of a place follow the GM's new eyes (#1924; migration 20261223235000_reads_1924_new_eyes.sql). What a
// player and a GM meet through the app are the shared scenarios' (src/testing/scenarios/placeReads.scenario.ts, run on
// this database by scenarios.test.ts). Here: what only the real database can answer. Invented names.
//   Purpose:
//   1. The three inner functions answer nobody signed in; the list of the places visited, dropped and made again, answers
//      a signed-in person and nobody else.
//   2. A row's record alone shows nothing: not with its visit on an undone expedition, nor one an earlier group of the
//      same number was shown, nor one undone, nor another group's, nor another place's.
//   3. A row shown keeps a place shown after its expedition ended: the next visit starts with its trail.
//   4. Three hundred places visited in one region, one of them shown, are answered well inside the app's patience.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { visitorClient } from './testProject.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
let region = '';
const insert = async (table: string, row: Row) => must(await world.admin.from(table).insert({ campaign_id: world.campaignId, ...row }).select('id').single()).id as string;
const place = (entry: string, name: string) => insert('places', { name, pack_id: pack, pack_entry_id: entry, pack_parent_id: 'marsh', pack_key: '7' });
const trip = () => insert('expeditions', { mode: 'dungeon' });
const end = async (id: string, values: Row) => must(await world.admin.from('expeditions').update(values).eq('id', id).select('id'));
const visit = (at: string, expedition: string, group = 1) => insert('group_places', { expedition_id: expedition, group_number: group, place_id: at });
const shown = (at: string, values: Row = {}) => insert('place_row_shows', { place_id: at, group_number: 1, row_id: 'reeds', words: { blocks: [{ p: 'Reeds stand in rows.' }] }, book_order: 1, ...values });
const card = async (person: Person = world.playerA) => (must(await person.db.rpc('place_card_for_players', { campaign: world.campaignId })) as Row[]).map((r) => [r.kind, r.name]);
const ARRIVED = [['here', 'The Low Sluice']];
const OPEN = [['area', 'The Black Marsh'], ['here', 'The Low Sluice'], ['trail', 'The Black Marsh']];

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Black Marsh', kind: 'adventure', format_version: 4 }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const entry = (id: string, name: string, data: Row) => ({ pack_id: pack, kind: 'location', pack_entry_id: id, name, data: { id, name, ...data } });
  const many = Array.from({ length: 300 }, (_, i) => entry(`pool-${i}`, `Pool ${i}`, { type: 'location', parentId: 'marsh' }));
  must(await world.admin.from('library_entries').insert([entry('marsh', 'The Black Marsh', { type: 'region' }), entry('sluice', 'The Low Sluice', { type: 'location', parentId: 'marsh' }), entry('weir', 'The High Weir', { type: 'location', parentId: 'marsh' }), ...many]).select('id'));
  must(await world.admin.from('party_groups').upsert({ campaign_id: world.campaignId, number: 2 }, { onConflict: 'campaign_id,number' }).select('number'));
  region = await place('sluice', 'The Low Sluice');
}, 120_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', pack);
  await tearDownWorld(world);
}, 60_000);

describe("the players' reads of a place, in the database", () => {
  // Each test starts with no visit and no row shown.
  beforeEach(async () => {
    for (const table of ['place_row_shows', 'group_places', 'expeditions']) must(await world.admin.from(table).delete().eq('campaign_id', world.campaignId).select('id'));
  });

  it('keeps its inner functions to itself, and the list of the places visited to those signed in', async () => {
    for (const person of [world.gm, world.playerA, world.outsider]) {
      for (const inner of ['place_shown', 'encounter_marks', 'place_number']) expect((await person.db.rpc(inner, {})).error, inner).not.toBeNull();
      expect((await person.db.rpc('visited_place_names', { campaign: world.campaignId })).error).toBeNull();
    }
    expect((await visitorClient(world.project).rpc('visited_place_names', { campaign: world.campaignId })).error).not.toBeNull();
    expect((await world.outsider.db.rpc('visited_place_names', { campaign: world.campaignId })).data).toEqual([]);
  });

  it('counts a shown row only for its own place and group, while it and a visit there stand', async () => {
    const undone = await trip();
    await visit(region, undone);
    await shown(region);
    await end(undone, { undone: true });
    const elsewhere = await place('weir', 'The High Weir');
    const now = await trip();
    await visit(elsewhere, now);
    // The sluice's only visit is of an expedition undone: nothing of it, though its row's record says shown.
    expect(await card()).toEqual([['here', 'The High Weir']]);
    expect(must(await world.playerA.db.rpc('visited_place_names', { campaign: world.campaignId }))).toMatchObject([{ place_name: 'The High Weir', above: [] }]);
    // There again, with the record undone, an earlier group's, or another group's: the name alone. Then one that stands.
    await visit(region, now);
    must(await world.admin.from('place_row_shows').delete().eq('campaign_id', world.campaignId).select('id'));
    for (const values of [{ undone: true }, { shown: false }, { replaced: true, replaced_at: new Date().toISOString() }, { group_number: 2 }]) {
      await shown(region, values);
      expect(await card(), JSON.stringify(values)).toEqual(ARRIVED);
      must(await world.admin.from('place_row_shows').delete().eq('campaign_id', world.campaignId).select('id'));
    }
    await shown(region);
    expect(await card()).toEqual(OPEN);
  });

  it('keeps a place shown on the next expedition', async () => {
    const first = await trip();
    await visit(region, first);
    await shown(region);
    await end(first, { ended_at: 0, summary: { seconds: 0 } });
    expect(await card()).toEqual([]);
    await visit(region, await trip());
    expect(await card()).toEqual(OPEN);
  });

  it('answers three hundred places visited in one region in good time', async () => {
    const pools = must(
      await world.admin.from('places').insert(Array.from({ length: 300 }, (_, i) => ({ campaign_id: world.campaignId, name: `Pool ${i}`, pack_id: pack, pack_entry_id: `pool-${i}`, pack_parent_id: 'marsh' }))).select('id'),
    ) as { id: string }[];
    const now = await trip();
    must(await world.admin.from('group_places').insert(pools.map(({ id }, i) => ({ campaign_id: world.campaignId, expedition_id: now, group_number: 1, place_id: id, created_at: new Date(Date.UTC(2026, 10, 1) + i * 1000).toISOString() }))).select('id'));
    await shown(pools[299]!.id);
    const before = Date.now();
    const rows = must(await world.playerA.db.rpc('visited_place_names', { campaign: world.campaignId })) as Row[];
    const took = Date.now() - before;
    console.log(`visited_place_names: 300 places in ${took} ms`);
    expect(rows).toHaveLength(300);
    for (const row of rows) expect(row.above).toEqual([{ at: 301, name: 'The Black Marsh', kind: 'region' }]);
    expect(took).toBeLessThan(3000);
  });
});
