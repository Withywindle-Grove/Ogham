// #2389 (07 §9 `pins`): the pack checker's note on a map whose numbered places have no pin. Every name is invented (hard
// rule 2). What is wrong with a pin that is written: src/modules/library/packMaps.test.ts.
import { describe, expect, it } from 'vitest';
import { mapPinFindings } from './pack-map-pins.mjs';
import { ruledFieldFindings } from './pack-ruled-fields.mjs';

const place = (id, key, more = {}) => ({ id, name: id, type: 'location', parentId: 'nh-harbour', ...(key ? { key } : {}), ...more });
const packWith = (pins, more = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'net-harbour', name: 'Net Harbour', version: '1.0.0', kind: 'adventure' },
  locations: [{ id: 'nh-harbour', name: 'Net Harbour', type: 'area' }, place('nh-quay', '1'), place('nh-loft', 2), place('nh-shoal')],
  images: [{ id: 'nh-map', file: 'maps/nh.webp', type: 'map', title: 'Net Harbour', alt: 'A harbour', visibility: 'gm', locationIds: ['nh-harbour'], ...(pins ? { pins } : {}) }],
  ...more,
});
const notes = (file) => mapPinFindings(file).map((f) => f.text);
const HOW = 'Write "pins": [{ "locationId": "<place id>", "x": <0 to 100>, "y": <0 to 100> }], read from the picture.';

describe('the note on numbers with no pin', () => {
  // Purpose: a map with a pin for each numbered place is told nothing; a place with no number needs none.
  it('says nothing of a map with each number pinned', () => {
    expect(notes(packWith([{ locationId: 'nh-quay', x: 10, y: 10 }, { locationId: 'nh-loft', x: 20, y: 20 }]))).toEqual([]);
  });

  // Purpose: the note names the map and its numbers with no pin, the first five and how many more; a pin the app leaves out
  // counts as none. It is a note among the checker's own.
  it('names the numbers that a tap would not find', () => {
    expect(mapPinFindings(packWith())).toEqual([{ level: 'note', text: `images: "nh-map": 2 numbered places have no pin, so a tap on the number does nothing: 1 ("nh-quay"), 2 ("nh-loft"). ${HOW}` }]);
    expect(notes(packWith([{ locationId: 'nh-quay', x: 10, y: 10 }, { locationId: 'nh-loft', x: 200, y: 20 }]))).toEqual([`images: "nh-map": a numbered place has no pin, so a tap on the number does nothing: 2 ("nh-loft"). ${HOW}`]);
    const many = packWith(undefined, { locations: [{ id: 'nh-harbour', name: 'Net Harbour', type: 'area' }, ...[1, 2, 3, 4, 5, 6, 7].map((n) => place(`nh-${n}`, String(n)))] });
    expect(notes(many)[0]).toContain('5 ("nh-5") and 2 more.');
    expect(ruledFieldFindings(packWith())).toEqual(expect.arrayContaining(mapPinFindings(packWith())));
  });

  // Purpose: a level's picture, which no place names, has the level's own taps, so it is told nothing; nor is a pack with
  // no maps, and nothing a pack writes makes the check fail.
  it('leaves a level’s picture and odd packs alone', () => {
    const level = packWith();
    level.images[0].locationIds = [];
    expect(notes(level)).toEqual([]);
    for (const file of [null, 7, {}, { images: 'x' }, { images: [null], locations: [null, { id: 4 }] }]) expect(notes(file)).toEqual([]);
  });
});
