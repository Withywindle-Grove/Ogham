// Start expedition's own rules (scene-build SB2, scn-9; #1695). Invented places and modes. What it checks, in plain words:
//   * the way the sheet starts on is the way the place is explored now: the pack's mark or the GM's choice, the nearest;
//     else an Area played as a dungeon is Dungeon, and everything else is Wilderness;
//   * the sheet asks nothing where the place, or one above it, has the pack's mark, also under an override;
//   * a typed name is the campaign's place the database would find by that name;
//   * the stored mode: point to point's Area first, then the setting's mode for the way (a
//     mode marked for dungeons and a settlement's own first), then the setting's first;
//   * the read says "couldn't be read" where either half fails.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import type { AreaMode } from './areas.ts';
import { POINT_TO_POINT_ID, type Mode } from './modes.ts';
import type { PackPlace } from './placeTree.ts';
import { loadKnownWays, startModeOf, startWayOf, type KnownWays } from './startWhere.ts';
import type { WayOfExploring } from './wayOfExploring.ts';

const place = (entryId: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-fen',
  packName: 'The Long Fen',
  packKind: 'adventure',
  entryId,
  name: entryId,
  type,
  parentId,
  key: null,
  hex: null,
  settlement: false,
  terrain: null,
  ...extra,
});
const PLACES: PackPlace[] = [
  place('fen', 'region', null),
  place('barrow', 'area', 'fen', { areaMode: 'dungeon' }),
  place('gate', 'location', 'barrow'),
  place('causeway', 'area', 'fen', { areaMode: 'pointToPoint' }),
  place('post', 'location', 'causeway'),
  place('mere', 'area', 'fen', { exploration: 'waterborne' }),
  place('jetty', 'location', 'mere'),
  place('cellar', 'location', 'mere', { exploration: 'dungeon', replaces: ['old-cellar'] }),
];
const at = (entryId: string) => ({ pack: PLACES.find((p) => p.entryId === entryId)! });
const NONE: KnownWays = { known: [], choices: [] };
const chose = (entryId: string, way: 'dungeon' | 'wilderness' | 'waterborne', overMark: boolean): KnownWays => ({
  known: [{ id: `made-${entryId}`, name: entryId, pack: { packId: 'pack-fen', entryId }, settlement: false }],
  choices: [{ placeId: `made-${entryId}`, way, overMark }],
});

describe('the way the sheet starts on', () => {
  // Purpose: with no mark and no choice, only an Area played as a dungeon is Dungeon; the sheet asks.
  it('is Dungeon in an Area played as a dungeon, else Wilderness, and is asked', () => {
    expect(startWayOf(at('gate'), PLACES, NONE)).toEqual({ way: 'dungeon', marked: false, area: 'dungeon', settlement: false });
    expect(startWayOf(at('post'), PLACES, NONE)).toEqual({ way: 'wilderness', marked: false, area: 'pointToPoint', settlement: false });
    expect(startWayOf(at('fen'), PLACES, NONE)).toEqual({ way: 'wilderness', marked: false, area: null, settlement: false });
  });

  // Purpose: a mark on the place or above it is not asked again; the nearest one decides.
  it('is the nearest mark, and is not asked', () => {
    expect(startWayOf(at('jetty'), PLACES, NONE)).toMatchObject({ way: 'waterborne', marked: true });
    expect(startWayOf(at('cellar'), PLACES, NONE)).toMatchObject({ way: 'dungeon', marked: true });
  });

  // Purpose: the GM's earlier choice is what the row starts on, so Start with no tap never turns it back to the default.
  it("is the GM's earlier choice, for the place and the places inside it", () => {
    expect(startWayOf(at('post'), PLACES, chose('post', 'waterborne', false))).toMatchObject({ way: 'waterborne', marked: false });
    expect(startWayOf(at('gate'), PLACES, chose('fen', 'waterborne', false))).toMatchObject({ way: 'waterborne', marked: false });
  });

  // Purpose: an override of a mark stands, also under the place's id before a rename, and the sheet still does not ask.
  it('is the override of a mark, not asked', () => {
    expect(startWayOf(at('jetty'), PLACES, chose('jetty', 'dungeon', true))).toMatchObject({ way: 'dungeon', marked: true });
    expect(startWayOf(at('cellar'), PLACES, chose('old-cellar', 'waterborne', true))).toMatchObject({ way: 'waterborne', marked: true });
  });

  // Purpose: a settlement is known by its Area, by its own mark, or by the GM's word for a place without a pack.
  it('knows a settlement', () => {
    const town = [place('town', 'area', null, { areaMode: 'settlement' }), place('quay', 'location', 'town'), place('hamlet', 'location', null, { settlement: true }), place('inn', 'building', 'hamlet')];
    for (const id of ['quay', 'hamlet', 'inn']) expect(startWayOf({ pack: town.find((p) => p.entryId === id)! }, town, NONE).settlement).toBe(true);
    const safe: KnownWays = { known: [{ id: 's', name: 'Saltreach', pack: null, settlement: true }], choices: [] };
    expect(startWayOf({ typed: 'Saltreach' }, PLACES, safe).settlement).toBe(true);
    // The GM's Safe or Hostile on a pack's place counts when it is picked from the pack's list too, by an old id as well.
    const marked: KnownWays = { known: [{ id: 'm', name: 'Post', pack: { packId: 'pack-fen', entryId: 'post' }, settlement: true }, { id: 'c', name: 'Cellar', pack: { packId: 'pack-fen', entryId: 'old-cellar' }, settlement: true }], choices: [] };
    expect(startWayOf(at('post'), PLACES, marked).settlement).toBe(true);
    expect(startWayOf(at('cellar'), PLACES, marked).settlement).toBe(true);
    expect(startWayOf(at('gate'), PLACES, marked).settlement).toBe(false);
  });

  // Purpose: a choice for an entry of the same id in another pack is not this place's.
  it("takes no other pack's choice", () => {
    const other: KnownWays = { known: [{ id: 'x', name: 'post', pack: { packId: 'pack-other', entryId: 'post' }, settlement: false }], choices: [{ placeId: 'x', way: 'dungeon', overMark: false }] };
    expect(startWayOf(at('post'), PLACES, other).way).toBe('wilderness');
  });
});

