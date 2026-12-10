// The GM's map key (fixes loop 3, FX3-6; ruling fx3-6; mockup december/77, frame 77-C1): the numbered places under the
// map's place, in map-number order, each by the GM's name (the pack's own, for places the party has not explored too).
// Pure: the GM's place page gives the pack's places it already holds; the map pop-up draws the list as words.
import { byMapNumber, isArea, keyedName, placeOf, type PackPlace } from './placeTree.ts';

/** One line of the key: the map's number and the place's name ('' for a place named by its number alone). */
export interface MapKeyRow {
  number: string;
  name: string;
}

/**
 * The key of the map that belongs to the place `entryId` of the pack `packId`: every place under it with a map number,
 * at any depth (a dungeon's rooms sit under its floors), in `byMapNumber` order. An Area inside it has its own map, so
 * its places are not walked; a hex is a Region's grid, not a place of the map's, so it is neither listed nor walked.
 * The number is shown once: a name that starts with its number drops it (`keyedName`). Empty with no numbered place.
 */
export function mapKeyOf(places: readonly PackPlace[], packId: string, entryId: string): MapKeyRow[] {
  const owner = placeOf(places, packId, entryId);
  if (!owner) return [];
  const inPack = places.filter((p) => p.packId === packId);
  const under: PackPlace[] = [];
  // A pack whose parents run in a ring still ends: each place is walked once.
  const seen = new Set<string>([owner.entryId]);
  const walk = (parentId: string) => {
    for (const p of inPack) {
      if (p.parentId !== parentId || p.hex || isArea(p) || seen.has(p.entryId)) continue;
      seen.add(p.entryId);
      under.push(p);
      walk(p.entryId);
    }
  };
  walk(owner.entryId);
  return byMapNumber(under, (p) => p.key)
    .filter((p) => p.key?.trim())
    .map((p) => {
      const number = p.key!.trim();
      return { number, name: p.name === number ? '' : keyedName(number, p.name).slice(number.length + 2) };
    });
}
