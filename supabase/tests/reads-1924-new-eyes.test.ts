// The players' reads of a place follow the GM's new eyes (#1924; migration 20261226021558_reads_1924_new_eyes.sql). What a
// player and a GM meet through the app are the shared scenarios' (src/testing/scenarios/placeReads.scenario.ts, run on
// this database by scenarios.test.ts). Here: what only the real database can answer. Invented names.
//   Purpose:
//   1. The inner functions are nobody's to run, signed in or not; the list of the places visited, dropped and made again,
//      answers a signed-in person and nobody else.
//   2. A row's record alone shows nothing: not with its visit on an undone expedition (the place is no known neighbour of
//      one that is shown), nor one an earlier group of the same number was shown, nor one undone, nor another group's.
//   3. A row shown keeps a place shown after its expedition ended: the next visit starts with its trail.
//   4. Three hundred places visited in one region, one of them shown, are answered well inside the app's patience.
//   5. The number of a place whose entry its pack no longer has is not told: nothing says then whether the pack keeps it
//      for the GM.
//   6. Shares made before a section was everyone's may stand twice, one with each group: the section is read once, stays
//      open while either is, one tap of the GM shuts both, and its Undo opens both.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { setKnowledgeShare } from '../../src/modules/expedition/placeKnowledge.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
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
    const inner = ['encounter_marks', 'group_visits', 'place_number', 'place_shown'];
    const rights = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as fn, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signed_in, has_function_privilege('anon', p.oid, 'EXECUTE') as signed_out
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'private' and p.proname in (${inner.map((fn) => `'${fn}'`).join(', ')}) order by 1`,
      ),
    ) as { fn: string; signed_in: boolean; signed_out: boolean }[];
    expect(rights.map((r) => [r.fn, r.signed_in, r.signed_out])).toEqual(inner.map((fn) => [fn, false, false]));
    for (const person of [world.gm, world.playerA, world.outsider]) expect((await person.db.rpc('visited_place_names', { campaign: world.campaignId })).error).toBeNull();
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
    // The sluice's only visit is of an expedition undone: nothing of it, though its row's record says shown. The weir
    // beside it, once shown, has no known neighbour.
    expect(await card()).toEqual([['here', 'The High Weir']]);
    expect(must(await world.playerA.db.rpc('visited_place_names', { campaign: world.campaignId }))).toMatchObject([{ place_name: 'The High Weir', above: [] }]);
    await shown(elsewhere);
    expect(await card()).toEqual([['area', 'The Black Marsh'], ['here', 'The High Weir'], ['trail', 'The Black Marsh']]);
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

  it('tells no map number of a place, whether its entry is in its pack or gone from it (#2045)', async () => {
    const now = await trip();
    await visit(region, now);
    await visit(await place('lost-lock', 'The Lost Lock'), now);
    const numbers = (must(await world.playerA.db.rpc('visited_place_names', { campaign: world.campaignId })) as Row[]).map((r) => [r.place_name, r.place_number]);
    expect(numbers).toEqual([['The Low Sluice', null], ['The Lost Lock', null]]);
    const here = (must(await world.playerA.db.rpc('place_card_for_players', { campaign: world.campaignId })) as Row[]).find((r) => r.kind === 'here');
    expect(here).toMatchObject({ name: 'The Lost Lock', key: '' });
  });

  it('reads a section shared twice, once with each group, as one, and one tap shuts both', async () => {
    must(await world.admin.from('library_entries').update({ data: { id: 'sluice', name: 'The Low Sluice', type: 'location', parentId: 'marsh', gm: { sections: [{ heading: 'The sluice keeper', text: 'She counts the eels.' }] } } }).eq('pack_id', pack).eq('pack_entry_id', 'sluice').select('id'));
    await visit(region, await trip());
    const old = (group_number: number) => insert('knowledge_shares', { group_number, pack_id: pack, entry_id: 'sluice', section_at: 0, heading: 'The sluice keeper', body: 'She counts the eels.', shared: true, shared_clock: 0, place_name: 'The Low Sluice' });
    const read = async () => (must(await world.playerA.db.rpc('knowledge_for_players', { campaign: world.campaignId })) as Row[]).map((r) => r.heading);
    const tap = async (share: boolean) => must(await world.gm.db.rpc('set_knowledge_share', { campaign: world.campaignId, group_no: 1, pack, entry_id: 'sluice', section_at: 0, share }));
    const [first, second] = [await old(1), await old(2)];
    expect(await read()).toEqual(['The sluice keeper']);
    // One taken back alone, as the app did before: the other still opens it.
    must(await world.admin.from('knowledge_shares').update({ shared: false }).eq('id', first).select('id'));
    expect(await read()).toEqual(['The sluice keeper']);
    expect(await tap(true)).toMatchObject({ id: second });
    must(await world.admin.from('knowledge_shares').update({ shared: true }).eq('id', first).select('id'));
    await tap(false);
    expect(await read()).toEqual([]);
    expect((must(await world.admin.from('knowledge_shares').select('shared').eq('campaign_id', world.campaignId)) as Row[]).map((r) => r.shared)).toEqual([false, false]);
    await tap(true);
    expect(await read()).toEqual(['The sluice keeper']);
    // Undo of a tap that shut two rows opens both again.
    must(await world.admin.from('knowledge_shares').update({ shared: true }).in('id', [first, second]).select('id'));
    const db = world.gm.db as unknown as Db;
    const gm = (await loadCurrentUser(db)) as CurrentUser;
    const registry = createAppRegistry();
    expect(await runCommand(registry, db, gm, setKnowledgeShare, { campaignId: world.campaignId, group: 1, packId: pack, entryId: 'sluice', sectionAt: 0, share: false })).toMatchObject({ ok: true });
    expect(await read()).toEqual([]);
    const eventId = String(await latestChange(db, world.campaignId, 'placeKnowledge.share', world.gm.id, null));
    expect(await runCommand(registry, db, gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    expect((must(await world.admin.from('knowledge_shares').select('shared').eq('campaign_id', world.campaignId)) as Row[]).map((r) => r.shared)).toEqual([true, true]);
    expect(await read()).toEqual(['The sluice keeper']);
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
