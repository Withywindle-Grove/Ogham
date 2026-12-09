// An Area's fields, the Area a place sits in, and the free trip into an arrival place (lb-19; ar-1, ar-1d to ar-1g;
// spec adventure-format, B1, ticket #372). Every pack, place and route is invented.
import { describe, expect, it } from 'vitest';
import { playerFacingEntry } from '../library/packFile.ts';
import { readPackFile } from '../library/packMarkdown.ts';
import { readBarrier, readRoute } from '../library/routes.ts';
import { areaOf, areaPlacesOf, arrivalTrip, methodOfArea, readArea } from './areas.ts';
import { FALLBACK_MODES, POINT_TO_POINT_ID, readMode, type Mode } from './modes.ts';
import { composePackPlace } from './placeFromPack.ts';
import { contentsHpOf, settingEntryOf, settingRefOf, type SettingEntry } from './settingEntries.ts';

// An entry of the setting named from a place, a person or a find (07 ZS-T9, G-277; EB1, #798; settingEntries.ts). Kept
// here, beside the Area readers, because a cloud builder may not start a new test file. Invented packs and entries.
describe('settingRefOf and settingEntryOf: an entry of the setting named from a place (EB1)', () => {
  const RULES = 'pack-rules';
  const ADV = 'pack-adventure';
  const PACKS = [
    { packId: RULES, refId: 'fen-rules' },
    { packId: ADV, refId: 'saltwick-island' },
  ];
  const ENTRIES: SettingEntry[] = [
    { packId: RULES, kind: 'statBlock', packEntryId: 'bog-lurker', data: {} },
    { packId: RULES, kind: 'item', packEntryId: 'iron-key', data: {} },
    { packId: RULES, kind: 'item', packEntryId: 'eel-spear', data: { replaces: ['fish-spear'] } },
    { packId: ADV, kind: 'statBlock', packEntryId: 'bog-lurker', data: {} },
    { packId: ADV, kind: 'statBlock', packEntryId: 'heron-keeper', data: {} },
  ];
  const found = (line: unknown, kind: 'statBlock' | 'item', home: string | null = ADV) => {
    const entry = settingEntryOf(settingRefOf(line, kind), PACKS, ENTRIES, home);
    return entry ? `${entry.packId}/${entry.packEntryId}` : null;
  };

  // Purpose: a contents line, a person and a treasure line are read the same way: the ref to another pack first, else
  // the same-pack id; a ref with no colon is a bare id; a ref with an empty half, or none at all, names nothing.
  it('reads a ref, then the same-pack id', () => {
    expect(settingRefOf({ statBlockRef: ' fen-rules:bog-lurker ', statBlockId: 'heron-keeper' }, 'statBlock')).toEqual({ kind: 'statBlock', id: 'bog-lurker', pack: 'fen-rules' });
    expect(settingRefOf({ statBlockId: 'heron-keeper' }, 'statBlock')).toEqual({ kind: 'statBlock', id: 'heron-keeper', pack: null });
    expect(settingRefOf({ itemRef: 'iron-key' }, 'item')).toEqual({ kind: 'item', id: 'iron-key', pack: null });
    expect(settingRefOf({ itemRef: 'fen-rules:' }, 'item')).toBeNull();
    expect(settingRefOf({ itemRef: 7 }, 'item')).toBeNull();
    expect(settingRefOf('fen-rules:iron-key', 'item')).toBeNull();
    expect(settingRefOf({ statBlockRef: 'fen-rules:bog-lurker' }, 'item')).toBeNull();
  });

  // Purpose: a contents line's statBlockRef finds the setting's stat block, not the adventure's own of the same id; its
  // same-pack statBlockId finds the adventure's own first.
  it('reads a contents line through the pack its ref names', () => {
    expect(found({ statBlockRef: 'fen-rules:bog-lurker', count: '1', hp: 9 }, 'statBlock')).toBe(`${RULES}/bog-lurker`);
    expect(found({ statBlockId: 'bog-lurker' }, 'statBlock')).toBe(`${ADV}/bog-lurker`);
  });

  // Purpose: a person's statBlockRef and a find's itemRef read the same way as a contents line's.
  it('reads a person and a find the same way', () => {
    expect(found({ id: 'mother-sedge', statBlockRef: 'fen-rules:bog-lurker' }, 'statBlock')).toBe(`${RULES}/bog-lurker`);
    expect(found({ text: 'An iron key on a cord', itemRef: 'fen-rules:iron-key' }, 'item')).toBe(`${RULES}/iron-key`);
  });

  // Purpose: a ref to a pack not attached reads as nothing (so no row shows), even where an attached pack has the id.
  it('reads a ref to a pack not attached as nothing', () => {
    expect(found({ statBlockRef: 'mire-zine:bog-lurker' }, 'statBlock')).toBeNull();
    expect(found({ itemRef: 'fen-rules:moon-bell' }, 'item')).toBeNull();
  });

  // Purpose: a bare id is looked for in the line's own pack first, then the campaign's order; an old id another entry
  // `replaces` finds that entry, as every reader of another pack's entry does (A-D12).
  it('finds a bare id in its own pack first, and an old id through replaces', () => {
    expect(found({ itemId: 'iron-key' }, 'item')).toBe(`${RULES}/iron-key`);
    expect(found({ statBlockRef: 'bog-lurker' }, 'statBlock', RULES)).toBe(`${RULES}/bog-lurker`);
    expect(found({ itemRef: 'fen-rules:fish-spear' }, 'item')).toBe(`${RULES}/eel-spear`);
    expect(found({}, 'item')).toBeNull();
  });

  // Purpose: a contents line's hp is read as a whole number from 0 (0 and 999 alike); anything else is no hp.
  it('reads a contents line’s hp as a whole number from 0', () => {
    expect(contentsHpOf({ hp: 0 })).toBe(0);
    expect(contentsHpOf({ hp: 999 })).toBe(999);
    for (const hp of [-1, 2.5, '9', null, undefined]) expect(contentsHpOf({ hp })).toBeNull();
    expect(contentsHpOf(null)).toBeNull();
  });
});

