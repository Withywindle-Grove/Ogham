// A pack's old ids are read once per load, however many far places the load reads (ticket #496) and however many renamed
// places it meets (#513): Move on and the dungeon's way out, through the stand-in database. Invented places only.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FailingRead } from '../../testing/fakeDb.ts';
import { loadWayOut } from './dungeonWayOut.ts';
import { loadMoveOn } from './moveOnWays.ts';
import { loadPlaceChain } from './placeRules.ts';
import type { PackLocationReads } from './renamedPlaces.ts';

// The shared read of library entries (entryRead.ts) asking for the locations' `replaces` alone.
const OLD_IDS = 'id, pack_id, kind, pack_entry_id, name, removed, f_replaces:data->replaces';

/** The party at the landing of an invented pack, with links to three far places, every place renamed by an Update. */
async function landing(renamed = false) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'Reed Landing', version: '0.2', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-12-03T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'Reed Landing', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, data: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  for (const id of ['landing', 'boathouse', 'eel-shed', 'bell-post']) entry('location', id, { type: 'location', replaces: [`old-${id}`] });
  // `renamed`: the stored ids are the old ones (the routes name the far places by theirs, the place was made under its
  // own), and the boathouse sits in a quay that was renamed too.
  if (renamed) entry('location', 'quay', { type: 'location', replaces: ['old-quay'] });
  if (renamed) world.tables.library_entries.find((e) => e.pack_entry_id === 'boathouse')!.data = { id: 'boathouse', name: 'boathouse', type: 'location', replaces: ['old-boathouse'], parentId: 'old-quay' };
  for (const to of ['boathouse', 'eel-shed', 'bell-post']) entry('route', `landing-${to}`, { from: 'landing', to: renamed ? `old-${to}` : to, travel: { value: 1, unit: 'turn' } });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-landing', campaign_id: campaign, name: 'The Landing', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-reed', pack_entry_id: renamed ? 'old-landing' : 'landing', pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-03T00:00:00Z', updated_at: '2026-12-03T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-landing', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-landing', shown: true, created_at: '2026-12-03T00:01:00Z', undone: false, moved_on: false });

  // The database, counting each read of the pack's old ids; while `broken`, such a read fails.
  const reads = { count: 0, broken: false };
  const real = world.db as unknown as Db;
  const from = (table: string) => {
    const query = real.from(table as never) as unknown as { select: (columns: string) => unknown };
    const select = query.select.bind(query);
    query.select = (columns) => {
      if (table !== 'library_entries' || columns !== OLD_IDS) return select(columns);
      reads.count += 1;
      // While broken, the stand-in's own failure (the one `failTable` uses, for this read only).
      const read = select(columns) as FailingRead;
      return reads.broken ? read.failing({ message: 'no connection' }) : read;
    };
    return query;
  };
  const db = new Proxy(real, { get: (target, prop) => (prop === 'from' ? from : Reflect.get(target, prop)) });
  return { world, db, campaign, expedition, reads };
}

