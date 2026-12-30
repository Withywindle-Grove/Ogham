// Depart at an Area (EB2, ticket #799; spec encounter-loop-b, "Depart at an Area" and "The method from the Area"; page
// 69, 69-3 and 69-16, approved 2026-12-07). The pure rules the Depart sheet and its list read. Invented places only.
// What it checks, in plain words:
//   * an Area's arrival place is the Location its `arrivalId` names in its own pack; anything else gives none;
//   * a search finds an Area by its own name only where it names an arrival place, with that place.
import { describe, expect, it } from 'vitest';
import type { PackPlace } from './placeTree.ts';
import { arrivalAreasFound, arrivalOf } from './sceneTop.ts';

const place = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}, packId = 'pack-isle'): PackPlace => ({
  packId,
  packName: 'Saltwick Isle',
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

const MILL = place('mill', 'The Sunken Mill', 'area', 'isle', { areaMode: 'dungeon', arrivalId: 'arrival' });
const PLACES: PackPlace[] = [
  place('isle', 'Saltwick Island', 'region', null),
  MILL,
  place('arrival', 'Arrival', 'location', 'mill', { key: '0' }),
  place('rooms', 'The Miller’s Rooms', 'location', 'mill', { key: '3' }),
  place('loft', 'The Grain Loft', 'location', 'rooms', { key: '4' }),
  place('fen', 'Fenwick Hole', 'area', 'isle', { areaMode: null, arrivalId: null }),
  place('ford', 'The Ford', 'location', 'fen'),
  place('beach', 'The Shingle Beach', 'area', 'isle', { areaMode: 'pointToPoint', arrivalId: 'no-such-place' }),
  place('landing', 'The Landing', 'location', 'beach'),
  place('town', 'Port Saltwick', 'area', 'isle', { areaMode: 'settlement', arrivalId: 'quay' }),
  place('quay', 'The Quay', 'location', 'town'),
  place('marsh', 'Mill Marsh', 'area', 'isle', { areaMode: null, arrivalId: 'marsh-room' }),
  place('marsh-room', 'A room', 'room', 'marsh'),
  place('lone', 'The Lone Stone', 'location', null),
];
const at = (entryId: string) => PLACES.find((p) => p.entryId === entryId)!;

describe("an Area's arrival place (EB2, 69-3 A)", () => {
  // Purpose: Arrive leads only to a Location of the Area's own pack that its `arrivalId` names, so the button never leads nowhere.
  it('is the Location its arrivalId names, and nothing for a missing place, a place that is no Location, or no Area', () => {
    expect(arrivalOf(PLACES, MILL)?.entryId).toBe('arrival');
    expect(arrivalOf(PLACES, at('fen'))).toBeNull();
    expect(arrivalOf(PLACES, at('beach'))).toBeNull();
    expect(arrivalOf(PLACES, at('marsh'))).toBeNull();
    expect(arrivalOf(PLACES, at('rooms'))).toBeNull();
    // An arrival place of the same id in another pack is not this Area's.
    const other = [...PLACES.filter((p) => p.entryId !== 'arrival'), place('arrival', 'Arrival', 'location', null, {}, 'pack-other')];
    expect(arrivalOf(other, MILL)).toBeNull();
  });
});

describe("a search for an Area's name (EB2, 69-3 B)", () => {
  // Purpose: typing an Area's name finds that Area with its arrival place, and never an Area that names none.
  it('finds an Area that names an arrival place, with that place, and no other Area', () => {
    expect(arrivalAreasFound(PLACES, 'mill').map((f) => [f.area.name, f.arrival.name])).toEqual([['The Sunken Mill', 'Arrival']]);
    expect(arrivalAreasFound(PLACES, 'fenwick')).toEqual([]);
    expect(arrivalAreasFound(PLACES, 'port').map((f) => f.arrival.name)).toEqual(['The Quay']);
    expect(arrivalAreasFound(PLACES, '  ')).toEqual([]);
  });

  // Purpose: a name that starts with the words comes before one that holds them, as the search's other rows do.
  it('lists the Areas in the search order', () => {
    const more = [...PLACES, place('old', 'Old Mill Pond', 'area', 'isle', { arrivalId: 'pond' }), place('pond', 'The Pond', 'location', 'old')];
    expect(arrivalAreasFound(more, 'old').map((f) => f.area.name)).toEqual(['Old Mill Pond']);
    expect(arrivalAreasFound(more, 'mill').map((f) => f.area.name)).toEqual(['The Sunken Mill', 'Old Mill Pond']);
  });
});
