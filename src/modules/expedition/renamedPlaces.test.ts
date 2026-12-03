// A place made in play keeps the id it was made with after an Update renames its entry through `replaces` (spec
// supplement-import, ticket #315 part c). Invented places only. What it checks: the old ids a set of locations lists,
// each to the entry it names now (an old id two claim names neither, an old id still an entry's own id isn't moved);
// the id a stored id goes by now, read from the pack; and the GM's chain read from a place made under an old id.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadPlaceChain } from './placeRules.ts';
import { renamedLocationId, renamesIn } from './renamedPlaces.ts';

describe('the old ids locations list', () => {
  // Purpose: each old id a location lists in `replaces` maps to that location's id now; a list that isn't one, and an
  // entry with none, give nothing.
  it('maps each old id to the location it names now', () => {
    const renames = renamesIn([
      { pack_entry_id: 'fen-mill', replaces: ['old-mill', 'mill-on-the-fen'] },
      { pack_entry_id: 'weir-house' },
      { pack_entry_id: 'eel-trap', replaces: 'eel-pot' },
    ]);
    expect([...renames]).toEqual([
      ['old-mill', 'fen-mill'],
      ['mill-on-the-fen', 'fen-mill'],
    ]);
  });

  // Purpose: an old id two locations both claim, or one still another location's own id, is moved to neither.
  it('moves no old id two claim, nor one still in use', () => {
    const renames = renamesIn([
      { pack_entry_id: 'fen-mill', replaces: ['old-mill', 'weir-house'] },
      { pack_entry_id: 'mill-pond', replaces: ['old-mill'] },
      { pack_entry_id: 'weir-house' },
    ]);
    expect([...renames]).toEqual([]);
  });
});

/** A pack of three invented places, the mill renamed by an Update: "old-mill" is now "fen-mill", inside the fen. */
function fenWorld() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Sedge Fen', version: '0.2', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-02T00:00:00Z', extra_meta: {} });
  const location = (id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-location-${id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: id, name, data: { id, name, ...data } });
  location('sedge-fen', 'The Sedge Fen', { type: 'region' });
  location('fen-mill', 'The Fen Mill', { type: 'location', parentId: 'sedge-fen', replaces: ['old-mill'] });
  location('weir-house', 'The Weir House', { type: 'location', parentId: 'sedge-fen' });
  world.signInAs(gm);
  return world.db as unknown as Db;
}

describe('a stored id read through a rename', () => {
  // Purpose: an id the pack no longer has reads as the entry whose `replaces` lists it; an id nothing claims reads as
  // nothing.
  it('finds the entry that replaced an old id', async () => {
    const db = fenWorld();
    expect(await renamedLocationId(db, 'pack-fen', 'old-mill')).toBe('fen-mill');
    expect(await renamedLocationId(db, 'pack-fen', 'lost-mill')).toBeUndefined();
  });

  // Purpose: the GM's chain from a place made under the old id is the renamed entry and the places it sits in.
  it('reads the GM’s chain from a place made under the old id', async () => {
    const chain = await loadPlaceChain(fenWorld(), 'pack-fen', 'old-mill');
    expect(chain?.map((c) => c.entryId)).toEqual(['fen-mill', 'sedge-fen']);
    expect((await loadPlaceChain(fenWorld(), 'pack-fen', 'lost-mill'))?.length).toBe(0);
  });
});
