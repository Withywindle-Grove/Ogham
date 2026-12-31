// The GM's map key (fixes loop 3, FX3-6; ruling fx3-6; mockup december/77, frame 77-C1). Invented places only.
import { describe, expect, it } from 'vitest';
import { mapKeyOf } from './mapKey.ts';
import type { PackPlace } from './placeTree.ts';

const harbour = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-harbour',
  packName: 'The Drowned Harbour',
  packKind: 'adventure',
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

// The pack gives its places in no set order; the key is read in map-number order.
const PLACES: PackPlace[] = [
  harbour('area', 'The Drowned Harbour', 'area', null),
  harbour('lofts', 'The net lofts', 'location', 'area', { key: '5' }),
  harbour('jetty', 'The jetty', 'location', 'area', { key: '1' }),
  harbour('cave', 'The sea cave', 'location', 'area', { key: '10' }),
  harbour('wreck', '2. The wreck', 'location', 'area', { key: '2' }),
  harbour('quay', 'The quay', 'location', 'area'),
  harbour('cellar', 'The cellar', 'floor', 'lofts'),
  harbour('cellar-room', 'The tar room', 'room', 'cellar', { key: '5a' }),
  harbour('reef', 'The Outer Reef', 'area', 'area'),
  harbour('reef-1', 'The reef pool', 'location', 'reef', { key: '1' }),
  harbour('elsewhere', 'Another jetty', 'location', null, { key: '3' }),
  { ...harbour('other-pack', 'The jetty', 'location', 'area', { key: '4' }), packId: 'pack-other' },
];

describe("the GM's map key", () => {
  // Purpose: the key lists the Area's numbered places by number as numbers ("2" before "10"), each by the GM's name
  // with the number once, places the party has not explored among them (the rule knows nothing of exploring). Each line
  // knows its place, for its tap (#2387).
  it("lists the Area's numbered places in number order: its place, number and name", () => {
    expect(mapKeyOf(PLACES, 'pack-harbour', 'area')).toEqual([
      { entryId: 'jetty', number: '1', name: 'The jetty' },
      { entryId: 'wreck', number: '2', name: 'The wreck' },
      { entryId: 'lofts', number: '5', name: 'The net lofts' },
      { entryId: 'cellar-room', number: '5a', name: 'The tar room' },
      { entryId: 'cave', number: '10', name: 'The sea cave' },
    ]);
  });

  // Purpose (#1676; 97-G38): the line of the place the party is at is marked, and only it; at a place with no line of its
  // own, the nearest place up from it that has one; outside the map, none.
  it("marks the party's own line, or the nearest up from it", () => {
    const hereAt = (entryId: string) => mapKeyOf(PLACES, 'pack-harbour', 'area', PLACES.find((p) => p.entryId === entryId)!).filter((row) => row.here).map((row) => row.number);
    expect(hereAt('jetty')).toEqual(['1']);
    expect(hereAt('cellar-room')).toEqual(['5a']);
    expect(hereAt('cellar')).toEqual(['5']);
    expect(hereAt('quay')).toEqual([]);
    expect(hereAt('elsewhere')).toEqual([]);
  });

  // Purpose: a place without a number, a place in an Area inside this one (it has its own map), a place of another
  // pack and a place outside the Area are not in the key.
  it('leaves out unnumbered places, an inner Area, another pack and places outside', () => {
    const names = mapKeyOf(PLACES, 'pack-harbour', 'area').map((row) => row.name);
    expect(names).not.toContain('The quay');
    expect(names).not.toContain('The reef pool');
    expect(names).not.toContain('Another jetty');
    expect(names.filter((n) => n === 'The jetty')).toHaveLength(1);
  });

  // Purpose: with no numbered place, or a map whose place the pack doesn't hold, there is no key (an empty list).
  it('is empty with no numbered place or an unknown place', () => {
    expect(mapKeyOf(PLACES, 'pack-harbour', 'quay')).toEqual([]);
    expect(mapKeyOf(PLACES, 'pack-harbour', 'nowhere')).toEqual([]);
  });

  // Purpose: hexes carry a map number too, but they are a Region's grid, not an Area's places: never in the key.
  it('leaves out hexes', () => {
    const places = [harbour('region', 'The Long Fen', 'region', null), harbour('hex', 'Heron Isle', 'location', 'region', { key: '0412', hex: '0412' })];
    expect(mapKeyOf(places, 'pack-harbour', 'region')).toEqual([]);
  });

  // Purpose: a pack whose parents run in a ring (a mistake in the pack) still gives a key and never hangs.
  it('ends on a pack whose parents run in a ring', () => {
    const places = [harbour('a', 'Ring one', 'location', 'b', { key: '1' }), harbour('b', 'Ring two', 'location', 'a', { key: '2' })];
    expect(mapKeyOf(places, 'pack-harbour', 'a')).toEqual([{ entryId: 'b', number: '2', name: 'Ring two' }]);
  });

  // Purpose: a place named by its number alone shows the number and no name after it.
  it('keeps a place named only by its number', () => {
    const places = [harbour('area', 'The yard', 'area', null), harbour('seven', '7', 'location', 'area', { key: '7' })];
    expect(mapKeyOf(places, 'pack-harbour', 'area')).toEqual([{ entryId: 'seven', number: '7', name: '' }]);
  });
});