describe('a pack’s old ids, read once per load, for far and renamed places (#496, #513)', () => {
  // Purpose: Move on with three far places in one pack reads that pack's old ids once, and each far place still gets its
  // own; opened again, it reads them afresh, so an Update made since counts.
  it('reads them once for Move on’s three far places, and afresh the next time', async () => {
    const t = await landing();
    const oldIds = async () => Object.fromEntries([...(await loadMoveOn(t.db, t.campaign, t.expedition))!.farChains].map(([id, chain]) => [id, chain[0]!.oldIds]));
    expect(await oldIds()).toEqual({ boathouse: ['old-boathouse'], 'eel-shed': ['old-eel-shed'], 'bell-post': ['old-bell-post'] });
    expect(t.reads.count).toBe(1);

    const shed = t.world.tables.library_entries.find((e) => e.pack_entry_id === 'eel-shed')!;
    shed.data = { ...(shed.data as Record<string, unknown>), replaces: ['smoke-shed'] };
    expect((await oldIds())['eel-shed']).toEqual(['smoke-shed']);
    expect(t.reads.count).toBe(2);
  });

  // Purpose: the dungeon's way out reads them once for the party's own place and its three far places together.
  it('reads them once for the way out’s four places', async () => {
    const t = await landing();
    expect(await loadWayOut(t.db, t.campaign, t.expedition)).not.toBeNull();
    expect(t.reads.count).toBe(1);
  });

  // Purpose: when the old ids can't be read, both screens' reads still say they can't be read, and the next load tries
  // again.
  it('can’t be read while the old ids can’t, and reads again after', async () => {
    const t = await landing();
    t.reads.broken = true;
    expect(await loadMoveOn(t.db, t.campaign, t.expedition)).toBeNull();
    expect(await loadWayOut(t.db, t.campaign, t.expedition)).toBeNull();
    t.reads.broken = false;
    expect(await loadMoveOn(t.db, t.campaign, t.expedition)).not.toBeNull();
    expect(await loadWayOut(t.db, t.campaign, t.expedition)).not.toBeNull();
  });

  // Purpose: one load that reads two packs never gives a place the other pack's old ids.
  it('keeps two packs’ old ids apart', async () => {
    const t = await landing();
    t.world.tables.packs.push({ ...t.world.tables.packs.find((p) => p.id === 'pack-reed')!, id: 'pack-fen', name: 'Sedge Fen' });
    t.world.tables.library_entries.push({ id: 'entry-fen-landing', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'landing', name: 'landing', data: { id: 'landing', name: 'landing', type: 'location', replaces: ['fen-steps'] } });
    const oldIdsReads: PackLocationReads = new Map();
    const chains = await Promise.all(['pack-reed', 'pack-fen'].map((pack) => loadPlaceChain(t.db, pack, 'landing', oldIdsReads)));
    expect(chains.map((c) => c?.[0]?.oldIds)).toEqual([['old-landing'], ['fen-steps']]);
  });

  // Purpose: Move on, with its own place and its three far places all stored under old ids, reads the pack's old ids once
  // (not once for each), and finds each place under its new id, the boathouse's renamed quay too; opened again, it reads
  // afresh, so an Update made since counts.
  it('reads them once for Move on’s renamed places, and afresh the next time', async () => {
    const t = await landing(true);
    const moveOn = async () => (await loadMoveOn(t.db, t.campaign, t.expedition))!;
    const read = await moveOn();
    expect(read.here.entryId).toBe('landing');
    expect([...read.farChains].map(([id, chain]) => [id, chain.map((c) => c.entryId)])).toEqual([
      ['boathouse', ['boathouse', 'quay']],
      ['eel-shed', ['eel-shed']],
      ['bell-post', ['bell-post']],
    ]);
    expect(t.reads.count).toBe(1);

    const shed = t.world.tables.library_entries.find((e) => e.pack_entry_id === 'eel-shed')!;
    shed.data = { ...(shed.data as Record<string, unknown>), replaces: ['smoke-shed'] };
    expect([...(await moveOn()).farChains.get('old-eel-shed')!]).toEqual([]);
    expect(t.reads.count).toBe(2);
  });

  // Purpose: the dungeon's way out, with its own place and far places stored under old ids, reads the pack's old ids once.
  it('reads them once for the way out’s renamed places', async () => {
    const t = await landing(true);
    expect(await loadWayOut(t.db, t.campaign, t.expedition)).not.toBeNull();
    expect(t.reads.count).toBe(1);
  });

  // Purpose: one chain whose place and whose parent were both renamed reads the pack's old ids once, and finds both.
  it('reads them once for one chain with a renamed place and a renamed parent', async () => {
    const t = await landing(true);
    const chain = await loadPlaceChain(t.db, 'pack-reed', 'old-boathouse');
    expect(chain!.map((c) => c.entryId)).toEqual(['boathouse', 'quay']);
    expect(t.reads.count).toBe(1);
  });

  // Purpose: when the old ids can't be read, a renamed place can't be read, and the next load tries again and finds it.
  it('can’t find a renamed place while the old ids can’t be read, and reads again after', async () => {
    const t = await landing(true);
    t.reads.broken = true;
    expect(await loadMoveOn(t.db, t.campaign, t.expedition)).toBeNull();
    expect(await loadWayOut(t.db, t.campaign, t.expedition)).toBeNull();
    expect(await loadPlaceChain(t.db, 'pack-reed', 'old-boathouse')).toBeNull();
    t.reads.broken = false;
    expect((await loadMoveOn(t.db, t.campaign, t.expedition))!.here.entryId).toBe('landing');
    expect((await loadPlaceChain(t.db, 'pack-reed', 'old-boathouse'))!.map((c) => c.entryId)).toEqual(['boathouse', 'quay']);
  });

  // Purpose: one load reading a renamed place in each of two packs gives each its own pack's entry, never the other's.
  it('keeps two packs’ renamed places apart', async () => {
    const t = await landing(true);
    t.world.tables.packs.push({ ...t.world.tables.packs.find((p) => p.id === 'pack-reed')!, id: 'pack-fen', name: 'Sedge Fen' });
    t.world.tables.library_entries.push({ id: 'entry-fen-steps', pack_id: 'pack-fen', kind: 'location', pack_entry_id: 'fen-steps', name: 'fen-steps', data: { id: 'fen-steps', name: 'fen-steps', type: 'location', replaces: ['old-boathouse'] } });
    const oldIdsReads: PackLocationReads = new Map();
    const chains = await Promise.all(['pack-reed', 'pack-fen'].map((pack) => loadPlaceChain(t.db, pack, 'old-boathouse', oldIdsReads)));
    expect(chains.map((c) => c?.[0]?.entryId)).toEqual(['boathouse', 'fen-steps']);
    expect(t.reads.count).toBe(2);
  });
});
