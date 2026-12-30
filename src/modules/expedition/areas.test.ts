// An Area's fields, the Area a place sits in, and a landing place left (lb-19; fx3-1; spec adventure-format, B1,
// ticket #372). Every pack, place and route is invented.
import { describe, expect, it } from 'vitest';
import { playerFacingEntry } from '../library/packFile.ts';
import { readPackFile } from '../library/packMarkdown.ts';
import { areaOf, areaPlacesOf, chainInSettlement, leftLanding, methodOfArea, readArea } from './areas.ts';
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

describe('chainInSettlement: whether a place is in a settlement (#2049)', () => {
  const at = (entryId: string, data: Record<string, unknown>) => ({ entryId, name: entryId, data });

  // Purpose: a settlement's block on the place or on one it sits in says so, an Area's mode too; a block that is no block,
  // a dungeon Area and a place in no settlement do not.
  it('reads the block up the chain, and the nearest Area’s mode', () => {
    const town = at('reedwick', { type: 'location', settlement: { size: 'village' } });
    const inn = at('inn', { type: 'location', parentId: 'reedwick' });
    expect(chainInSettlement([inn, town])).toBe(true);
    expect(chainInSettlement([town])).toBe(true);
    expect(chainInSettlement([inn, at('green', { type: 'area', mode: 'settlement' })])).toBe(true);
    expect(chainInSettlement([inn, at('mill', { type: 'area', mode: 'dungeon' })])).toBe(false);
    expect(chainInSettlement([at('heath', { type: 'location', settlement: 'village' })])).toBe(false);
    expect(chainInSettlement([])).toBe(false);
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

describe('leftLanding: no way back to a landing place (fx3-1)', () => {
  // The Area "Mirefen" lands the party at "mf-landing"; "Saltmarsh Reach" has no arrival place.
  const mirefen = readArea({ type: 'area', arrivalId: 'mf-landing' }, 4)!.arrivalId;
  const saltmarsh = readArea({ type: 'area' }, 4)!.arrivalId;

  // Purpose: once the party has stood at The Landing and moved on, it is a landing place left, and not offered again.
  it('is true for the arrival place the party has left', () => {
    expect(leftLanding('mf-landing', mirefen, new Set(['mf-landing', 'mf-causeway']))).toBe(true);
  });

  // Purpose: before the party first reaches The Landing, it is offered as it was; a left place that is not the arrival place is too.
  it('is false before the party has left the arrival place, and for any other place left', () => {
    expect(leftLanding('mf-landing', mirefen, new Set())).toBe(false);
    expect(leftLanding('mf-causeway', mirefen, new Set(['mf-causeway']))).toBe(false);
  });

  // Purpose: in an Area whose pack names no arrival place, a place the party has left is offered as it was.
  it('is false in an Area with no arrival place', () => {
    expect(leftLanding('sr-stair', saltmarsh, new Set(['sr-stair']))).toBe(false);
    expect(leftLanding('sr-stair', null, new Set(['sr-stair']))).toBe(false);
  });
});
