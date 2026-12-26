// Ticket #2175: an Update that changes every entry of a large pack is saved inside a person's 8 seconds. Migration
// 20261227000010_fix_2175_update_time.sql. A local slot or CI's local database; invented names only. No clock is read:
// the tests count how often the database goes to the item lines.
//
// Purposes, one sentence each:
//   1. A change of an item entry that holds no charges, or an empty block of them, never goes to the item lines.
//   2. An entry that loses its charges, seen by players or kept the GM's by the pack, still leaves them to the GM alone on
//      its unidentified line, and an entry with none leaves nothing.
//   3. The lines of one entry are found through the index on the pack and the entry they came from.
//   4. A deleted entry that holds no charges still leaves the other parts its unidentified line left out to the GM alone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const RING = { initial: '7d9+2', unit: 'swell' };
const ITEMS = {
  plain: { category: 'gear' },
  empty: { category: 'gear', charges: {} },
  late: { category: 'gear', appearsAs: 'Wet ring', startsUnidentified: true, tidemark: 'low' },
  shown: { category: 'gear', appearsAs: 'Dull ring', startsUnidentified: true, charges: RING },
  kept: { category: 'gear', appearsAs: 'Pale ring', startsUnidentified: true, charges: RING },
};
type Name = keyof typeof ITEMS;

let world: World;
let packId: string;
const entries = {} as Record<Name, string>;
const lines = {} as Record<Name, string>;
beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Slow tide' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, priority: 9 }).select());
  for (const name of Object.keys(ITEMS) as Name[]) {
    entries[name] = must(
      await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: name, name: `Ring ${name}`, data: ITEMS[name] }).select('id').single(),
    ).id as string;
    lines[name] = must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: world.campaignId, actor_id: world.wrenId, library_entry_id: entries[name], name: 'x', category: 'x', qty: 1, how_got: 'found' })
        .select('id')
        .single(),
    ).id as string;
  }
  // Players saw that this one has charges when its line was made; since then the pack keeps them the GM's.
  must(await world.admin.from('library_entries').update({ data: { ...ITEMS.kept, gmOnly: ['charges'] } }).eq('id', entries.kept).select('id'));
}, 120_000);
afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  if (world) await tearDownWorld(world);
}, 120_000);

const OF_THE_TABLE = `(select coalesce(sum(seq_scan + coalesce(idx_scan, 0)), 0) from pg_stat_xact_user_tables where schemaname = 'public' and relname = 'inventory_lines')`;
/**
 * How often a change that takes the charges off this entry goes to the item lines. The change is taken back. It counts for
 * every trigger on the entries: a later one that must read the lines makes the zeros below fail, and may change them.
 */
function readsOfLines(name: Name, reads = OF_THE_TABLE, first = ''): number {
  try {
    runSql(
      sqlTarget(),
      `do $$ declare before bigint; begin
        ${first}
        before := ${reads};
        update public.library_entries set data = '{"category": "gear", "notes": "wet"}' where id = '${entries[name]}';
        raise exception 'READS % ', ${reads} - before; end $$`,
    );
  } catch (error) {
    const found = /READS (\d+)/.exec(String(error));
    if (found) return Number(found[1]);
    throw error;
  }
  throw new Error('The block ended without its count.');
}

describe('#2175: a change of an entry goes to the item lines only for charges', () => {
  it('leaves at once for an item with no charges, or an empty block of them', () => {
    expect([readsOfLines('plain'), readsOfLines('empty')]).toEqual([0, 0]);
    // The count sees the reads there are.
    expect([readsOfLines('shown') > 0, readsOfLines('kept') > 0]).toEqual([true, true]);
  });

  it('finds the lines of an entry through the index', () => {
    // In a table of a few lines every way costs the same, and the database takes any index. So the campaign first gets a
    // thousand lines of another entry, and the tables are counted; the lines are taken back with the change.
    const reads = `pg_stat_get_xact_numscans('public.inventory_lines_source_idx'::regclass)`;
    const many = `insert into public.inventory_lines (campaign_id, actor_id, library_entry_id, name, category, qty, how_got)
          select '${world.campaignId}', '${world.wrenId}', '${entries.plain}', 'x', 'x', 1, 'found' from generate_series(1, 1000);
        analyze public.inventory_lines;
        analyze public.campaigns;`;
    // The change of an entry with no charges is the zero: the thousand lines themselves count for nothing.
    expect(readsOfLines('plain', reads, many)).toBe(0);
    expect(readsOfLines('shown', reads, many)).toBeGreaterThan(0);
  });

  it('keeps for the GM alone what a deleted entry with no charges left out of its line', async () => {
    must(await world.admin.from('library_entries').delete().eq('id', entries.late).select('id'));
    expect(must(await world.gm.db.from('inventory_line_secrets').select('charges, kept').eq('id', lines.late))).toEqual([{ charges: null, kept: { tidemark: 'low' } }]);
    expect(must(await world.playerA.db.from('inventory_line_secrets').select('id'))).toEqual([]);
  });

  it('keeps for the GM alone the charges an entry loses, seen by players or not, and nothing of an entry with none', async () => {
    for (const name of ['plain', 'empty', 'shown', 'kept'] as const) {
      must(await world.admin.from('library_entries').update({ data: { category: 'gear', notes: 'wet' } }).eq('id', entries[name]).select('id'));
    }
    const kept = must(await world.gm.db.from('inventory_line_secrets').select('id, charges').in('id', Object.values(lines))) as { id: string; charges: unknown }[];
    const of = (name: Name) => kept.find((row) => row.id === lines[name])?.charges ?? null;
    expect({ plain: of('plain'), empty: of('empty'), shown: of('shown'), kept: of('kept') }).toEqual({ plain: null, empty: null, shown: RING, kept: RING });
    expect(must(await world.playerA.db.from('inventory_line_secrets').select('id'))).toEqual([]);
  });
});
