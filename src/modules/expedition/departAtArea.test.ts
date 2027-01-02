// Depart at an Area (EB2, ticket #799; spec encounter-loop-b, "Depart at an Area" and "The method from the Area"; page
// 69, 69-3 and 69-16, approved 2026-12-07). The pure rules the Depart sheet and its list read. Invented places only.
// What it checks, in plain words:
//   * an Area's arrival place is the Location its `arrivalId` names in its own pack; anything else gives none.
import { describe, expect, it } from 'vitest';
import type { PackPlace } from './placeTree.ts';
import { arrivalOf } from './sceneTop.ts';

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
