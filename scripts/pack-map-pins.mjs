// #2389 (07 §9 `pins`): the pack checker's note on a map whose places have numbers and no pin. A pin says where a place's
// number stands on the picture; a number with none is no tap on the GM's map, nor a ring on the caller's (the map's key
// still opens the place). The app's own reader says what is wrong with a pin that is written (src/modules/library/packMaps.ts).
// A map that no place names is a level's picture, which has the level's own taps, so it is told nothing.
//
// Used by scripts/pack-ruled-fields.mjs; tested in scripts/pack-map-pins.test.mjs.
import { readPackMaps } from '../src/modules/library/packMaps.ts';
import { mapKeyOf } from '../src/modules/expedition/mapKey.ts';
import { placeTypeOf } from '../src/modules/expedition/placeTree.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '');
/** So many places are named; the rest are counted. */
const NAMED = 5;

/** The notes on one file's maps, as { level, text }; empty when each numbered place has its pin. Never throws. */
export function mapPinFindings(file) {
  if (!isObject(file)) return [];
  const version = typeof file.formatVersion === 'number' ? file.formatVersion : 1;
  const places = (Array.isArray(file.locations) ? file.locations : [])
    .filter((place) => isObject(place) && words(place.id))
    .map((place) => ({ packId: '', packName: '', entryId: words(place.id), name: words(place.name), type: placeTypeOf(place.type, version), parentId: words(place.parentId), key: words(place.key), hex: place.hex ? 'hex' : null }));
  return readPackMaps(file).maps.flatMap((map) => {
    const pinned = new Set((map.pins ?? []).map((pin) => pin.locationId));
    // The places of the map's key: the numbers a GM expects to tap.
    const numbered = new Map();
    for (const id of map.locationIds) {
      for (const row of mapKeyOf(places, '', id)) numbered.set(row.entryId, row.number);
    }
    const without = [...numbered].filter(([id]) => !pinned.has(id));
    if (without.length === 0) return [];
    const named = without.slice(0, NAMED).map(([id, number]) => `${number} ("${id}")`).join(', ');
    const more = without.length > NAMED ? ` and ${without.length - NAMED} more` : '';
    return [{ level: 'note', text: `images: "${map.id}": ${without.length === 1 ? 'a numbered place has' : `${without.length} numbered places have`} no pin, so a tap on the number does nothing: ${named}${more}. Write "pins": [{ "locationId": "<place id>", "x": <0 to 100>, "y": <0 to 100> }], read from the picture.` }];
  });
}
