// A pack's maps (dec-7 piece 5m-1; 07 Adventure packs §9): what the importer keeps and what the checker says.
// Invented packs only.
import { describe, expect, it } from 'vitest';
import { packFile } from './exportPack.ts';
import { PLAYER_FACING, playerFacingEntry, readPackJson } from './packFile.ts';
import { mapEntries, mapsForPlace, readPackMaps, readStoredMap, readStoredMapKeys } from './packMaps.ts';

const PLACES = [
  { id: 'bh-harbour', name: 'Brackwater harbour', type: 'area' },
  { id: 'bh-quay', name: 'The salt quay', type: 'location', parentId: 'bh-harbour' },
];
const MAP = {
  id: 'bh-map-harbour', file: 'maps/bh-harbour.webp', type: 'map', title: 'Brackwater harbour', alt: 'A harbour plan with nine moorings',
  visibility: 'revealable', playerVersionId: null, locationIds: ['bh-harbour', 'bh-quay'], keys: [{ n: 1, x: 25, y: 50, label: 'The salt quay', players: true }], source: 'p. 12',
};
const pack = (images: unknown, locations: unknown = PLACES) => ({ format: 'tabletop-pack', formatVersion: 4, meta: { name: 'Brackwater', version: '0.1', kind: 'adventure' }, locations, images });

