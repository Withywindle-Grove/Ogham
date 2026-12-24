// A pack's patch may take a place or a way out by an id it had before (#2119; 07 "Patches in detail" and entry
// `replaces`). An id that an entry still has is that entry's, and an old id that two entries claim is nobody's: so the
// GM's Move on and Hidden here must know the other entries too, not only those of the ways in hand. The players' ways
// read the same rule in the database (`private.entry_in_play`). Invented pack and places; the stand-in database.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FailingRead, type FakeWorld } from '../../testing/fakeDb.ts';
import { loadHiddenHere } from './hiddenHere.ts';
import { loadMoveOn } from './moveOnWays.ts';

let world: FakeWorld;
let campaign: string;
let expedition: string;

const entry = (kind: string, id: string, name: string, data: Record<string, unknown>, packId = 'pack-fen') =>
  world.tables.library_entries.push({ id: `${packId}-${kind}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: { id, name, ...data }, removed: false });
const way = (id: string, from: string, to: string, extra: Record<string, unknown> = {}) => entry('route', id, id, { from, to, travel: { value: 1, unit: 'turn' }, ...extra });
const rowOf = (kind: string, id: string) => world.tables.library_entries.find((row) => row.kind === kind && row.pack_entry_id === id)!;
/** A patch that takes out what has the id, while the floods are on (they are in all of these). */
const takeOut = (kind: string, id: string) => entry('patch', `no-${id}`, `No ${id}`, { byOption: 'floods=on', match: { kind, ids: [id] }, option: null });
/** Puts the party in a place of the pack. */
function standIn(entryId: string) {
  const owner = world.tables.campaigns.find((c) => c.id === campaign)!.gm_user_id;
  world.tables.places.push({
    id: `place-${entryId}`, campaign_id: campaign, name: entryId, description: '', version: 1, undone: false, created_by: owner, pack_id: 'pack-fen', pack_entry_id: entryId, pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-24T00:00:00Z', updated_at: '2026-12-24T00:00:00Z',
  });
  world.tables.group_places = [{ id: `visit-${entryId}`, campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: `place-${entryId}`, shown: true, created_at: '2026-12-24T00:01:00Z', undone: false, moved_on: false }];
}
/** The names the GM's Move on lists; "unread" when it can't be read. */
const moveOn = async () => {
  const read = await loadMoveOn(world.db as unknown as Db, campaign, expedition);
  return read ? read.ways.map((w) => read.farEnds.get(w.farEnd)!.name).sort() : 'unread';
};
/** The ways the GM's Hidden here lists on the road; "unread" when it can't be read. */
const hiddenHere = async () => {
  const read = await loadHiddenHere(world.db as unknown as Db, campaign, { id: 'place-road', packId: 'pack-fen', entryId: 'road' });
  return read ? read.routes.map((r) => r.label).sort() : 'unread';
};
/** Watches the read that tells who has an old id (each entry's `replaces` with its part): the kinds it asks for; `fails`: it can't be read. */
function watchWho(fails = false) {
  const from = world.db.from.bind(world.db);
  const kinds: unknown[] = [];
  const spy = vi.spyOn(world.db, 'from').mockImplementation(((name: string) => {
    const table = from(name as never) as unknown as { select: (columns: string) => FailingRead };
    const select = table.select.bind(table);
    table.select = (columns) => {
      const read = select(columns);
      if (name !== 'library_entries' || !columns.includes('f_replaces') || !columns.includes('f_part')) return read;
      const within = read.in.bind(read);
      read.in = (at, values) => {
        if (at === 'kind') kinds.push(values);
        return within(at, values);
      };
      return fails ? read.failing({ message: 'Failed to fetch' }) : read;
    };
    return table;
  }) as never);
  return { kinds, stop: () => spy.mockRestore() };
}

beforeEach(async () => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  const pack = { id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Marches', version: '1', kind: 'supplement', format_version: 4, source: '', notes: '', updated_at: '2026-12-24T00:00:00Z', extra_meta: { $parts: [{ id: 'chapel', name: 'The Sunken Chapel', kind: 'adventure' }] } };
  world.tables.packs.push(pack, { ...pack, id: 'pack-moor', name: 'Moor Tales', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Marches', option_choices: { '$part:chapel': 'on', floods: 'on' }, overrides: {}, priority: 1 });
  entry('option', 'floods', 'The floods', { default: 'off', choices: [{ id: 'off', name: 'No' }, { id: 'on', name: 'Yes' }] });
  // The road and the mill are the fen's own; the porch and the crypt are the chapel's, an adventure that is on. Both had other ids once.
  entry('location', 'road', 'Fen Road', {});
  entry('location', 'mill', 'The Mill', {});
  entry('location', 'porch', 'Porch', { part: 'chapel', replaces: ['old-porch'] });
  entry('location', 'crypt', 'Crypt', { part: 'chapel' });
  way('road-mill', 'road', 'mill');
  way('road-porch', 'road', 'porch');
  way('road-crypt', 'road', 'crypt', { hidden: true, part: 'chapel', replaces: ['old-stair'] });
  way('porch-mill', 'porch', 'mill', { option: 'floods=off' });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  standIn('road');
});

describe('a patch that takes a place out by an old id', () => {
  beforeEach(() => {
    takeOut('location', 'old-porch');
  });

  // Purpose: the fault itself. Alone, the porch is what the patch means, and goes. Once another place has the id, the patch is about that one, and the way to the porch stays.
  it.fails('means the place that still has the id, not the renamed one', async () => {
    expect(await moveOn()).toEqual(['Crypt', 'The Mill']);
    entry('location', 'old-porch', 'The Lychgate', {});
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
  });

  // Purpose: a place that is off itself still has its id.
  it.fails('means the place that still has the id though that one is off', async () => {
    entry('location', 'old-porch', 'The Lychgate', { option: 'floods=off' });
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
  });

  // Purpose: a patch reaches every attached pack, so a place with the id counts in another pack too, once the campaign has that pack.
  it.fails('means another attached pack’s place that has the id', async () => {
    entry('location', 'old-porch', 'Moor Porch', {}, 'pack-moor');
    expect(await moveOn()).toEqual(['Crypt', 'The Mill']);
    world.tables.campaign_packs.push({ id: 'link-moor', campaign_id: campaign, pack_id: 'pack-moor', pack_name: 'Moor Tales', option_choices: {}, overrides: {}, priority: 2 });
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
  });

  // Purpose: an old id that two places claim is nobody's, also where the pack keeps the second claim for the GM. A place that a new version took out claims nothing.
  it.fails('means nothing when a second place claims the id, unless that one is gone from the pack', async () => {
    entry('location', 'lychgate', 'The Lychgate', {});
    world.tables.library_entry_secrets.push({ id: 'pack-fen-location-lychgate', pack_id: 'pack-fen', data: { replaces: ['old-porch'], gmOnly: ['replaces'] } });
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
    rowOf('location', 'lychgate').removed = true;
    expect(await moveOn()).toEqual(['Crypt', 'The Mill']);
  });

  // Purpose: a party stands in the porch. While the patch takes the porch out, every way of it is there; once the patch means another place, the way that is off is left out again.
  it.fails('does not switch off the place the party stands in', async () => {
    standIn('porch');
    expect(await moveOn()).toEqual(['Fen Road', 'The Mill']);
    entry('location', 'old-porch', 'The Lychgate', {});
    expect(await moveOn()).toEqual(['Fen Road']);
  });

  // Purpose: Move on is the slowest tap. It asks who has an old id only when a patch that takes entries out names one of a place or a way in hand, and only for that kind.
  it.fails('is the only thing that makes Move on read more', async () => {
    const who = watchWho();
    await moveOn();
    expect(who.kinds).toEqual([['location']]);
    who.kinds.length = 0;
    const patch = rowOf('patch', 'no-old-porch').data as Record<string, unknown>;
    // By the id the porch has now; by an old id that no place in hand had; and a patch that takes nothing out.
    patch.match = { kind: 'location', ids: ['porch'] };
    expect(await moveOn()).toEqual(['Crypt', 'The Mill']);
    patch.match = { kind: 'location', ids: ['old-nave'] };
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
    delete patch.option;
    Object.assign(patch, { match: { kind: 'location', ids: ['old-porch'] }, change: { blurb: 'Wet.' } });
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
    expect(who.kinds).toEqual([]);
    who.stop();
  });
});

describe('a patch that takes a way out by an old id', () => {
  beforeEach(() => {
    takeOut('route', 'old-stair');
  });

  // Purpose: the same for a way, in Move on and in Hidden here. An old id belongs to its kind: a place with that id has no say.
  it.fails('means the way that still has the id, not the renamed one', async () => {
    entry('location', 'old-stair', 'The Old Stair', {});
    expect(await moveOn()).toEqual(['Porch', 'The Mill']);
    expect(await hiddenHere()).toEqual([]);
    way('old-stair', 'mill', 'crypt');
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
    expect(await hiddenHere()).toEqual(['Crypt']);
  });

  // Purpose: when who has the id can't be read, the lists say so: a way is neither offered nor dropped on a guess.
  it.fails('leaves the lists unread when who has the id can’t be read', async () => {
    const who = watchWho(true);
    expect(await moveOn()).toBe('unread');
    expect(await hiddenHere()).toBe('unread');
    who.stop();
  });
});