describe("one of the campaign's places, or a typed name", () => {
  const ways: KnownWays = {
    known: [
      { id: 'typed', name: 'The Eel Stair', pack: null, settlement: false },
      { id: 'made', name: 'Jetty', pack: { packId: 'pack-fen', entryId: 'jetty' }, settlement: false },
      { id: 'gone', name: 'The Old Weir', pack: { packId: 'pack-gone', entryId: 'weir' }, settlement: false },
      { id: 'twin-1', name: 'Twin Oaks', pack: { packId: 'pack-fen', entryId: 'jetty' }, settlement: false },
      { id: 'twin-2', name: 'Twin Oaks', pack: { packId: 'pack-fen', entryId: 'cellar' }, settlement: false },
    ],
    choices: [
      { placeId: 'typed', way: 'waterborne', overMark: false },
      { placeId: 'gone', way: 'dungeon', overMark: false },
    ],
  };

  // Purpose: a place without a pack has its own choice, else Wilderness; it is always asked.
  it('has its own choice, else Wilderness', () => {
    expect(startWayOf({ placeId: 'typed' }, PLACES, ways)).toEqual({ way: 'waterborne', marked: false, area: null, settlement: false });
    expect(startWayOf({ typed: 'A new shore' }, PLACES, ways)).toEqual({ way: 'wilderness', marked: false, area: null, settlement: false });
    // Its pack is no longer attached: read as a typed place.
    expect(startWayOf({ placeId: 'gone' }, PLACES, ways)).toEqual({ way: 'dungeon', marked: false, area: null, settlement: false });
  });

  // Purpose: Start finds a typed name among the campaign's places, so the sheet reads that place's mark or choice too;
  // a name two pack places share finds neither.
  it('is found by its name as the database finds it', () => {
    expect(startWayOf({ typed: ' the eel stair ' }, PLACES, ways).way).toBe('waterborne');
    expect(startWayOf({ typed: 'jetty' }, PLACES, ways)).toMatchObject({ way: 'waterborne', marked: true });
    expect(startWayOf({ typed: 'Twin Oaks' }, PLACES, ways)).toMatchObject({ way: 'wilderness', marked: false });
  });
});

