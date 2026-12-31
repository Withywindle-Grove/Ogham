// The GM's ways to the places of a part the campaign has switched off (#2086; 07 "Supplements: parts, groups and pick
// lists"): Move on and Hidden here follow the rule of the place lists (#2078). A way that is off, or that leads to a
// place that is off, is not offered; a party that stands in a place that is off keeps all its ways, and a way to a
// place the campaign has already stays. Invented pack and places; the stand-in database.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FailingRead, type FakeWorld } from '../../testing/fakeDb.ts';
import { loadHiddenHere } from './hiddenHere.ts';
import { mapKeyOf } from './mapKey.ts';
import { loadMoveOn, stepUnitHere } from './moveOnWays.ts';
import { forgetPackPlaces, loadPackPlaces } from './placePlay.ts';

let world: FakeWorld;
let campaign: string;
let expedition: string;
const db = () => world.db as unknown as Db;

const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data }, removed: false });
const way = (from: string, to: string, extra: Record<string, unknown> = {}) => entry('route', `${from}-${to}`, `${from}-${to}`, { from, to, travel: { value: 1, unit: 'turn' }, ...extra });

/** A place the campaign has: made from the pack under `entryId`. */
function made(entryId: string) {
  const owner = world.tables.campaigns.find((c) => c.id === campaign)!.gm_user_id;
  world.tables.places.push({
    id: `place-${entryId}`, campaign_id: campaign, name: entryId, description: '', version: 1, undone: false, created_by: owner, pack_id: 'pack-fen', pack_entry_id: entryId, pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-23T00:00:00Z', updated_at: '2026-12-23T00:00:00Z',
  });
}
/** Puts the party in a place of the pack. */
function standIn(entryId: string) {
  made(entryId);
  world.tables.group_places.push({ id: `visit-${entryId}`, campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: `place-${entryId}`, shown: true, created_at: '2026-12-23T00:01:00Z', undone: false, moved_on: false });
}
const choose = (choices: Record<string, string>) => {
  world.tables.campaign_packs[0]!.option_choices = choices;
};
/** The names the GM's Move on lists; "unread" when it can't be read. */
const moveOn = async () => {
  const read = await loadMoveOn(db(), campaign, expedition);
  // The far ends and the ways name the same places: none is left behind.
  if (read) expect(new Set(read.ways.map((w) => w.farEnd))).toEqual(new Set(read.farEnds.keys()));
  return read ? read.ways.map((w) => read.farEnds.get(w.farEnd)!.name).sort() : 'unread';
};
/** The routes the GM's Hidden here lists at a place; "unread" when it can't be read. */
const hiddenAt = async (entryId: string) => {
  const read = await loadHiddenHere(db(), campaign, { id: `place-${entryId}`, packId: 'pack-fen', entryId });
  return read ? read.routes.map((r) => r.label).sort() : 'unread';
};

beforeEach(async () => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Marches', version: '1', kind: 'supplement', format_version: 4, source: '', notes: '', updated_at: '2026-12-23T00:00:00Z', extra_meta: { $parts: [{ id: 'chapel', name: 'The Sunken Chapel', kind: 'adventure' }] } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Marches', option_choices: {}, overrides: {}, priority: 1 });
  entry('option', 'floods', 'The floods', { default: 'off', choices: [{ id: 'off', name: 'No' }, { id: 'on', name: 'Yes' }] });
  // The road and the mill are the fen's own; the chapel's three rooms are the adventure's.
  entry('location', 'road', 'Fen Road', {});
  entry('location', 'mill', 'The Mill', {});
  entry('location', 'jetty', 'The Jetty', {});
  entry('location', 'porch', 'Porch', { part: 'chapel' });
  entry('location', 'nave', 'Nave', { part: 'chapel' });
  entry('location', 'crypt', 'Crypt', { part: 'chapel' });
  way('road', 'mill');
  way('road', 'porch');
  way('road', 'jetty', { option: 'floods:on' });
  way('road', 'crypt', { hidden: true, part: 'chapel' });
  way('porch', 'nave', { part: 'chapel' });
  way('porch', 'crypt', { hidden: true, part: 'chapel' });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
});