describe('reading a pack’s maps', () => {
  // Purpose: a well-formed map is read whole: file, title, alt, its places and its page.
  it('reads a map’s file, title, alt, places and source', () => {
    expect(readPackMaps(pack([MAP]))).toEqual({
      maps: [{ id: 'bh-map-harbour', file: 'maps/bh-harbour.webp', title: 'Brackwater harbour', alt: 'A harbour plan with nine moorings', locationIds: ['bh-harbour', 'bh-quay'], source: 'p. 12' }],
      notes: [],
    });
  });

  // Purpose: alt is required (07 §9), so a map without one is skipped and the checker says why.
  it('skips a map with no alt, and says alt is required', () => {
    const read = readPackMaps(pack([{ ...MAP, alt: '  ' }]));
    expect(read.maps).toEqual([]);
    expect(read.notes).toEqual([`images: "bh-map-harbour" has no alt (words for someone who can't see the picture); alt is required, so it was skipped.`]);
  });

  // Purpose: a type the format doesn't know, or none, is skipped and said, naming the five it knows.
  it('skips an unknown or missing type, naming the types it knows', () => {
    const read = readPackMaps(pack([{ ...MAP, type: 'chart' }, { ...MAP, id: 'bh-map-two', type: undefined }]));
    expect(read.maps).toEqual([]);
    expect(read.notes).toEqual([
      `images: "bh-map-harbour": type "chart" isn't one the app knows (map, handout, art, crop or sheet); skipped.`,
      `images: "bh-map-two" has no type (map, handout, art, crop or sheet); skipped.`,
    ]);
  });

  // Purpose: a place a map names must be one of the pack's places; the map is still kept, and the line says which.
  it('says when a named place isn’t one of the pack’s places, and keeps the map', () => {
    const read = readPackMaps(pack([{ ...MAP, locationIds: ['bh-quay', 'bh-lighthouse'] }]));
    expect(read.maps.map((m) => m.locationIds)).toEqual([['bh-quay', 'bh-lighthouse']]);
    expect(read.notes).toEqual([`images: "bh-map-harbour" names place "bh-lighthouse", which isn't one of this pack's places.`]);
  });

  // Purpose: a map tied to no place is kept, but the checker says no place will offer it.
  it('says when a map names no place', () => {
    expect(readPackMaps(pack([{ ...MAP, locationIds: [] }])).notes).toEqual([`images: "bh-map-harbour" names no place (locationIds), so no place offers it.`]);
    expect(readPackMaps(pack([{ ...MAP, locationIds: 'bh-quay' }])).notes).toEqual([`images: "bh-map-harbour": locationIds should be a list of the pack's place ids; it belongs to no place.`]);
  });

  // Purpose: a map without a file can't be asked for, so it's skipped; one without a title shows its id.
  it('skips a map with no file, and names one with no title by its id', () => {
    expect(readPackMaps(pack([{ ...MAP, file: '' }]))).toEqual({ maps: [], notes: [`images: "bh-map-harbour" has no file (the picture's file name); skipped.`] });
    const untitled = readPackMaps(pack([{ ...MAP, title: undefined }]));
    expect(untitled.maps[0]?.title).toBe('bh-map-harbour');
    expect(untitled.notes).toEqual([`images: "bh-map-harbour" has no title; the GM sees its id.`]);
  });

  // Purpose: handouts, art and crops are valid in the format but not read yet: left out, said once with counts.
  it('leaves handouts, art and crops out in one line', () => {
    const read = readPackMaps(pack([MAP, { ...MAP, id: 'bh-art-1', type: 'art' }, { ...MAP, id: 'bh-art-2', type: 'art' }, { ...MAP, id: 'bh-crop-1', type: 'crop' }]));
    expect(read.maps.map((m) => m.id)).toEqual(['bh-map-harbour']);
    expect(read.notes).toEqual(["images: 2 art, 1 crop left out; the app reads maps, and the pictures a creature, a person or a place's text names, only so far."]);
  });

  // Purpose (#2046): a map that a level names as one of its two pictures is in use there, so it isn't noted as a map
  // that no place offers; one that nothing names still is.
  it('doesn’t ask a level’s picture for its places', () => {
    const level = { id: 'bh-cellar', name: 'The cellar', type: 'floor', vtt: { gmPicture: { image: 'bh-labels', grid: [0, 0, 100, 100] }, playersPicture: { image: 'bh-blank', grid: [0, 0, 100, 100] } } };
    const maps = ['bh-labels', 'bh-blank', 'bh-spare'].map((id) => ({ ...MAP, id, locationIds: [] }));
    const read = readPackMaps({ ...pack(maps), locations: [level] });
    expect(read.maps.map((m) => m.id)).toEqual(['bh-labels', 'bh-blank', 'bh-spare']);
    expect(read.notes).toEqual(['images: "bh-spare" names no place (locationIds), so no place offers it.']);
  });

  // Purpose: odd entries never throw: a non-list, a non-entry, a bad id and a repeat are each skipped and said.
  it('reads odd input without throwing', () => {
    expect(readPackMaps(pack('maps'))).toEqual({ maps: [], notes: ['images: should be a list of pictures, each { id, file, type, title, alt, locationIds }; none was read.'] });
    const read = readPackMaps(pack([7, { ...MAP, id: '' }, { ...MAP, id: 'Bad Id' }, MAP, MAP]));
    expect(read.maps).toHaveLength(1);
    expect(read.notes).toEqual([
      `images: entry 1 isn't a picture; skipped.`,
      'images: entry 2 has no id; skipped.',
      `images: "Bad Id" isn't a valid id (lowercase letters, digits and dashes); skipped.`,
      'images: entry 5 repeats "bh-map-harbour"; skipped (the first is kept).',
    ]);
    expect(readPackMaps(null)).toEqual({ maps: [], notes: [] });
  });

  // Purpose: the maps that belong to a place are found by its id in the pack.
  it('finds the maps for a place', () => {
    const { maps } = readPackMaps(pack([MAP, { ...MAP, id: 'bh-map-quay', locationIds: ['bh-quay'] }]));
    expect(mapsForPlace(maps, 'bh-quay').map((m) => m.id)).toEqual(['bh-map-harbour', 'bh-map-quay']);
    expect(mapsForPlace(maps, 'bh-harbour').map((m) => m.id)).toEqual(['bh-map-harbour']);
  });
});