// EB1 (spec encounter-loop-b, the Solution's table; #798). Purpose: the method an Area is played by comes from its
// `mode` and the setting's modes: a dungeon Area takes the mode marked `forArea: "dungeon"`, else the first mode whose
// step is a turn, else point to point; a point-to-point Area takes the mode marked for it, else point to point; a
// settlement Area, an Area with no mode, and no Area at all take point to point, as built.
describe('methodOfArea: the method an Area is played by (EB1)', () => {
  const mode = (data: Record<string, unknown>): Mode => readMode(data)!;
  const delve = mode({ id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' } });
  const crawl = mode({ id: 'crawl', name: 'Crawling', step: { value: 1, unit: 'turn' } });
  const roam = mode({ id: 'roam', name: 'Roaming', step: { value: 1, unit: 'day' } });
  const town = mode({ id: 'town', name: 'Town', step: { value: 1, unit: 'partOfDay' } });

  it('a dungeon Area takes the mode marked for it, even when another turn mode comes first', () => {
    const marked = mode({ id: 'deep', name: 'The deep', step: { value: 1, unit: 'turn' }, forArea: 'dungeon' });
    expect(methodOfArea('dungeon', [delve, roam, marked])).toBe('deep');
  });

  it('a dungeon Area with no mark takes the first mode whose step is a turn (two turn modes, no mark: the first)', () => {
    expect(methodOfArea('dungeon', [roam, delve, crawl])).toBe('delve');
    expect(methodOfArea('dungeon', [town, crawl, delve])).toBe('crawl');
  });

  it('a dungeon Area takes the plain Dungeon where the setting has no modes, and point to point where no mode is a turn', () => {
    expect(methodOfArea('dungeon', FALLBACK_MODES)).toBe('dungeon');
    expect(methodOfArea('dungeon', [roam, town])).toBe(POINT_TO_POINT_ID);
  });

  it('a point-to-point Area takes the mode marked for it, else point to point', () => {
    const marked = mode({ id: 'sail', name: 'Sailing', step: { value: 1, unit: 'hour' }, forArea: 'pointToPoint' });
    expect(methodOfArea('pointToPoint', [delve, marked])).toBe('sail');
    expect(methodOfArea('pointToPoint', [delve, roam])).toBe(POINT_TO_POINT_ID);
  });

  it('a settlement Area, an Area with no mode and no Area take point to point', () => {
    const marked = mode({ id: 'deep', name: 'The deep', step: { value: 1, unit: 'turn' }, forArea: 'dungeon' });
    expect(methodOfArea('settlement', [marked, delve])).toBe(POINT_TO_POINT_ID);
    expect(methodOfArea(null, [marked, delve])).toBe(POINT_TO_POINT_ID);
    expect(methodOfArea(undefined, [marked])).toBe(POINT_TO_POINT_ID);
  });

  it('two modes marked for one kind: the first wins; a mark the app doesn’t know is read as no mark', () => {
    const first = mode({ id: 'first', name: 'First', step: { value: 1, unit: 'day' }, forArea: 'pointToPoint' });
    const second = mode({ id: 'second', name: 'Second', step: { value: 1, unit: 'day' }, forArea: 'pointToPoint' });
    const odd = mode({ id: 'odd', name: 'Odd', step: { value: 1, unit: 'turn' }, forArea: 'settlement' });
    expect(methodOfArea('pointToPoint', [first, second])).toBe('first');
    expect(odd.forArea).toBeUndefined();
    expect(methodOfArea('pointToPoint', [odd])).toBe(POINT_TO_POINT_ID);
  });
});

/** An invented version 4 adventure's places: three Areas, each played its own way, and their Locations. */
const MIRE = [
  { id: 'sm', name: 'The Sunken Mill', type: 'area', mode: 'dungeon', arrivalId: 'sm-sluice' },
  { id: 'sm-sluice', name: 'The Sluice Gate', key: '0', type: 'location', parentId: 'sm' },
  { id: 'sm-lower', name: 'Lower works', type: 'floor', parentId: 'sm' },
  { id: 'sm-wheel', name: 'The wheel room', key: '3', type: 'room', parentId: 'sm-lower' },
  { id: 'rw', name: 'Reedwick', type: 'area', mode: 'settlement', arrivalId: 'rw-green', settlement: { size: 'village', population: 80 } },
  { id: 'rw-green', name: 'The Green', type: 'location', parentId: 'rw' },
  { id: 'fr', name: 'The Fen Road', type: 'area', mode: 'pointToPoint' },
  { id: 'fr-stile', name: 'The Stile', type: 'location', parentId: 'fr' },
  { id: 'heath', name: 'Bare heath', type: 'location' },
];

describe('readArea: an Area and its fields', () => {
  // Purpose: in a version 4 pack each of the three modes reads through readArea, with the Area's arrival place.
  it('reads each mode and the arrival place of a version 4 Area', () => {
    expect(readArea(MIRE[0], 4)).toEqual({ mode: 'dungeon', arrivalId: 'sm-sluice' });
    expect(readArea(MIRE[4], 4)).toEqual({ mode: 'settlement', arrivalId: 'rw-green' });
    expect(readArea(MIRE[6], 4)).toEqual({ mode: 'pointToPoint', arrivalId: null });
  });

  // Purpose: a place is an Area only by its pack's version (placeTypeOf): a version 3 `site` is one, a version 3 `area`
  // is a Location, and a Location is no Area whatever it carries.
  it('reads the type by the format version, never the raw word', () => {
    expect(readArea({ id: 'old', type: 'site', mode: 'dungeon' }, 3)).toEqual({ mode: 'dungeon', arrivalId: null });
    expect(readArea({ id: 'old', type: 'area', mode: 'dungeon' }, 3)).toBeNull();
    expect(readArea({ id: 'loc', type: 'location', mode: 'dungeon', arrivalId: 'x' }, 4)).toBeNull();
    expect(readArea({ id: 'odd', type: 'site', mode: 'dungeon' }, 4)).toBeNull();
  });

  // Purpose: an Area with none of the fields, or with words the app can't read ("dungeun", a number), reads as an Area
  // with none, never a guess.
  it('gives null for a field that is absent or not readable', () => {
    expect(readArea({ id: 'plain', type: 'area' }, 4)).toEqual({ mode: null, arrivalId: null });
    expect(readArea({ id: 'typo', type: 'area', mode: 'dungeun', arrivalId: 7 }, 4)).toEqual({ mode: null, arrivalId: null });
    expect(readArea({ id: 'spaced', type: 'area', arrivalId: '  sm-sluice ' }, 4)).toEqual({ mode: null, arrivalId: 'sm-sluice' });
  });
});

describe('areaOf: the Area a place sits in', () => {
  const places = areaPlacesOf(MIRE, 4, 'mire');
  const at = (id: string) => places.find((p) => p.entryId === id)!;

  // Purpose: a room two levels under an Area sits in that Area; the Area sits in itself; a place under no Area in none.
  it('climbs the parentId chain to the nearest Area, itself included', () => {
    expect(areaOf(at('sm-wheel'), places)?.entryId).toBe('sm');
    expect(areaOf(at('sm'), places)?.entryId).toBe('sm');
    expect(areaOf(at('heath'), places)).toBeNull();
  });

  // Purpose: a loop of parentIds in a pack ends the climb rather than running forever.
  it('ends on a loop', () => {
    const loop = areaPlacesOf([{ id: 'a', type: 'room', parentId: 'b' }, { id: 'b', type: 'room', parentId: 'a' }], 4);
    expect(areaOf(loop[0]!, loop)).toBeNull();
  });

  // Purpose: a version 3 pack's `site` holds its Locations (written `area`) as an Area, as the same pack in version 4.
  it('reads a version 3 pack by its words', () => {
    const old = areaPlacesOf([{ id: 'mill', type: 'site' }, { id: 'gate', type: 'area', parentId: 'mill' }], 3);
    expect(areaOf(old[1]!, old)?.entryId).toBe('mill');
  });
});

describe("the importer keeps an Area's fields, for the GM alone", () => {
  const file = (formatVersion: number, locations: unknown[]) => JSON.stringify({ format: 'tabletop-pack', formatVersion, meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm' }, locations });

  // Purpose: a version 4 pack's Areas are kept on their place entries with mode and arrivalId as written, and the
  // reader says nothing new of them.
  it('keeps mode, arrivalId and the settlement block on the place entry as written', () => {
    const read = readPackFile('mill.pack.json', file(4, MIRE));
    if (!read.ok) throw new Error(read.message);
    const areas = read.pack.entries.filter((e) => e.kind === 'location' && readArea(e.data, read.pack.meta.formatVersion));
    expect(areas.map((e) => [e.packEntryId, e.data.mode, e.data.arrivalId ?? null])).toEqual([
      ['sm', 'dungeon', 'sm-sluice'],
      ['rw', 'settlement', 'rw-green'],
      ['fr', 'pointToPoint', null],
    ]);
    expect(areas[1]!.data.settlement).toEqual({ size: 'village', population: 80 });
    expect(read.pack.warnings).toEqual([]);
  });

  // Purpose: a version 3 pack, and a pack with none of the fields, read as today: the same entries, no note.
  it('reads a version 3 pack and a pack without the fields as today', () => {
    const old = readPackFile('old.pack.json', file(3, [{ id: 'sm', name: 'The Sunken Mill', type: 'site' }, { id: 'sm-sluice', name: 'The Sluice Gate', type: 'area', parentId: 'sm' }]));
    if (!old.ok) throw new Error(old.message);
    expect(old.pack.entries.map((e) => e.data)).toEqual([{ id: 'sm', name: 'The Sunken Mill', type: 'site' }, { id: 'sm-sluice', name: 'The Sluice Gate', type: 'area', parentId: 'sm' }]);
    expect(old.pack.warnings).toEqual([]);
    expect(readArea(old.pack.entries[0]!.data, 3)).toEqual({ mode: null, arrivalId: null });
  });

  // Purpose: a player never reads a place entry, and the campaign place made from an Area carries neither its mode nor
  // its arrival place: nothing of them reaches a player.
  it("sends a player none of an Area's fields", () => {
    expect(playerFacingEntry('location', MIRE[0])).toBe(false);
    const made = composePackPlace({ packId: 'mire', packEntryId: 'sm', name: 'The Sunken Mill', data: { ...MIRE[0], playerView: { text: 'A mill sunk to its eaves in the fen.' } } });
    if (!made.ok) throw new Error(made.message);
    expect(JSON.stringify(made.parts)).not.toMatch(/dungeon|sm-sluice|arrivalId|"mode"/);
  });
});

describe('arrivalTrip: the free trip into an arrival place (ar-1)', () => {
  // The Area "Mirefen", arrival "0. The Landing", and the Area "Saltmarsh Reach", which has no arrival place.
  const places = areaPlacesOf(
    [
      { id: 'mf', name: 'Mirefen', type: 'area', mode: 'pointToPoint', arrivalId: 'mf-landing' },
      { id: 'mf-landing', name: 'The Landing', key: '0', type: 'location', parentId: 'mf' },
      { id: 'mf-causeway', name: 'The Reed Causeway', key: '1', type: 'location', parentId: 'mf' },
      { id: 'mf-chapel', name: 'The Drowned Chapel', key: '4', type: 'location', parentId: 'mf' },
      { id: 'sr', name: 'Saltmarsh Reach', type: 'area', mode: 'pointToPoint' },
      { id: 'sr-stair', name: 'The Ferry Stair', type: 'location', parentId: 'sr' },
      { id: 'sr-shed', name: 'The Net Shed', type: 'location', parentId: 'sr' },
    ],
    4,
  );
  const route = (id: string, data: Record<string, unknown>) => readRoute(id, { travel: { value: 2, unit: 'turn' }, ...data })!;
  const trip = (id: string, data: Record<string, unknown>) => arrivalTrip(route(id, data), readBarrier(data.barrier, 'gm'), places);

  // Purpose: from "4. The Drowned Chapel" back to The Landing, the route's own time is free.
  it('is free into the arrival place from a Location of its Area', () => {
    expect(trip('chapel-landing', { from: 'mf-chapel', to: 'mf-landing' })).toEqual({ free: true, extraTurns: 0 });
  });

  // Purpose: leaving The Landing for "1. The Reed Causeway" costs the way's own time.
  it('is not free out of the arrival place', () => {
    expect(trip('landing-causeway', { from: 'mf-landing', to: 'mf-causeway' })).toEqual({ free: false, extraTurns: 0 });
  });

  // Purpose: from "The Ferry Stair", in the Area "Saltmarsh Reach", into The Landing is free too (ar-1d).
  it('is free into the arrival place from another Area', () => {
    expect(trip('stair-landing', { from: 'sr-stair', to: 'mf-landing' })).toEqual({ free: true, extraTurns: 0 });
  });

  // Purpose: a route into The Landing with an obstacle of 1 extra turn is free, and its 1 extra turn still counts (ar-1e).
  it("keeps an obstacle's extra turns", () => {
    expect(trip('chapel-landing-weir', { from: 'mf-chapel', to: 'mf-landing', barrier: { name: 'the weir', extraTurns: 1, note: 'Wade it.' } })).toEqual({ free: true, extraTurns: 1 });
  });

  // Purpose: a route into a Location of an Area with no arrivalId is not free.
  it('is not free into an Area with no arrival place', () => {
    expect(trip('stair-shed', { from: 'sr-stair', to: 'sr-shed' })).toEqual({ free: false, extraTurns: 0 });
    expect(trip('nowhere', { from: 'sr-stair', to: 'gone' })).toEqual({ free: false, extraTurns: 0 });
  });
});
