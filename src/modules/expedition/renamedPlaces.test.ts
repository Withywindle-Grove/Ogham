// A place made in play keeps the id it was made with after an Update renames its entry through `replaces` (spec
// supplement-import, ticket #315 part c). Invented places only. What it checks: the old ids a set of locations lists,
// each to the entry it names now (an old id two claim names neither, an old id still an entry's own id isn't moved);
// the id a stored id goes by now, read from the pack; and the GM's chain read from a place made under an old id.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadPlaceChain, oldIdsOf, placeRulesOf } from './placeRules.ts';
import { renamedLocationId, renamesIn } from './renamedPlaces.ts';
import { loadPackPlaceEntry } from './placePlay.ts';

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

/**
 * A pack of three invented places, the mill renamed by an Update: "old-mill" is now "fen-mill", inside the fen. `others`
 * are more places of the pack, each in the fen beside the mill, so outside the mill's chain.
 */
function fenWorld(others: Record<string, unknown>[] = []) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Sedge Fen', version: '0.2', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-02T00:00:00Z', extra_meta: {} });
  const location = (id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-location-${id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: id, name, data: { id, name, ...data } });
  location('sedge-fen', 'The Sedge Fen', { type: 'region' });
  location('fen-mill', 'The Fen Mill', { type: 'location', parentId: 'sedge-fen', replaces: ['old-mill'] });
  location('weir-house', 'The Weir House', { type: 'location', parentId: 'sedge-fen' });
  for (const data of others) location(String(data.id), String(data.id), { type: 'location', parentId: 'sedge-fen', ...data });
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

  // Purpose: an old id two entries both claim names neither; an id that is still an entry's own stays that entry, though
  // another entry lists it as old too.
  it('names no entry for a contested old id, and an id still live stays itself', async () => {
    const db = fenWorld([
      { id: 'weir-lodge', replaces: ['old-weir', 'weir-house'] },
      { id: 'weir-hall', replaces: ['old-weir'] },
    ]);
    expect(await renamedLocationId(db, 'pack-fen', 'old-weir')).toBeUndefined();
    expect(await renamedLocationId(db, 'pack-fen', 'weir-house')).toBe('weir-house');
  });

  // Purpose: the GM's chain from a place made under the old id is the renamed entry and the places it sits in.
  it('reads the GM’s chain from a place made under the old id', async () => {
    const chain = await loadPlaceChain(fenWorld(), 'pack-fen', 'old-mill');
    expect(chain?.map((c) => c.entryId)).toEqual(['fen-mill', 'sedge-fen']);
    expect((await loadPlaceChain(fenWorld(), 'pack-fen', 'lost-mill'))?.length).toBe(0);
  });
});

describe('the GM’s switch under an old id, judged across the whole pack (#469)', () => {
  /** Whether the mill's rule reads open to players on the GM's screen, its eye closed under "old-mill". */
  async function millRuleOpen(others: Record<string, unknown>[]) {
    const db = fenWorld(others);
    const chain = (await loadPlaceChain(db, 'pack-fen', 'fen-mill')) ?? [];
    chain[0] = { ...chain[0]!, data: { ...chain[0]!.data, rules: [{ id: 'race', name: 'The mill race', text: 'Anyone who slips is carried under.' }] } };
    const closed = [{ packId: 'pack-fen', entryId: 'old-mill', ruleId: 'race', which: 'eye' as const, value: false }];
    return { oldIds: oldIdsOf(chain, chain[0]!), open: placeRulesOf(chain, closed).map((r) => r.open) };
  }

  // Purpose: an old id the mill alone claims still carries the GM's closed eye over the rename.
  it('counts the switch when the mill alone claims the old id', async () => {
    expect(await millRuleOpen([])).toEqual({ oldIds: ['old-mill'], open: [false] });
  });

  // Purpose: a place outside the party's chain that still has the old id, or claims it too, makes the switch count for
  // neither, as the players' reads judge it, so the GM's screen never shows closed a rule players can read.
  it('counts no switch when a place outside the chain has the old id or claims it too', async () => {
    expect(await millRuleOpen([{ id: 'old-mill' }])).toEqual({ oldIds: [], open: [true] });
    expect(await millRuleOpen([{ id: 'mill-pond', replaces: ['old-mill'] }])).toEqual({ oldIds: [], open: [true] });
  });
});

describe('the GM’s place page entry under an old id (#534)', () => {
  // Purpose (#534): the GM's place page, at a place made under the mill's old id, finds the renamed mill's pack entry,
  // so its book text, tables and facts show; an id nothing claims still finds nothing.
  it.fails('finds the renamed entry by the old id', async () => {
    const db = fenWorld();
    const entry = await loadPackPlaceEntry(db, 'pack-fen', 'old-mill');
    expect(entry).toMatchObject({ packId: 'pack-fen', packEntryId: 'fen-mill', name: 'The Fen Mill' });
    expect(entry?.data.type).toBe('location');
    expect(await loadPackPlaceEntry(db, 'pack-fen', 'lost-mill')).toBeNull();
  });
});