// Where a place's number stands on the picture (#2389; mbm-1; 07 §9 `pins`).
describe('a map’s pins', () => {
  const PINS = [
    { locationId: 'bh-harbour', x: 0, y: 100 },
    { locationId: 'bh-quay', x: 26.25, y: 37.5 },
  ];
  const pinned = (pins: unknown, extra: Record<string, unknown> = {}) => pack([{ ...MAP, ...extra, pins }]);

  // Purpose: pins are read whole with the map, and again from the stored entry on the GM's device.
  it('reads each place’s point, at import and from the stored map', () => {
    expect(readPackMaps(pinned(PINS))).toMatchObject({ maps: [{ pins: PINS }], notes: [] });
    expect(readStoredMap(mapEntries(pinned(PINS)).entries[0]!).pins).toEqual(PINS);
    expect(readStoredMap(mapEntries(pack([MAP])).entries[0]!)).not.toHaveProperty('pins');
  });

  // Purpose (hard rule 5): a pin names a place, so the importer always files `pins` with the map's hidden fields, whatever
  // the pack says and also when it can't read them; the pack's own list and the keys' keep their places.
  it.each([
    ['nothing hidden', PINS, {}, ['pins']],
    ['a hidden key too', PINS, { keys: [{ n: 1, x: 1, y: 1, label: 'A cellar', players: false }] }, ['keys', 'pins']],
    ['a list of the pack’s own', PINS, { gmOnly: ['source', 'pins'] }, ['source', 'pins']],
    ['pins that are no list', 'bh-quay at 3, 4', {}, ['pins']],
  ])('files the pins as hidden: %s', (_, pins, extra, hidden) => {
    expect(mapEntries(pinned(pins, extra)).entries[0]!.data.gmOnly).toEqual(hidden);
  });

  // Purpose: each fault is named and its pin left out; of two pins of one place the first is kept.
  it('names each pin it leaves out', () => {
    const read = readPackMaps(
      pinned([PINS[1], 7, { x: 1, y: 2 }, { locationId: 'bh-quay', x: '1', y: 2 }, { locationId: 'bh-lighthouse', x: 1, y: 2 }, { locationId: 'bh-harbour', x: 101, y: 2 }, { locationId: 'bh-quay', x: 1, y: 2 }]),
    );
    expect(read.maps[0]!.pins).toEqual([PINS[1]]);
    expect(read.notes).toEqual([
      `images: "bh-map-harbour", pin 2 isn't a pin { locationId, x, y }; skipped.`,
      `images: "bh-map-harbour", pin 3 isn't a pin { locationId, x, y }; skipped.`,
      `images: "bh-map-harbour", pin 4 ("bh-quay") has an x or y that isn't a number; skipped.`,
      `images: "bh-map-harbour", pin 5 names place "bh-lighthouse", which isn't one of this pack's places; skipped.`,
      `images: "bh-map-harbour", pin 6 ("bh-harbour") has x 101 and y 2; each is a percentage of the picture, 0 to 100, so it sits off the picture; skipped.`,
      `images: "bh-map-harbour", pin 7 names place "bh-quay" again; skipped (the first is kept).`,
    ]);
    expect(readPackMaps(pinned({ 'bh-quay': [1, 2] })).notes).toEqual([`images: "bh-map-harbour": pins should be a list, each { locationId, x, y }; none was read.`]);
  });
});

describe('importing a pack’s maps', () => {
  // Purpose: the importer keeps each map as an entry of kind `map`, named by its title, with what the pack said of it.
  it('keeps each map as a `map` entry, with the pack’s other fields as written', () => {
    const read = readPackJson(JSON.stringify(pack([MAP, { ...MAP, id: 'bh-art-1', type: 'art' }])));
    if (!read.ok) throw new Error(read.message);
    const maps = read.pack.entries.filter((e) => e.kind === 'map');
    const asWritten: Record<string, unknown> = { ...MAP };
    delete asWritten.id;
    expect(maps).toEqual([{ kind: 'map', packEntryId: 'bh-map-harbour', name: 'Brackwater harbour', data: asWritten }]);
    expect(read.pack.counts.map).toBe(1);
    expect(read.pack.warnings).toEqual(["images: 1 art left out; the app reads maps, and the pictures a creature, a person or a place's text names, only so far."]);
    expect(read.pack.warnings.join(' ')).not.toContain(`"images" isn't a part`);
    expect(readStoredMap(maps[0]!)).toMatchObject({ file: 'maps/bh-harbour.webp', alt: MAP.alt, locationIds: ['bh-harbour', 'bh-quay'] });
  });

  // Purpose: hidden means hidden: a map entry is the GM's alone, never a player-facing kind.
  it('is never player-facing', () => {
    expect(PLAYER_FACING).not.toContain('map');
    expect(playerFacingEntry('map', mapEntries(pack([MAP])).entries[0]!.data)).toBe(false);
  });

  // Purpose: exporting the pack writes its maps back under `images`, as they were read, with no name added.
  it('exports maps back as `images`', () => {
    const { entries } = mapEntries(pack([MAP]));
    const { file } = packFile({ name: 'Brackwater', version: '0.1', kind: 'adventure' }, entries);
    expect(file.images).toEqual([MAP]);
  });

  // Purpose: a stored entry with odd data reads back without throwing, its name standing in for a missing title.
  it('reads a stored map with odd data', () => {
    expect(readStoredMap({ packEntryId: 'bh-map-x', name: 'Harbour', data: null })).toEqual({ id: 'bh-map-x', file: '', title: 'Harbour', alt: '', locationIds: [], source: '' });
  });
});