describe('the mode Start stores (SB2)', () => {
  const mode = (id: string, unit: string, extra: Partial<Mode> = {}) => ({ id, name: id, step: { value: 1, unit }, pace: unit === 'turn' ? 'turn' : 'day', ...extra }) as Mode;
  const TOWN = mode('town', 'partOfDay');
  const ROAD = mode('road', 'day');
  const CRAWL = mode('crawl', 'turn');
  const VAULT = mode('vault', 'turn', { forArea: 'dungeon' });
  const LINKS = mode('links', 'turn', { forArea: 'pointToPoint' });

  const place = (way: WayOfExploring, area: AreaMode | null, settlement = false) => ({ way, area, settlement });

  // Purpose (step 1): the Area's own point to point comes before the way, by the pack's own mode for it where one is marked.
  it('is point to point in an Area played so, whatever the way', () => {
    expect(startModeOf([ROAD, CRAWL], place('dungeon', 'pointToPoint')).id).toBe(POINT_TO_POINT_ID);
    expect(startModeOf([ROAD, CRAWL, LINKS], place('wilderness', 'pointToPoint')).id).toBe('links');
  });

  // Purpose (step 2): the way picks the setting's first mode of its step, past a town's way and past another step's.
  it('is the first mode stepped by turns for a Dungeon, by days for the Wilderness and Waterborne', () => {
    const modes = [TOWN, CRAWL, ROAD, mode('trek', 'day'), mode('deep', 'turn')];
    expect(startModeOf(modes, place('dungeon', null)).id).toBe('crawl');
    expect(startModeOf(modes, place('wilderness', null)).id).toBe('road');
    expect(startModeOf(modes, place('waterborne', 'settlement')).id).toBe('road');
    // The way wins over how the Area is played.
    expect(startModeOf(modes, place('wilderness', 'dungeon')).id).toBe('road');
  });

  // Purpose (step 2): the mode a pack marks for dungeons comes before the first one stepped by turns, and only for a Dungeon.
  it('is the mode marked for dungeons before the first one stepped by turns', () => {
    expect(startModeOf([CRAWL, VAULT, ROAD], place('dungeon', null)).id).toBe('vault');
    expect(startModeOf([CRAWL, VAULT, ROAD], place('wilderness', 'dungeon')).id).toBe('road');
  });

  // Purpose (step 2): today's town parts run on the setting's mode stepped by the part of the day, so a settlement starts
  // on it; a cellar there explored as a Dungeon does not, nor a settlement in an Area played point to point.
  it("is the town's mode in a settlement explored as Wilderness", () => {
    expect(startModeOf([CRAWL, ROAD, TOWN], place('wilderness', 'settlement', true)).id).toBe('town');
    expect(startModeOf([CRAWL, ROAD, TOWN], place('dungeon', 'settlement', true)).id).toBe('crawl');
    expect(startModeOf([CRAWL, ROAD, TOWN], place('waterborne', 'settlement', true)).id).toBe('road');
    expect(startModeOf([CRAWL, ROAD, TOWN], place('wilderness', 'pointToPoint', true)).id).toBe(POINT_TO_POINT_ID);
    expect(startModeOf([CRAWL, ROAD], place('wilderness', 'settlement', true)).id).toBe('road');
  });

  // Purpose (step 3): a setting with no mode of that step gives its first.
  it("is the setting's first mode where none has the step", () => {
    expect(startModeOf([TOWN, ROAD], place('dungeon', null)).id).toBe('town');
    expect(startModeOf([CRAWL], place('waterborne', null)).id).toBe('crawl');
  });
});

describe('the read as the sheet opens', () => {
  // Purpose: the GM reads each place with its pack's entry and each standing choice; one half that fails is no read.
  it("gives the campaign's places and the GM's choices, or null where either can't be read", async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.signInAs(gm);
    const made = { campaign_id: campaign, undone: false };
    world.tables.places.push({ ...made, id: 'p1', name: 'The Eel Stair', pack_id: null, pack_entry_id: null, settlement: null, safety: 'safe' }, { ...made, id: 'p2', name: 'Undone', undone: true });
    world.tables.exploration_choices.push({ ...made, id: 'c1', place_id: 'p1', way: 'dungeon', over_mark: false, updated_at: '2026-12-01T00:00:00Z' });
    expect(await loadKnownWays(world.db, campaign)).toEqual({ known: [{ id: 'p1', name: 'The Eel Stair', pack: null, settlement: true }], choices: [{ placeId: 'p1', way: 'dungeon', overMark: false }] });
    const failing = (table: string) => ({ from: (name: string) => (name === table ? answer({ data: null, error: { message: 'no' } }) : answer({ data: [], error: null })) }) as unknown as Db;
    expect(await loadKnownWays(failing('places'), campaign)).toBeNull();
    expect(await loadKnownWays(failing('exploration_choices'), campaign)).toBeNull();
  });
});

/** A query that gives `result` whatever is asked of it. */
function answer(result: unknown): unknown {
  const query: Record<string, unknown> = { then: (done: (value: unknown) => void) => done(result) };
  for (const step of ['select', 'eq', 'order']) query[step] = () => query;
  return query;
}
