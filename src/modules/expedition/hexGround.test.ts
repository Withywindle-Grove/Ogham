// The ground under the party after a move into another hex (#2808), through the app's commands against the stand-in
// database. Invented hexes, places and people.
// In plain words:
//   - Move on and Where now? into another hex store that hex's terrain on the group's travel row; a hex with none clears it.
//   - One Undo of the move puts the old terrain back.
//   - A move within the hex stores nothing, so a terrain the GM picked there by hand stays.
//   - A group with no travel row, or another group's row, is left as it is.
//   - No player reads a log line of it.
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { undoChange } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { groundEntered, type GroundEntered } from './hexGround.ts';
import { moveOn } from './placeMove.ts';
import { setPlace } from './placePlay.ts';
import type { PackPlace } from './placeTree.ts';
import { toClock } from './play.ts';

const TURN = 600;
const registry = createAppRegistry();

const spot = (entryId: string, more: Partial<PackPlace> = {}): PackPlace => ({ packId: 'fen', packName: 'Fen Rules', packKind: 'setting', entryId, name: entryId, type: 'location', parentId: null, key: null, hex: null, settlement: false, terrain: null, ...more });
const PLACES = [
  spot('reeds', { hex: '0101', terrain: 'bog' }),
  spot('hut', { parentId: 'reeds' }),
  spot('ridge', { hex: '0102', terrain: 'crag' }),
  spot('tower', { parentId: 'ridge', terrain: 'bog' }),
  spot('cellar', { parentId: 'tower' }),
  spot('waste', { hex: '0103' }),
  spot('city'),
];
const at = (entryId: string) => ({ packId: 'fen', entryId });

describe('The ground a move enters', () => {
  // Purpose: only a move into another hex changes the ground, and it is the hex's own terrain, however deep the place is in it.
  it.each([
    ['from hex to hex', 'reeds', 'ridge', { expeditionId: 'trip', terrainId: 'crag' }],
    ['deep inside another hex', 'hut', 'cellar', { expeditionId: 'trip', terrainId: 'crag' }],
    ['into a hex that names no terrain', 'reeds', 'waste', { expeditionId: 'trip', terrainId: null }],
    ['from a place in no hex', 'city', 'hut', { expeditionId: 'trip', terrainId: 'bog' }],
    ['from a place typed by hand', null, 'ridge', { expeditionId: 'trip', terrainId: 'crag' }],
    ['within one hex', 'reeds', 'hut', null],
    ['within one hex, out of a place', 'cellar', 'ridge', null],
    ['into a place in no hex', 'reeds', 'city', null],
    ['into a place the list lacks', 'reeds', 'nowhere', null],
  ])('%s', (_, from, to, ground) => {
    expect(groundEntered(PLACES, from === null ? null : at(from), at(to), 'trip')).toEqual(ground);
  });
});

