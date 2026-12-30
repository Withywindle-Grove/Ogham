// The GM's map key (fixes loop 3, FX3-6; ruling fx3-6; mockup december/77, frame 77-C1): the numbered places under the
// map's place, in map-number order, each by the GM's name (the pack's own, for places the party has not explored too).
// Pure: the GM's place page gives the pack's places it already holds; the map pop-up and the big map draw the list, each row a tap that reads its place ahead (#2387; mbm-1).
import { ancestorsOf, inPlaceOrder, isArea, listedInside, nameWithoutKey, placeOf, type PackPlace } from './placeTree.ts';

/** One line of the key: the map's number and the place's name ('' for a place named by its number alone). */
export interface MapKeyRow {
  /** The place's id in the pack: what a tap on the row opens (#2387). Absent: the row is words, no tap. */
  entryId?: string;
  number: string;
  name: string;
  /** The party is here, or at a place inside it that has no line of its own. */
  here?: true;
}

/**
 * The key of the map that belongs to the place `entryId` of the pack `packId`: every place under it that its lists have
 * (`listedInside`) with a map number, at any depth (a dungeon's rooms sit under its floors), in `inPlaceOrder`. An Area inside it has its own map, so
 * its places are not walked; a hex is a Region's grid, not a place of the map's, so it is neither listed nor walked.
 * The number is shown once: a name that starts with its number drops it (`nameWithoutKey`, as `keyedName` reads it). Empty with no numbered place.
 * `partyAt`: where the party is, for the line marked `here`.
 */
export function mapKeyOf(places: readonly PackPlace[], packId: string, entryId: string, partyAt: PackPlace | null = null): MapKeyRow[] {
  const owner = placeOf(places, packId, entryId);
  if (!owner) return [];
  const inPack = places.filter((p) => p.packId === packId);
  const under: PackPlace[] = [];
  // A pack whose parents run in a ring still ends: each place is walked once.
  const seen = new Set<string>([owner.entryId]);
  const walk = (parentId: string) => {
    for (const p of inPack) {
      if (p.parentId !== parentId || !listedInside(p, owner) || p.hex || isArea(p) || seen.has(p.entryId)) continue;
      seen.add(p.entryId);
      under.push(p);
      walk(p.entryId);
    }
  };
  walk(owner.entryId);
  const numbered = under.filter((p) => p.key?.trim());
  // The nearest listed place up from the party's own.
  const here = partyAt && [partyAt, ...ancestorsOf(places, partyAt)].find((p) => numbered.includes(p));
  return inPlaceOrder(numbered).map((p) => {
    const number = p.key!.trim();
    return { entryId: p.entryId, number, name: nameWithoutKey(number, p.name), ...(p === here ? { here: true as const } : {}) };
  });
}