describe('the ways to a switched-off part', () => {
  // Purpose: the fault itself. From a road in play, Move on offers neither the chapel's rooms, open or hidden, nor the way under an option that is off.
  it('are not in Move on, nor in Hidden here', async () => {
    standIn('road');
    expect(await moveOn()).toEqual(['The Mill']);
    expect(await hiddenAt('road')).toEqual([]);
  });

  // Purpose: each switch brings its own ways, and only those.
  it('come with their own switch', async () => {
    standIn('road');
    choose({ floods: 'on' });
    expect(await moveOn()).toEqual(['The Jetty', 'The Mill']);
    choose({ '$part:chapel': 'on' });
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
    expect(await hiddenAt('road')).toEqual(['Crypt']);
  });

  // Purpose (#2120): where two attached packs have an option of one id, with different choices, the place list and the
  // ways are the same whatever order the database gives the rows in.
  it('are the same in any order of the rows, where two packs share an option id', async () => {
    standIn('road');
    const { packs, campaign_packs, library_entries } = world.tables;
    packs.push({ ...packs.find((p) => p.id === 'pack-fen')!, id: 'pack-moor', name: 'High Moor', extra_meta: {} });
    campaign_packs.push({ ...campaign_packs[0]!, id: 'link-moor', pack_id: 'pack-moor', pack_name: 'High Moor', option_choices: { floods: 'on' }, priority: 2 });
    const floods = library_entries.find((row) => row.pack_entry_id === 'floods')!;
    library_entries.push({ ...floods, id: 'entry-option-floods-moor', pack_id: 'pack-moor' });
    entry('location', 'weir', 'The Weir', { option: 'floods:on' });
    const lists = async () => {
      forgetPackPlaces();
      const places = await loadPackPlaces(db(), campaign);
      return { off: places?.filter((p) => p.off).map((p) => p.entryId).sort(), ways: await moveOn() };
    };
    const first = await lists();
    library_entries.reverse();
    expect(await lists()).toEqual(first);
  });

  // Purpose: a place the campaign has already does not disappear from Move on when its part is switched off later, also under an older id; the rooms it never saw do.
  it('stay where they lead to a place the campaign has already', async () => {
    standIn('road');
    made('old-porch');
    world.tables.library_entries.find((row) => row.pack_entry_id === 'porch')!.data = { id: 'porch', name: 'Porch', part: 'chapel', replaces: ['old-porch'] };
    expect(await moveOn()).toEqual(['Porch', 'The Mill']);
    expect(await hiddenAt('road')).toEqual([]);
    made('crypt');
    expect(await moveOn()).toEqual(['Crypt', 'Porch', 'The Mill']);
    expect(await hiddenAt('road')).toEqual(['Crypt']);
  });

  // Purpose: what excuses a way is the part alone. By a way whose own option is off, a place the campaign has is not offered, whether its part is on or off.
  it('are not offered by a way whose own option is off, though the campaign has the place', async () => {
    standIn('road');
    way('road', 'nave', { option: 'floods:on' });
    made('nave');
    made('jetty');
    expect(await moveOn()).toEqual(['The Mill']);
    choose({ floods: 'on' });
    expect(await moveOn()).toEqual(['Nave', 'The Jetty', 'The Mill']);
  });

  // Purpose: what the pack's newest version took out (#316) is off too: a way, and a place never visited. No choice of the campaign is asked for then.
  it('are left out with a way or a place the newest version of the pack took out', async () => {
    const remove = (id: string, kind: string) => {
      world.tables.library_entries.find((row) => row.pack_entry_id === id && row.kind === kind)!.removed = true;
    };
    for (const id of ['road-porch', 'road-crypt', 'road-jetty']) remove(id, 'route');
    entry('location', 'barn', 'The Barn', {});
    way('road', 'barn');
    standIn('road');
    remove('barn', 'location');
    expect(await moveOn()).toEqual(['The Mill']);
    made('barn');
    expect(await moveOn()).toEqual(['The Barn', 'The Mill']);
    remove('road-mill', 'route');
    expect(await moveOn()).toEqual(['The Barn']);
  });

  // Purpose: the step in point to point is the unit of the ways that are offered: a way that is off has no say in it.
  it('have no say in the unit of a step', async () => {
    way('mill', 'jetty', { travel: { value: 2, unit: 'hour' } });
    way('mill', 'nave', { part: 'chapel' });
    world.tables.library_entries.find((row) => row.pack_entry_id === 'road-mill')!.data = { id: 'road-mill', from: 'road', to: 'mill', travel: { value: 1, unit: 'hour' } };
    standIn('mill');
    expect(stepUnitHere((await loadMoveOn(db(), campaign, expedition))!)).toBe('hour');
    choose({ '$part:chapel': 'on' });
    expect(stepUnitHere((await loadMoveOn(db(), campaign, expedition))!)).toBe('turn');
  });

  // Purpose: a party that stands in the chapel, switched off meanwhile, goes on: every way of its room is there. On the road the same ways are gone.
  it('are all there for a party that stands in one of its places', async () => {
    standIn('porch');
    expect(await moveOn()).toEqual(['Crypt', 'Fen Road', 'Nave']);
    expect(await hiddenAt('porch')).toEqual(['Crypt']);
    made('road');
    expect(await hiddenAt('road')).toEqual([]);
  });

  // Purpose: when what is switched on can't be read, the lists say so; they never offer a place of a part that may be off.
  it('are unread, not offered, when the campaign’s choices can’t be read', async () => {
    standIn('road');
    world.failTable('campaign_packs', 'Failed to fetch');
    expect(await moveOn()).toBe('unread');
    expect(await hiddenAt('road')).toBe('unread');
  });

  // Purpose: the same for a failed read of the pack's options, and of the places the campaign has (Hidden here).
  it('are unread when the options, or the campaign’s own places, can’t be read', async () => {
    standIn('road');
    const from = world.db.from.bind(world.db);
    const failing = (table: string, column: string, value: string) =>
      vi.spyOn(world.db, 'from').mockImplementation(((name: string) => {
        const read = from(name as never) as unknown as FailingRead;
        if (name !== table) return read;
        const within = read.in.bind(read);
        read.in = (at, values) => (at === column && values.includes(value) ? within(at, values).failing({ message: 'Failed to fetch' }) : within(at, values));
        return read;
      }) as never);
    const options = failing('library_entries', 'kind', 'option');
    expect(await moveOn()).toBe('unread');
    expect(await hiddenAt('road')).toBe('unread');
    options.mockRestore();
    const places = failing('places', 'pack_entry_id', 'crypt');
    expect(await hiddenAt('road')).toBe('unread');
    places.mockRestore();
  });
});

describe('the key of a map', () => {
  // Purpose: a tower of a switched-off part stands in a town, and the campaign has one of its rooms. The town's key names the tower and that room, and no room the campaign never saw; the tower's own key has them all.
  it('names a visited room of a switched-off part, not the rooms beside it', async () => {
    entry('location', 'town', 'Reedmouth', {});
    entry('location', 'shop', 'Eel Shop', { parentId: 'town', key: '1' });
    entry('location', 'tower', 'Off Tower', { parentId: 'town', key: '2', part: 'chapel' });
    entry('location', 'cell', 'Cell', { parentId: 'tower', key: '3', part: 'chapel' });
    entry('location', 'loft', 'Loft', { parentId: 'tower', key: '4', part: 'chapel' });
    made('cell');
    forgetPackPlaces();
    const places = (await loadPackPlaces(db(), campaign))!;
    expect(mapKeyOf(places, 'pack-fen', 'town').map((row) => row.name)).toEqual(['Eel Shop', 'Off Tower', 'Cell']);
    expect(mapKeyOf(places, 'pack-fen', 'tower').map((row) => row.name)).toEqual(['Cell', 'Loft']);
  });
});