describe('A move that enters another hex', () => {
  let world: FakeWorld;
  let gm: CurrentUser;
  let sam: string;
  let campaign: string;
  let trip: string;

  const travelRow = (group: number, terrain: string | null) => ({
    id: `travel-${group}`, campaign_id: campaign, expedition_id: trip, group_number: group, day: 0, total: 12, gm_per_day: null, pace: 'foot', spent: 3, forced: 0, terrain_id: terrain, route_id: 'old-road',
    pending_owed: null, pending_place_name: null, pending_place_id: null, pending_terrain_id: null, pending_route_id: null, created_by: gm.id, undone: false, version: 1, created_at: '2026-11-14T00:00:00Z',
  });
  const ground = (group = 1) => world.tables.travel_groups.find((r) => r.group_number === group)?.terrain_id;
  const moves = {
    'Move on': (entered: GroundEntered | null) =>
      runCommand(registry, world.db, gm, moveOn, { campaignId: campaign, placeId: 'place-ridge', turns: 1, seconds: TURN, clock: toClock(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!), ground: entered }),
    'Where now?': (entered: GroundEntered | null) => runCommand(registry, world.db, gm, setPlace, { campaignId: campaign, group: 1, name: '', placeId: 'place-ridge', ground: entered }),
  };
  const undoOf = (type: string) => {
    const line = world.tables.events.find((e) => e.type === type && e.target_table === 'group_places')!;
    return runCommand(registry, world.db, gm, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm.id });
  };

  beforeEach(async () => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@lantern.example', 'Priya');
    sam = world.addPerson('sam@lantern.example', 'Sam');
    campaign = world.addCampaign('The Ash Barrows', gmId);
    world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
    world.signInAs(gmId);
    const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
    if (started.error) throw new Error(started.error.message);
    trip = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
    world.tables.places.push({
      id: 'place-ridge', campaign_id: campaign, name: 'Ridge hex', description: '', version: 1, undone: false, created_by: gmId, pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-11-14T00:00:00Z', updated_at: '2026-11-14T00:00:00Z',
    });
    world.tables.travel_groups.push(travelRow(1, 'bog'), travelRow(2, 'bog'));
  });

  // Purpose: a split-off group's move is written on its own row, never on the party's.
  it('stores the ground of the group that moved', async () => {
    expect(await runCommand(registry, world.db, gm, setPlace, { campaignId: campaign, group: 2, name: '', placeId: 'place-ridge', ground: { expeditionId: trip, terrainId: 'crag' } })).toMatchObject({ ok: true });
    expect([ground(1), ground(2)]).toEqual(['bog', 'crag']);
  });

  describe.each([
    ['Move on', 'place.moveOn'],
    ['Where now?', 'place.set'],
  ] as const)('%s', (words, type) => {
    // Purpose: later checks and the next day's points read the row, so it must hold the ground the party is on; the rest
    // of the row, and another group's, is not the move's.
    it('stores the hex’s terrain on the group’s travel row, and one Undo puts the old one back', async () => {
      expect(await moves[words]({ expeditionId: trip, terrainId: 'crag' })).toMatchObject({ ok: true });
      expect(world.tables.travel_groups.find((r) => r.group_number === 1)).toMatchObject({ terrain_id: 'crag', route_id: 'old-road', spent: 3, total: 12 });
      expect(ground(2)).toBe('bog');
      expect(await undoOf(type)).toMatchObject({ ok: true });
      expect(ground()).toBe('bog');
    });

    // Purpose: a hex that names no terrain must not keep the last one's, which would give that one's table and chance.
    it('clears the terrain in a hex that names none', async () => {
      expect(await moves[words]({ expeditionId: trip, terrainId: null })).toMatchObject({ ok: true });
      expect(ground()).toBeNull();
    });

    // Purpose: a terrain the GM picked by hand for the hex they are in is not lost by a move within it, and the log gets no
    // line of a ground that did not change.
    it('leaves the terrain within one hex, and writes no line for the same terrain', async () => {
      const lines = () => world.tables.events.filter((e) => e.target_table === 'travel_groups').length;
      const before = lines();
      expect(await moves[words](null)).toMatchObject({ ok: true });
      expect(ground()).toBe('bog');
      expect(await moves[words]({ expeditionId: trip, terrainId: 'bog' })).toMatchObject({ ok: true });
      expect(lines()).toBe(before);
    });

    // Purpose: before the first day of travel there is no row; the move must go through all the same.
    it('moves a party with no travel row, and makes none', async () => {
      world.tables.travel_groups.length = 0;
      expect(await moves[words]({ expeditionId: trip, terrainId: 'crag' })).toMatchObject({ ok: true });
      expect(world.tables.travel_groups).toHaveLength(0);
    });

    // Purpose: what players may read stays as it is: the line of the new ground, and its Undo's, is the GM's alone.
    it('gives a player no line of the ground', async () => {
      await moves[words]({ expeditionId: trip, terrainId: 'crag' });
      await undoOf(type);
      const read = async () => ((await world.db.from('events').select('*').eq('campaign_id', campaign)).data ?? []).filter((e) => e.target_table === 'travel_groups').length;
      expect(await read()).toBe(2);
      world.signInAs(sam);
      expect(await read()).toBe(0);
    });
  });
});
