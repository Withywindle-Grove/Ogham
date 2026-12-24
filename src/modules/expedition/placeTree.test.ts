// The packs' places as the picker reads them (M8b slice 0, pull request 2; ⚑ 10 names). Invented places only.
// What it checks: the words for a place (type in words, "Hex" with its map number, the parent when name and type
// both match, the map number only when the parent matches too); the tree (roots, children with hexes by map number,
// parents, ancestors); search by name or map number with starts-with first and a cap; Near here (own places, then
// neighbours); the packs' counts; and which places are never a row to pick (p2p-2: an Area or a Region that holds
// Locations), with every other place left as it was.
import { describe, expect, it } from 'vitest';
import { ancestorsOf, byMapNumber, childrenOf, countUnder, holdersOfLocations, inPlaceOrder, isArea, isLocation, keyedName, nearHere, packsWithPlaces, pickablePlaces, PLACE_TYPES, placeOf, placesInside, placeTypeOf, rootsOf, searchPlaces, typeWord, wordsFor, type PackPlace } from './placeTree.ts';
import { PLACE_TYPE_CASES } from '../../testing/placeTypeCases.ts';

const fen = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-fen',
  packName: 'Fen Marches',
  packKind: 'homebrew',
  entryId,
  name,
  type,
  parentId,
  key: null,
  hex: null,
  settlement: false,
  terrain: null,
  ...extra,
});

const PLACES: PackPlace[] = [
  fen('region', 'The Long Fen', 'region', null),
  fen('hex-0413', 'Saltreach and the Eel Weirs', 'location', 'region', { key: '0413', hex: '0413' }),
  fen('hex-0412', 'Heron Isle', 'location', 'region', { key: '0412', hex: '0412' }),
  fen('heron-site', 'Heron Isle', 'area', 'hex-0412'),
  fen('chapel', 'The Sunken Chapel', 'area', 'hex-0412'),
  fen('reed-road', 'Along the Reed Road', 'area', 'hex-0412'),
  fen('saltreach', 'Saltreach', 'area', 'hex-0413', { settlement: true }),
  fen('fish-salt', 'Fish Market', 'building', 'saltreach'),
  fen('ford', "Marlow's Ford", 'area', 'hex-0413'),
  fen('fish-ford', 'Fish Market', 'building', 'ford'),
  fen('fish-ford-2', 'Fish Market', 'building', 'ford', { key: '7' }),
  { ...fen('stair', "The Fishers' Stair", 'room', null), packId: 'pack-abbey', packName: 'The Drowned Abbey', packKind: 'adventure' },
];