// A map's keys as data (F15, sp-16; docs/specs/supplement-format.md, the pack reader's `images[].keys` bullet; #312):
// `keys: [{ n, x, y, label, players }]`. A key players may not see is filed with the map's hidden fields, so the
// database's split as built keeps it apart (A-3 A); a map entry is the GM's whole anyway. Invented maps only.
describe('a map’s keys', () => {
  const KEYS = [
    { n: 1, x: 12, y: 30, label: 'The salt quay', players: true },
    { n: 2, x: 48, y: 22, label: 'The net sheds', players: true },
    { n: 3, x: 80, y: 64, label: 'The smugglers’ cellar', players: false },
  ];
  const keyed = (keys: unknown, extra: Record<string, unknown> = {}) => ({ ...MAP, ...extra, keys });
  /** The GM's read of a stored entry: the readable part with the hidden part laid over it, as the database's split leaves them. */
  const asTheGm = (data: Record<string, unknown>) => {
    const hidden = Array.isArray(data.gmOnly) ? data.gmOnly.map(String) : [];
    const visible = Object.fromEntries(Object.entries(data).filter(([k]) => !hidden.includes(k) && k !== 'gmOnly'));
    const secret = Object.fromEntries(Object.entries(data).filter(([k]) => hidden.includes(k) || k === 'gmOnly'));
    return { visible, whole: { ...visible, ...secret } };
  };

  // Purpose: an invented map with three keys, one kept from players, reads all three for the GM, in the pack's order,
  // with nothing said about them.
  it('reads all three keys for the GM, the hidden one marked', () => {
    const read = mapEntries(pack([keyed(KEYS)]));
    expect(read.notes).toEqual([]);
    const { whole } = asTheGm(read.entries[0]!.data);
    expect(readStoredMapKeys(whole)).toEqual(KEYS.map((k) => ({ ...k, n: String(k.n) })));
  });

  // Purpose: a key players may not see is filed with the map's hidden fields (the split's own gmOnly list), so it is
  // never in the part a player could be sent.
  it('files the keys with the map’s hidden fields when one is kept from players', () => {
    const data = mapEntries(pack([keyed(KEYS)])).entries[0]!.data;
    expect(data.gmOnly).toEqual(['keys']);
    expect(JSON.stringify(asTheGm(data).visible)).not.toContain('smugglers');
    // The map's own gmOnly list keeps its fields and gains `keys` once.
    expect(mapEntries(pack([keyed(KEYS, { gmOnly: ['source'] })])).entries[0]!.data.gmOnly).toEqual(['source', 'keys']);
    expect(mapEntries(pack([keyed(KEYS, { gmOnly: ['keys'] })])).entries[0]!.data.gmOnly).toEqual(['keys']);
    expect(mapEntries(pack([keyed(KEYS, { gmOnly: 'keys' })])).entries[0]!.data.gmOnly).toEqual(['keys']);
  });

  // Purpose: a map whose keys are all for players keeps them as written, with no hidden part added.
  it('adds nothing to gmOnly when every key is for players', () => {
    const data = mapEntries(pack([keyed(KEYS.slice(0, 2))])).entries[0]!.data;
    expect(data.gmOnly).toBeUndefined();
    expect(readStoredMapKeys(data).map((k) => k.label)).toEqual(['The salt quay', 'The net sheds']);
  });

  // Purpose: the checker notes a key with no `players`; it is read as the GM's (hard rule 5), so it is filed hidden.
  it('notes a key with no players, and reads it as the GM’s', () => {
    const read = mapEntries(pack([keyed([KEYS[0], { n: 2, x: 48, y: 22, label: 'The net sheds' }])]));
    expect(read.notes).toEqual([`images: "bh-map-harbour", key 2 has no players (true or false), so it is read as the GM's. Write "players": true for a key players may see.`]);
    expect(read.entries[0]!.data.gmOnly).toEqual(['keys']);
    expect(readStoredMapKeys(read.entries[0]!.data).map((k) => k.players)).toEqual([true, false]);
  });

  // Purpose: each fault in a map's keys is named, and odd keys are filed hidden too (a key the reader can't read may
  // still hold a word players must not see).
  it('names each fault in the keys', () => {
    expect(readPackMaps(pack([keyed('1, 2, 3')])).notes).toEqual([`images: "bh-map-harbour": keys should be a list, each { n, x, y, label, players }; none was read.`]);
    expect(mapEntries(pack([keyed('1, 2, 3')])).entries[0]!.data.gmOnly).toEqual(['keys']);
    expect(readPackMaps(pack([keyed([7, { x: 1, y: 2, label: 'A well', players: true }, { n: 3, x: 'left', y: 2, label: 'A gate', players: true }, { n: 4, x: 1, y: 2, label: ' ', players: true }, { n: 5, x: 1, y: 2, label: 'A boat', players: 'yes' }])])).notes).toEqual([
      `images: "bh-map-harbour", key 1 isn't a key { n, x, y, label, players }; skipped.`,
      `images: "bh-map-harbour", key 2 has no n (the number on the map); skipped.`,
      `images: "bh-map-harbour", key 3 has an x or y that isn't a number; skipped.`,
      `images: "bh-map-harbour", key 4 has no label; skipped.`,
      `images: "bh-map-harbour", key 5 has players "yes", which isn't true or false, so it is read as the GM's.`,
    ]);
  });

  // Purpose (#312 ruled "Percentages", 2026-12-01): a key's x and y are percentages of the picture, 0 to 100; one
  // outside is kept and named, in the reader, so the import preview says it as pack:check does.
  it('names a key whose x or y is outside 0 to 100, and keeps it', () => {
    const read = mapEntries(pack([keyed([{ ...KEYS[0], x: 0, y: 100 }, { n: 2, x: 140, y: 22, label: 'The net sheds', players: true }, { n: 3, x: 50, y: -5, label: 'The weir', players: true }])]));
    expect(read.notes).toEqual([
      `images: "bh-map-harbour", key 2 has x 140 and y 22; each is a percentage of the picture, 0 to 100 (0 at the left or top), so it sits off the picture.`,
      `images: "bh-map-harbour", key 3 has x 50 and y -5; each is a percentage of the picture, 0 to 100 (0 at the left or top), so it sits off the picture.`,
    ]);
    expect(readStoredMapKeys(read.entries[0]!.data).map((k) => k.n)).toEqual(['1', '2', '3']);
  });

  // Purpose: a stored map's keys read back without throwing on odd data, skipping what isn't a key.
  it('reads stored keys from odd data', () => {
    expect(readStoredMapKeys(null)).toEqual([]);
    expect(readStoredMapKeys({ keys: 'x' })).toEqual([]);
    expect(readStoredMapKeys({ keys: [7, { n: 1, x: 1, y: 2, label: 'A well' }] })).toEqual([{ n: '1', x: 1, y: 2, label: 'A well', players: false }]);
  });

  // Purpose: exporting the pack writes the keys back as one list, as the file said them, so a re-import reads the same.
  it('exports the keys back as one list', () => {
    const { entries } = mapEntries(pack([keyed(KEYS)]));
    const { file } = packFile({ name: 'Brackwater', version: '0.1', kind: 'adventure' }, entries);
    expect((file.images as Record<string, unknown>[])[0]!.keys).toEqual(KEYS);
    expect(mapEntries(file).entries).toEqual(entries);
  });
});
