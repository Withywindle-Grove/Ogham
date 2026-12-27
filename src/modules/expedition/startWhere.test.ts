// Start expedition's own rules (scene-build SB2, scn-9; #1695). Invented places and modes. What it checks, in plain words:
//   * the choice the sheet starts on: the pack's mark or the GM's choice, the nearest; else Dungeon in an Area played as a
//     dungeon, Point to point in one played so, Point to point where the place has a way on, and Wilderness (#2296); a
//     settlement's ways on don't count;
//   * the sheet asks nothing where the place, or one above it, has the pack's mark, also under an override;
//   * a typed name is the campaign's place the database would find by that name;
//   * the stored mode: point to point's method for that choice, else the setting's mode for the way (a
//     mode marked for dungeons and a settlement's own first), then the setting's first;
//   * the read says "couldn't be read" where either half fails.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import type { AreaMode } from './areas.ts';
import { POINT_TO_POINT_ID, type Mode } from './modes.ts';
import type { PackPlace } from './placeTree.ts';
import { loadKnownWays, startModeOf, startWayOf, type KnownWays } from './startWhere.ts';
import type { ExploringChoice } from './exploringChoice.ts';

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
  place('weir', 'location', 'fen', { replaces: ['old-weir'] }),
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
  // Purpose (#2296): with no mark and no choice, an Area played as a dungeon is Dungeon, one played point to point is Point
  // to point, whatever the ways on; anywhere else the place's ways on decide, by the id the campaign's place was made with,
  // and Wilderness is for a place with none. The sheet asks.
  it('is the way the Area is played, else for the ways on to say, else Wilderness, and is asked', () => {
    expect(startWayOf(at('gate'), PLACES, NONE)).toEqual({ way: 'dungeon', marked: false, area: 'dungeon', settlement: false, waysOn: null });
    expect(startWayOf(at('post'), PLACES, NONE)).toEqual({ way: 'pointToPoint', marked: false, area: 'pointToPoint', settlement: false, waysOn: null });
    expect(startWayOf(at('fen'), PLACES, NONE)).toEqual({ way: 'wilderness', marked: false, area: null, settlement: false, waysOn: { packId: 'pack-fen', entryId: 'fen', placeId: null } });
    const made: KnownWays = { known: [{ id: 'made-weir', name: 'Weir', pack: { packId: 'pack-fen', entryId: 'old-weir' }, settlement: false }], choices: [] };
    expect(startWayOf(at('weir'), PLACES, made).waysOn).toEqual({ packId: 'pack-fen', entryId: 'old-weir', placeId: 'made-weir' });
  });

  // Purpose (#2296): the nearest Area decides, so a dungeon inside an Area played point to point is Dungeon.
  it('is the nearest Area’s, where one sits in another', () => {
    const nested = [...PLACES, place('vault', 'area', 'causeway', { areaMode: 'dungeon' }), place('cell', 'location', 'vault')];
    expect(startWayOf({ pack: nested.at(-1)! }, nested, NONE)).toMatchObject({ way: 'dungeon', waysOn: null });
  });

  // Purpose (Francis, 2026-12-27): in a settlement the ways on don't count, so the row starts on Wilderness; an Area the
  // pack plays point to point still does.
  it('is Wilderness in a settlement, whatever its ways on', () => {
    const town: KnownWays = { known: [{ id: 'm', name: 'Fen', pack: { packId: 'pack-fen', entryId: 'fen' }, settlement: true }, { id: 'n', name: 'Post', pack: { packId: 'pack-fen', entryId: 'post' }, settlement: true }], choices: [] };
    expect(startWayOf(at('fen'), PLACES, town)).toMatchObject({ way: 'wilderness', settlement: true, waysOn: null });
    expect(startWayOf(at('post'), PLACES, town)).toMatchObject({ way: 'pointToPoint', settlement: true, waysOn: null });
  });

  // Purpose: a mark on the place or above it is not asked again; the nearest one decides.
  it('is the nearest mark, and is not asked', () => {
    expect(startWayOf(at('jetty'), PLACES, NONE)).toMatchObject({ way: 'waterborne', marked: true });
    expect(startWayOf(at('cellar'), PLACES, NONE)).toMatchObject({ way: 'dungeon', marked: true });
  });

  // Purpose: the GM's earlier choice is what the row starts on, so Start with no tap never turns it back to the default. It
  // comes before the Area played as a dungeon or point to point, and before the ways on, which are not asked for (#2296).
  it("is the GM's earlier choice, for the place and the places inside it, before the Area's and the ways on", () => {
    expect(startWayOf(at('post'), PLACES, chose('post', 'waterborne', false))).toMatchObject({ way: 'waterborne', marked: false, waysOn: null });
    expect(startWayOf(at('gate'), PLACES, chose('fen', 'waterborne', false))).toMatchObject({ way: 'waterborne', marked: false, waysOn: null });
    expect(startWayOf(at('weir'), PLACES, chose('weir', 'wilderness', false))).toMatchObject({ way: 'wilderness', marked: false, waysOn: null });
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
    expect(startWayOf(at('post'), PLACES, other).way).toBe('pointToPoint');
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

  // Purpose: a place without a pack has its own choice, else Wilderness: it has no way on to ask for; it is always asked.
  it('has its own choice, else Wilderness', () => {
    expect(startWayOf({ placeId: 'typed' }, PLACES, ways)).toEqual({ way: 'waterborne', marked: false, area: null, settlement: false, waysOn: null });
    expect(startWayOf({ typed: 'A new shore' }, PLACES, ways)).toEqual({ way: 'wilderness', marked: false, area: null, settlement: false, waysOn: null });
    // Its pack is no longer attached: read as a typed place.
    expect(startWayOf({ placeId: 'gone' }, PLACES, ways)).toEqual({ way: 'dungeon', marked: false, area: null, settlement: false, waysOn: null });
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

  const place = (way: ExploringChoice, area: AreaMode | null, settlement = false, marked = false) => ({ way, area, settlement, marked });

  // Purpose (#2296): Point to point is the method of an Area played so, by the pack's own mode for it where one is marked,
  // in a settlement too.
  it('is point to point for that choice, by the mode the pack marks for it', () => {
    expect(startModeOf([ROAD, CRAWL], place('pointToPoint', null)).id).toBe(POINT_TO_POINT_ID);
    expect(startModeOf([ROAD, CRAWL, LINKS], place('pointToPoint', 'dungeon')).id).toBe('links');
    expect(startModeOf([CRAWL, ROAD, TOWN], place('pointToPoint', 'settlement', true)).id).toBe(POINT_TO_POINT_ID);
  });

  // Purpose (#2296): the GM's other choice wins over an Area played point to point, and is never the mode marked for point
  // to point while the setting has another; a place the pack marks is not asked, so its Area's method stands as before.
  it('is another choice’s own mode in an Area played point to point, but where the pack marks the place', () => {
    expect(startModeOf([LINKS, CRAWL, ROAD], place('dungeon', 'pointToPoint')).id).toBe('crawl');
    expect(startModeOf([LINKS], place('dungeon', 'pointToPoint')).id).toBe('links');
    expect(startModeOf([ROAD, CRAWL], place('waterborne', 'pointToPoint', false, true)).id).toBe(POINT_TO_POINT_ID);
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
  // on it, also in an Area played point to point where the GM picks Wilderness; a cellar there explored as a Dungeon does not.
  it("is the town's mode in a settlement explored as Wilderness", () => {
    expect(startModeOf([CRAWL, ROAD, TOWN], place('wilderness', 'settlement', true)).id).toBe('town');
    expect(startModeOf([CRAWL, ROAD, TOWN], place('dungeon', 'settlement', true)).id).toBe('crawl');
    expect(startModeOf([CRAWL, ROAD, TOWN], place('waterborne', 'settlement', true)).id).toBe('road');
    expect(startModeOf([CRAWL, ROAD, TOWN], place('wilderness', 'pointToPoint', true)).id).toBe('town');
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