describe('the words for a place (⚑ 10)', () => {
  it('is the name with its type; a hex says Hex and its map number', () => {
    expect(wordsFor(PLACES, PLACES[0]!)).toBe('The Long Fen (Region)');
    expect(wordsFor(PLACES, PLACES[2]!)).toBe('Heron Isle (Hex), 0412');
    expect(typeWord({ type: 'building', hex: null })).toBe('Building');
    expect(typeWord({ type: 'odd', hex: null })).toBe('Place');
  });

  // Purpose (p2p-3, 2026-11-18; #1000's review): one rule for a keyed name, shared by the place page and Move on: the
  // key, a full stop, the name; never doubled; a key with letters works the same; a name that is only its key, and a
  // name with no key, stay as they are.
  it('keys a name as "1. The Jetty", once', () => {
    expect(keyedName('1', 'The Jetty')).toBe('1. The Jetty');
    expect(keyedName('1', '1 The Jetty')).toBe('1. The Jetty');
    expect(keyedName('1', '1. The Jetty')).toBe('1. The Jetty');
    expect(keyedName('A2', 'The Vault')).toBe('A2. The Vault');
    expect(keyedName('A2', 'A2 The Vault')).toBe('A2. The Vault');
    expect(keyedName('3', '3')).toBe('3');
    expect(keyedName('1', '10 The Mud')).toBe('1. 10 The Mud');
    expect(keyedName(null, 'The Anchorage')).toBe('The Anchorage');
    expect(keyedName('', 'The Anchorage')).toBe('The Anchorage');
  });

  // Purpose (p2p-1, 2026-11-18; lb-18): on screen an `area` reads "Area" and a `location` reads "Location", a Region stays
  // a Region, and the words a place picker shows carry the new word.
  it('reads an area as an Area and a location as a Location', () => {
    expect(typeWord({ type: 'area', hex: null })).toBe('Area');
    expect(typeWord({ type: 'location', hex: null })).toBe('Location');
    expect(typeWord({ type: 'region', hex: null })).toBe('Region');
    expect(wordsFor(PLACES, { ...PLACES[0]!, type: 'area', name: 'The Drowned Harbour' })).toBe('The Drowned Harbour (Area)');
  });

  it('two places of one name but different types are told apart by the type alone', () => {
    expect(wordsFor(PLACES, PLACES[3]!)).toBe('Heron Isle (Area)');
  });

  it('the parent follows when name and type both match; the map number only when the parent matches too', () => {
    expect(wordsFor(PLACES, PLACES[7]!)).toBe('Fish Market (Building), in Saltreach');
    expect(wordsFor(PLACES, PLACES[9]!)).toBe("Fish Market (Building), in Marlow's Ford");
    expect(wordsFor(PLACES, PLACES[10]!)).toBe("Fish Market (Building), in Marlow's Ford, 7");
  });
});

describe('the tree', () => {
  it('roots are the places with no parent in their pack; children are by number, then by name, hexes by map number last', () => {
    expect(rootsOf(PLACES, 'pack-fen').map((p) => p.entryId)).toEqual(['region']);
    expect(rootsOf(PLACES, 'pack-abbey').map((p) => p.entryId)).toEqual(['stair']);
    expect(childrenOf(PLACES, PLACES[0]!).map((p) => p.key)).toEqual(['0412', '0413']);
    expect(childrenOf(PLACES, PLACES[2]!).map((p) => p.entryId)).toEqual(['reed-road', 'heron-site', 'chapel']);
    expect(countUnder(PLACES, PLACES[2]!)).toBe(3);
  });

  // The older order (Q1, F1 a, 2026-11-25; `byMapNumber`, the players' ways alone today): the ones with no map number
  // first, then the rest by number as numbers; 0 is a number; a number with a letter sorts after its number; a shared
  // number keeps the order given. Every other list of places is by number, then by name (`inPlaceOrder`, #821).
  describe('the Locations\' order (Q1)', () => {
    const loc = (entryId: string, key: string | null, parentId = 'harbour') => fen(entryId, `The ${entryId}`, 'location', parentId, { key });
    const HARBOUR: PackPlace[] = [
      fen('harbour', 'The Drowned Harbour', 'area', null),
      loc('shed', '10'),
      loc('wreck', '2'),
      loc('anchorage', null),
      loc('breakwater', '0'),
      loc('cove', '4a'),
      loc('jetty', '1'),
      loc('steps', ''),
      loc('quay', '4'),
      loc('pier', '5'),
      loc('twin', '2'),
      fen('cellar', 'The Cellar', 'room', 'harbour'),
      fen('hex-0102', 'Reedwater', 'location', 'harbour', { key: '0102', hex: '0102' }),
      loc('far', '999'),
    ];

    // Purpose: places with no number come first in the pack's order; 0 before 1; 2 before 10; "4a" after 4 and before 5;
    // two places with one number keep the pack's order; 999 last.
    it('sorts by map number, those with none first', () => {
      expect(byMapNumber(HARBOUR.filter(isLocation), (p) => p.key).map((p) => p.entryId)).toEqual(['anchorage', 'steps', 'breakwater', 'jetty', 'wreck', 'twin', 'quay', 'cove', 'pier', 'shed', 'far']);
      expect(byMapNumber([], () => null)).toEqual([]);
      expect(byMapNumber(['b', 'a'], () => null)).toEqual(['b', 'a']);
    });

    // Purpose (#1676, #821; "numerically then alphabetically", Francis 2026-12-22): the places the party can go to are by
    // number as numbers, 0 first and 2 before 10, two with one number by name; then those with no number by name, the
    // number a name repeats at its front left out; the list given is left as it was.
    it('inPlaceOrder: by number, then name, those with no number last', () => {
      const given = [...HARBOUR.filter(isLocation), loc('ferry', '4', 'harbour')];
      const before = [...given];
      expect(inPlaceOrder(given).map((p) => p.entryId)).toEqual(['breakwater', 'jetty', 'twin', 'wreck', 'ferry', 'quay', 'cove', 'pier', 'shed', 'far', 'anchorage', 'steps']);
      expect(given).toEqual(before);
      expect(inPlaceOrder([{ key: '2', name: '2. Weir' }, { key: '2', name: 'Alder' }]).map((p) => p.name)).toEqual(['Alder', '2. Weir']);
      expect(inPlaceOrder([])).toEqual([]);
    });

    // Purpose (#1676): a place's own places are one level of its own pack's tree, a room among the Locations, its hexes
    // after the rest.
    it('placesInside: one level, every kind in one order, the hexes last', () => {
      const other = { ...loc('jetty', '1'), packId: 'pack-other' };
      const deeper = loc('steps-foot', '3', 'cellar');
      expect(placesInside([...HARBOUR, other, deeper], HARBOUR[0]!).map((p) => p.entryId)).toEqual(['breakwater', 'jetty', 'twin', 'wreck', 'quay', 'cove', 'pier', 'shed', 'far', 'anchorage', 'cellar', 'steps', 'hex-0102']);
      expect(placesInside(HARBOUR, HARBOUR[1]!)).toEqual([]);
    });

    // Purpose: "0" is a number and reads "0. Name".
    it('reads 0 as a number', () => {
      expect(keyedName('0', 'The Breakwater')).toBe('0. The Breakwater');
    });

    // Purpose (#821, #1695): the place picker's tree is by number, then by name, a room among the Locations, its hexes
    // after the rest; Near here reads the same order.
    it('orders a level of the tree: every kind by number, then by name, then hexes', () => {
      expect(childrenOf(HARBOUR, HARBOUR[0]!).map((p) => p.entryId)).toEqual(['breakwater', 'jetty', 'twin', 'wreck', 'quay', 'cove', 'pier', 'shed', 'far', 'anchorage', 'cellar', 'steps', 'hex-0102']);
      expect(nearHere(HARBOUR, HARBOUR[0]!).map((p) => p.entryId)).toEqual(childrenOf(HARBOUR, HARBOUR[0]!).map((p) => p.entryId));
      expect(nearHere(HARBOUR, HARBOUR[1]!).map((p) => p.entryId)).toEqual(['breakwater', 'jetty', 'twin', 'wreck', 'quay', 'cove', 'pier', 'far', 'anchorage', 'cellar', 'steps', 'hex-0102']);
    });

    // Purpose: a pack's roots are in the same order (Locations dropped in with no parent in the pack).
    it('orders a pack\'s roots the same way', () => {
      const roots = [loc('b', '3', 'nowhere'), loc('a', null, 'nowhere'), loc('c', '1', 'nowhere')];
      expect(rootsOf(roots, 'pack-fen').map((p) => p.entryId)).toEqual(['c', 'b', 'a']);
    });

    // Purpose: rooms are by their numbers too; search keeps best match first.
    it('orders rooms by number, and leaves search as it was', () => {
      const rooms = [fen('vault', 'Vault', 'area', null), fen('r3', 'R three', 'room', 'vault', { key: '3' }), fen('r1', 'R one', 'room', 'vault', { key: '1' })];
      expect(childrenOf(rooms, rooms[0]!).map((p) => p.entryId)).toEqual(['r1', 'r3']);
      expect(searchPlaces(HARBOUR, 'the').map((p) => p.entryId).slice(0, 3)).toEqual(['harbour', 'shed', 'wreck']);
    });
  });

  it('ancestors go up to the root, nearest first', () => {
    expect(ancestorsOf(PLACES, PLACES[7]!).map((p) => p.entryId)).toEqual(['saltreach', 'hex-0413', 'region']);
    expect(ancestorsOf(PLACES, PLACES[0]!)).toEqual([]);
  });

  it('Near here is the current place\'s own places, then its neighbours; nothing before the first place', () => {
    expect(nearHere(PLACES, PLACES[2]!).map((p) => p.entryId)).toEqual(['reed-road', 'heron-site', 'chapel', 'hex-0413']);
    expect(nearHere(PLACES, PLACES[3]!).map((p) => p.entryId)).toEqual(['reed-road', 'chapel']);
    expect(nearHere(PLACES, null)).toEqual([]);
  });

  it('the packs with places, each with its count', () => {
    expect(packsWithPlaces(PLACES)).toEqual([
      { packId: 'pack-fen', name: 'Fen Marches', kind: 'homebrew', count: 11 },
      { packId: 'pack-abbey', name: 'The Drowned Abbey', kind: 'adventure', count: 1 },
    ]);
  });
});

describe('search', () => {
  it('finds by name or map number, case-insensitive, names that start with the words first, capped', () => {
    expect(searchPlaces(PLACES, 'fish').map((p) => p.entryId)).toEqual(['fish-salt', 'fish-ford', 'fish-ford-2', 'stair']);
    expect(searchPlaces(PLACES, '0412').map((p) => p.entryId)).toEqual(['hex-0412']);
    expect(searchPlaces(PLACES, 'ISLE').map((p) => p.entryId)).toEqual(['hex-0412', 'heron-site']);
    expect(searchPlaces(PLACES, 'fish', 2)).toHaveLength(2);
    expect(searchPlaces(PLACES, '  ')).toEqual([]);
    expect(searchPlaces(PLACES, 'xyzzy')).toEqual([]);
  });

  it('900 places search in well under a second', () => {
    const many: PackPlace[] = Array.from({ length: 900 }, (_, i) => fen(`hex-${i}`, `Place ${i} of the fen`, 'location', 'region', { key: String(1000 + i), hex: String(1000 + i) }));
    const started = performance.now();
    for (let i = 0; i < 50; i += 1) searchPlaces(many, 'of the fen');
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

// Placing the party offers Locations only (p2p-2; plan scene-point-to-point B5; its ⚑ 6 ruled 2026-11-18). An invented
// adventure: an island (Region) holding a harbour (Area) of Locations, a village (an Area with no Location under it)
// and a cellar (an Area of a floor and a room, no Location).
const reed = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({ ...fen(entryId, name, type, parentId, extra), packId: 'pack-reed', packName: 'The Reed Marches', packKind: 'adventure' });
const HARBOUR: PackPlace[] = [
  reed('island', 'Saltwick Island', 'region', null),
  reed('harbour', 'The Drowned Harbour', 'area', 'island'),
  reed('anchorage', 'The Anchorage', 'location', 'harbour'),
  reed('jetty', 'The Jetty', 'location', 'harbour', { key: '1' }),
  reed('wreck', 'The Wreck', 'location', 'harbour', { key: '2' }),
  reed('hold', 'The Hold', 'room', 'wreck'),
  reed('village', 'Saltwick Village', 'area', 'island', { settlement: true }),
  reed('cellars', 'The Lantern Cellars', 'area', 'island'),
  reed('cellar-floor', 'The Upper Cellar', 'floor', 'cellars'),
  reed('cellar-room', 'The Wine Vault', 'room', 'cellar-floor'),
];
const idsOf = (list: Iterable<PackPlace>) => [...list].map((p) => p.entryId);

describe('placing the party offers Locations only (p2p-2)', () => {
  // Purpose: a Location is the pack's `area`; a hex, though the pack types it `area` too, is a Hex and not a Location.
  it('a Location is the pack’s area that is not a hex', () => {
    expect(isLocation({ type: 'location', hex: null })).toBe(true);
    expect(isLocation({ type: 'location', hex: '0412' })).toBe(false);
    expect(isLocation({ type: 'area', hex: null })).toBe(false);
    // An Area is an `area` (lb-18): `isArea` beside `isLocation`, so no caller compares the word by hand.
    expect(isArea({ type: 'area' })).toBe(true);
    expect(isArea({ type: 'location' })).toBe(false);
    expect(isLocation({ type: 'region', hex: null })).toBe(false);
  });

  // Purpose: an Area that holds Locations, and the Region above it, are never places to pick; nothing else is held back.
  it('names the Area that holds Locations and the Region above it, and nothing else', () => {
    expect(idsOf(holdersOfLocations(HARBOUR)).sort()).toEqual(['harbour', 'island']);
  });

  // Purpose: what is left to pick is every Location, and every place the ruling leaves as it was: a room inside a
  // Location, an Area with no Location under it, and a dungeon's Area with its floor and room.
  it('leaves the Locations to pick, and every place with no Locations of its own as it was', () => {
    expect(idsOf(pickablePlaces(HARBOUR))).toEqual(['anchorage', 'jetty', 'wreck', 'hold', 'village', 'cellars', 'cellar-floor', 'cellar-room']);
  });

  // Purpose: the search, read over what can be picked, never finds the Area or the Region, by name or by map number,
  // and still finds a Location by either.
  it('the search over what can be picked finds a Location and never its Area or Region', () => {
    const pickable = pickablePlaces(HARBOUR);
    expect(searchPlaces(pickable, 'drowned harbour')).toEqual([]);
    expect(searchPlaces(pickable, 'saltwick').map((p) => p.entryId)).toEqual(['village']);
    expect(searchPlaces(pickable, 'the jetty').map((p) => p.entryId)).toEqual(['jetty']);
    expect(searchPlaces(pickable, '2').map((p) => p.entryId)).toEqual(['wreck']);
  });

  // Purpose: a pack that gives no Locations (a wilderness Region of hexes with Areas in them, a place of rooms) is
  // untouched: every Region and Area in it is still a place to pick, and the list comes back as it was given.
  it('a pack with no Locations keeps every Region and Area to pick, as before', () => {
    expect(holdersOfLocations(PLACES).size).toBe(0);
    expect(pickablePlaces(PLACES)).toBe(PLACES);
  });

  // Purpose: the rule is each pack's own: a pack of Locations beside a pack without changes nothing in the other, even
  // where two packs use the same id for a place.
  it('is each pack’s own, even where two packs share an id', () => {
    const twin = { ...fen('harbour', 'Harbour Hex Country', 'region', null) };
    const both = [...PLACES, twin, ...HARBOUR];
    expect(idsOf(holdersOfLocations(both)).sort()).toEqual(['harbour', 'island']);
    expect([...holdersOfLocations(both)].every((p) => p.packId === 'pack-reed')).toBe(true);
    expect(pickablePlaces(both)).toContain(twin);
  });

  // Purpose: a pack whose places name each other as parents in a circle never hangs the app.
  it('a loop of parents in a pack ends', () => {
    const loop = [reed('a', 'Ring Quay', 'area', 'b'), reed('b', 'Ring Isle', 'region', 'a'), reed('c', 'The Ring Stair', 'location', 'a')];
    expect(idsOf(holdersOfLocations(loop)).sort()).toEqual(['a', 'b']);
  });

  // Purpose: 900 places, the size of a large region pack, are sorted into pick and not-pick fast enough to do on each
  // opening of the picker on a phone.
  it('900 places are sorted in well under a second', () => {
    const many: PackPlace[] = Array.from({ length: 900 }, (_, i) => reed(`loc-${i}`, `Location ${i}`, i % 10 === 0 ? 'area' : 'location', i % 10 === 0 ? 'island' : `loc-${i - (i % 10)}`));
    const started = performance.now();
    for (let i = 0; i < 50; i += 1) holdersOfLocations([HARBOUR[0]!, ...many]);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(holdersOfLocations([HARBOUR[0]!, ...many]).size).toBe(91);
  });
});

// Purpose: a place's type in a pack is read by the pack's format version (lb-18, E-D2), so an older pack's `site` and
// `area` come out as the screen's Area and Location, a version 4 pack's words are taken as written, and a word that is
// not a type in its version comes out empty, as an unknown word does today.
describe('a place type read by its pack version (lb-18)', () => {
  it('reads an older pack’s site as an area and its area as a location', () => {
    for (const version of [1, 2, 3]) {
      expect(placeTypeOf('site', version)).toBe('area');
      expect(placeTypeOf('area', version)).toBe('location');
    }
  });

  it('takes a version 4 pack’s area and location as written, and refuses its site', () => {
    expect(placeTypeOf('area', 4)).toBe('area');
    expect(placeTypeOf('location', 4)).toBe('location');
    expect(placeTypeOf('site', 4)).toBe('');
  });

  it('reads region, floor, room and building alike in every version', () => {
    for (const version of [1, 2, 3, 4]) {
      for (const type of ['region', 'floor', 'room', 'building']) expect(placeTypeOf(type, version)).toBe(type);
    }
  });

  it('gives empty for a word that is no type: location in an older pack, an unknown word, a missing one', () => {
    expect(placeTypeOf('location', 3)).toBe('');
    expect(placeTypeOf('cavern', 4)).toBe('');
    expect(placeTypeOf('cavern', 2)).toBe('');
    expect(placeTypeOf(undefined, 4)).toBe('');
    expect(placeTypeOf(7, 3)).toBe('');
  });

  it('lists the six new words once, and every word it gives is one of them', () => {
    expect([...PLACE_TYPES]).toEqual(['region', 'area', 'location', 'floor', 'room', 'building']);
    for (const version of [1, 2, 3, 4]) {
      for (const type of ['region', 'site', 'area', 'location', 'floor', 'room', 'building']) {
        const read = placeTypeOf(type, version);
        if (read !== '') expect(PLACE_TYPES).toContain(read);
      }
    }
  });

  // Purpose: the one table of cases the database's private.place_type and the fake database's ways-on twin are held to
  // (E-D8) is the rule this function gives, word for word and version for version.
  it.each(PLACE_TYPE_CASES)('reads $word in version $formatVersion as "$type", as the shared table says', ({ word, formatVersion, type }) => {
    expect(placeTypeOf(word, formatVersion)).toBe(type);
  });
});

describe('a place by its id, through a rename (#315 part c)', () => {
  const places = [fen('fen-mill', 'The Fen Mill', 'location', null, { replaces: ['old-mill'] }), fen('weir-house', 'The Weir House', 'location', null)];

  // Purpose: a place made in play under an id the entry had before (its `replaces`) finds the renamed entry; its own id
  // still finds it; an id nothing has or claims finds nothing; another pack's id isn't read through.
  it('finds the renamed entry by an old id it lists', () => {
    expect(placeOf(places, 'pack-fen', 'fen-mill')?.name).toBe('The Fen Mill');
    expect(placeOf(places, 'pack-fen', 'old-mill')?.name).toBe('The Fen Mill');
    expect(placeOf(places, 'pack-fen', 'lost-mill')).toBeUndefined();
    expect(placeOf(places, 'pack-other', 'old-mill')).toBeUndefined();
  });

  // Purpose: an old id two entries both claim names neither (as the pack reader refuses it).
  it('finds nothing for an old id two entries claim', () => {
    const both = [...places, fen('mill-pond', 'The Mill Pond', 'location', null, { replaces: ['old-mill'] })];
    expect(placeOf(both, 'pack-fen', 'old-mill')).toBeUndefined();
  });
});
