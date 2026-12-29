// The attached packs' places as the picker and the place card read them (M8b slice 0, pull request 2; docs/plans/
// m8b-0-places-from-packs.md "The mockup", ⚑ 1 and ⚑ 10; docs/07 §2 `locations`). Pure: the tree by `parentId`, the
// words for a place (its name with its type; the parent when name and type both match; a hex's map number), search by
// name or map number, and "Near here" (the current place's own places and its neighbours). The pack's full entries
// stay in the library: the picker holds only these few fields per place, so 900 places fit on a phone.
import { oldIdsByEntry } from '../library/renamedChoices.ts';
import type { AreaMode } from './areas.ts';
import type { HexGrid } from './hexGrid.ts';
import type { WayOfExploring } from './wayOfExploring.ts';
import { resolveReplaced } from '../library/stack.ts';

/** One place of a pack, as the picker lists it (a few fields of the library entry, never its GM side). */
export interface PackPlace {
  packId: string;
  packName: string;
  /** The pack's kind (setting, homebrew, adventure); the picker's group is headed by the pack's name alone (2c). */
  packKind: string;
  entryId: string;
  name: string;
  /** The place's type in the new words (`placeTypeOf`, read by its pack's version when loaded); '' for an unknown one. */
  type: string;
  parentId: string | null;
  /** The map label; a hex's map number (07 `key`). */
  key: string | null;
  /** The hex grid coordinate when the place is a hex. */
  hex: string | null;
  /** The pack marks it a settlement (07, G-157). */
  settlement: boolean;
  /** A settlement's size as its pack writes it ("Small town"); absent where it gives none. */
  size?: string;
  /** A Region's hex grid (07 `hexGrid`); absent where it has none the app can read. */
  grid?: HexGrid;
  /** The terrain id the location names (pre-fills Move…), or null. */
  terrain: string | null;
  /** The ids the entry had before (07 entry `replaces`), so a place made under an old id still finds it; absent if none. */
  replaces?: readonly string[];
  /** An Area's `mode` (lb-19, `readArea`); absent or null for any other place, or an Area with none the app reads (EB2). */
  areaMode?: AreaMode | null;
  /** An Area's `arrivalId` (lb-19, `readArea`), the Location the party arrives at; absent or null where none (EB2). */
  arrivalId?: string | null;
  /** The pack's mark for how the place is explored (07 `exploration`, SB1), the GM's side of it included; absent or null where none. */
  exploration?: WayOfExploring | null;
  /** Not in play in this campaign (#2078): its part or its option is off, a patch or the pack's newest version took it out. */
  off?: true;
  /** The campaign has this place, or one inside it, already (the GM picked it, or the party was there): it stays listed. */
  known?: boolean;
}

/** Whether a list of places has it: in play, or the campaign has it already (#2078). */
const isListed = (place: PackPlace): boolean => !place.off || place.known === true;
/** The places a list to pick from reads. The list itself when none is off. */
export const listedPlaces = (places: readonly PackPlace[]): readonly PackPlace[] => (places.every(isListed) ? places : places.filter(isListed));
/**
 * Whether a place's own list has the place inside it: all of them inside a place that is itself off, so a party that
 * stands in a dungeon switched off meanwhile still has its rooms.
 */
export const listedInside = (inside: PackPlace, parent: PackPlace | null | undefined): boolean => isListed(inside) || parent?.off === true;

/**
 * The words for a type (`PLACE_TYPES`, the new words every loader gives: `placeTypeOf`); a hex is "Hex" (the mockup).
 * The screen's words are p2p-1's (2026-11-18): Region, Area, Location; lb-18 brought the pack's words to them.
 */
export function typeWord(place: Pick<PackPlace, 'type' | 'hex'>): string {
  if (place.hex) return 'Hex';
  const words: Record<string, string> = { region: 'Region', area: 'Area', location: 'Location', floor: 'Floor', room: 'Room', building: 'Building' };
  return words[place.type] ?? 'Place';
}

/** A place's type in the screen's words (lb-18, E-D2): the six words a version 4 pack writes, and the app reads. */
export const PLACE_TYPES = ['region', 'area', 'location', 'floor', 'room', 'building'] as const;
export type PlaceType = (typeof PLACE_TYPES)[number];

/** The words of format versions 1 to 3 that read differently in version 4 (lb-18): `site` was the Area, `area` the Location. */
const OLD_WORDS: Readonly<Record<string, PlaceType>> = { site: 'area', area: 'location' };

// twin: private.place_type (the same rule in SQL: change both, or say in pr-text.md why not; scripts/twin-check.mjs)
/**
 * A place's type in the new words, read by its pack's format version (lb-18, E-D2): in versions 1 to 3 `site` is an
 * `area` and `area` a `location`; in version 4 the type is as written; `region`, `floor`, `room` and `building` are alike
 * in both. Anything else (`site` in version 4, `location` before it, an unknown word) is empty, as the place composer
 * reads an unknown word. The one rule every reader of a place entry's raw `type` passes through.
 */
export function placeTypeOf(type: unknown, formatVersion: number): PlaceType | '' {
  if (typeof type !== 'string') return '';
  if (formatVersion < 4 && Object.hasOwn(OLD_WORDS, type)) return OLD_WORDS[type]!;
  if (formatVersion < 4 && type === 'location') return '';
  return (PLACE_TYPES as readonly string[]).includes(type) ? (type as PlaceType) : '';
}

/**
 * The inverse of `placeTypeOf` (E-D4): a type in the new words, written in a pack of the given format version. From
 * version 4 as it is; before it, an `area` is written `site` and a `location` `area`. The one case that writes an old
 * version: a place saved into a campaign's homebrew stored in an older version.
 */
export function placeTypeIn(type: PlaceType, formatVersion: number): string {
  if (formatVersion >= 4) return type;
  return Object.keys(OLD_WORDS).find((old) => OLD_WORDS[old] === type) ?? type;
}

/**
 * A keyed place's name for the screen (p2p-3, 2026-11-18): the key, the app's full stop, then the name ("1. The Jetty");
 * a name that already starts with its key, with or without the stop ("1 The Jetty", "1. The Jetty"), is not doubled; a
 * name that is only its key, and a name with no key, stay as they are. The name's capitals are the pack's. One helper
 * for the place page (`numberedName`) and the ways on (`DestinationRow`, travelRows.ts).
 */
export function keyedName(key: string | null | undefined, name: string): string {
  if (!key || name === key) return name;
  return `${key}. ${nameWithoutKey(key, name)}`;
}

/** A place's name with its map number taken off its front ("2. The wreck", "2 The wreck": "The wreck"); '' for the number alone. */
export function nameWithoutKey(key: string, name: string): string {
  if (name === key) return '';
  return name.startsWith(`${key}. `) ? name.slice(key.length + 2) : name.startsWith(`${key} `) ? name.slice(key.length + 1) : name;
}

/** A Location (p2p-1): a `location` that isn't a hex. A hex reads "Hex" and waits for the wilderness sitting. */
export function isLocation(place: Pick<PackPlace, 'type' | 'hex'>): boolean {
  return place.type === 'location' && !place.hex;
}

/** An Area (p2p-1): an `area` (lb-18; a version 1 to 3 pack's `site`, read by `placeTypeOf`). */
export function isArea(place: Pick<PackPlace, 'type'>): boolean {
  return place.type === 'area';
}

/**
 * The places that are never a row to pick (p2p-2; the plan's ⚑ 6, ruled 2026-11-18): an Area or a
 * Region with a Location under it, however deep. There the party stands only at a Location, so Move on always works.
 * Everything else stays as it was until the dungeon and wilderness sittings: a place with no Locations of its own (a
 * wilderness Region and its hexes, a dungeon's floors and rooms, an Area that holds none) is still a place to pick.
 */
export function holdersOfLocations<P extends Pick<PackPlace, 'packId' | 'entryId' | 'parentId' | 'type' | 'hex'>>(places: readonly P[]): ReadonlySet<P> {
  const idOf = (packId: string, entryId: string) => `${packId}\n${entryId}`;
  const byId = new Map(places.map((p) => [idOf(p.packId, p.entryId), p]));
  const holders = new Set<P>();
  // Each place is walked up from once: a chain already climbed (or a loop in a pack) ends the climb.
  const climbed = new Set<P>();
  for (const place of places) {
    if (!isLocation(place)) continue;
    let at = place.parentId ? byId.get(idOf(place.packId, place.parentId)) : undefined;
    while (at && !climbed.has(at)) {
      climbed.add(at);
      if (isArea(at) || at.type === 'region') holders.add(at);
      at = at.parentId ? byId.get(idOf(at.packId, at.parentId)) : undefined;
    }
  }
  return holders;
}

/** The places the party may be placed at: every place but those `holdersOfLocations` names. The list itself when none. */
export function pickablePlaces(places: readonly PackPlace[], holders: ReadonlySet<PackPlace> = holdersOfLocations(places)): readonly PackPlace[] {
  return holders.size === 0 ? places : places.filter((p) => !holders.has(p));
}

/**
 * The place by pack and entry id. A place made in play keeps the id it was made with, so an id a renamed entry lists in
 * its `replaces` finds that entry (spec supplement-import, ticket #315 part c; read through, never rewritten).
 */
export function placeOf(places: readonly PackPlace[], packId: string, entryId: string): PackPlace | undefined {
  const own = places.find((p) => p.packId === packId && p.entryId === entryId);
  if (own || !places.some((p) => p.packId === packId && p.replaces?.length)) return own;
  const inPack = places.filter((p) => p.packId === packId).map((place) => ({ kind: 'location', packEntryId: place.entryId, data: place.replaces ? { replaces: place.replaces } : {}, place }));
  return resolveReplaced(inPack, 'location', entryId)?.place;
}

/**
 * The order of a list of places the party can go to (Francis, 2026-12-22, on #821: "numerically then alphabetically"):
 * by map number, as numbers ("2" before "10"), two with one number by name, then those with no number, by name.
 */
export function inPlaceOrder<T extends Pick<PackPlace, 'key' | 'name'>>(list: readonly T[]): T[] {
  const number = (p: T) => (p.key ?? '').trim();
  const compare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  const byName = (a: T, b: T) => compare(nameWithoutKey(number(a), a.name), nameWithoutKey(number(b), b.name));
  return [...list].sort((a, b) => (number(a) && number(b) ? compare(number(a), number(b)) || byName(a, b) : number(a) ? -1 : number(b) ? 1 : byName(a, b)));
}

/** A place's own places (one level under it) in `inPlaceOrder`, its hexes after the rest: a hex's number is its map square's. */
export function placesInside(places: readonly PackPlace[], of: PackPlace): PackPlace[] {
  return childrenOf(places, of);
}

/**
 * A pack town's own places: those one level under it, each with the ids it had before that now read as it. Judged across
 * the whole pack, as the players' reads judge them (`private.location_now`): an old id still one of the pack's places, or
 * claimed by two, is no rename. The town itself is found the same way, by the id the campaign's place was made with
 * (`townId`) or the id it has now.
 */
export function placesInTown(places: readonly PackPlace[], packId: string, townId: string): (PackPlace & { oldIds: readonly string[] })[] {
  const inPack = places.filter((p) => p.packId === packId);
  const oldIds = oldIdsByEntry(inPack.map((p) => ({ kind: 'location', packEntryId: p.entryId, data: p.replaces ? { replaces: p.replaces } : {} })));
  const town = placeOf(inPack, packId, townId);
  return inPack.filter((p) => p.parentId !== null && (p.parentId === townId || p.parentId === town?.entryId) && listedInside(p, town)).map((p) => ({ ...p, oldIds: oldIds.get(`location/${p.entryId}`) ?? [] }));
}

/** The children of a place (its own places) that its list has (`listedInside`), in `treeOrder`. */
export function childrenOf(places: readonly PackPlace[], parent: PackPlace | null, packId?: string): PackPlace[] {
  const found = places.filter((p) => (parent ? p.packId === parent.packId && p.parentId === parent.entryId : p.parentId === null && (!packId || p.packId === packId)));
  return treeOrder(found.filter((p) => listedInside(p, parent)));
}

/** The roots of a pack: its places with no parent, or whose parent isn't in the pack (a drop-in place). */
export function rootsOf(places: readonly PackPlace[], packId: string): PackPlace[] {
  const ids = new Set(places.filter((p) => p.packId === packId).map((p) => p.entryId));
  return treeOrder(places.filter((p) => p.packId === packId && (p.parentId === null || !ids.has(p.parentId))));
}

/** One level of a pack's tree: every kind in `inPlaceOrder` (#821, #1695), then hexes by map number (what the map prints). */
function treeOrder(list: PackPlace[]): PackPlace[] {
  const hexes = list.filter((p) => p.hex).sort((a, b) => String(a.key ?? a.hex).localeCompare(String(b.key ?? b.hex), undefined, { numeric: true }));
  return [...inPlaceOrder(list.filter((p) => !p.hex)), ...hexes];
}

/** The parent of a place, or null. */
export function parentOf(places: readonly PackPlace[], place: PackPlace): PackPlace | null {
  return place.parentId ? (placeOf(places, place.packId, place.parentId) ?? null) : null;
}

/** How many places sit under this one (its children only). */
export function countUnder(places: readonly PackPlace[], place: PackPlace): number {
  return places.filter((p) => p.packId === place.packId && p.parentId === place.entryId && listedInside(p, place)).length;
}

/**
 * A place's words (⚑ 10): "Oath Isle (Hex) · 0412"; when another place of the pack has the same name and type, its
 * parent follows ("Fish Market (Building), in Blackeswell"); the map number only when name, type and parent match.
 */
export function wordsFor(places: readonly PackPlace[], place: PackPlace): string {
  const kind = typeWord(place);
  const same = places.filter((p) => p.packId === place.packId && p !== place && p.name.toLowerCase() === place.name.toLowerCase() && typeWord(p) === kind);
  let words = `${place.name} (${kind})`;
  if (place.hex && place.key) words += `, ${place.key}`;
  if (same.length === 0) return words;
  const parent = parentOf(places, place);
  const sameParent = same.filter((p) => p.parentId === place.parentId);
  if (parent && sameParent.length < same.length) words = `${place.name} (${kind}), in ${parent.name}`;
  if (sameParent.length > 0 && !place.hex && place.key) words += `, ${place.key}`;
  return words;
}

/** The search: by name or map number, case-insensitive; names that start with the words first; at most `limit`. */
export function searchPlaces(places: readonly PackPlace[], query: string, limit = 50): PackPlace[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts: PackPlace[] = [];
  const within: PackPlace[] = [];
  for (const p of places) {
    const name = p.name.toLowerCase();
    const key = (p.key ?? '').toLowerCase();
    if (name.startsWith(q) || key === q) starts.push(p);
    else if (name.includes(q) || (key && key.includes(q))) within.push(p);
    if (starts.length >= limit) break;
  }
  return [...starts, ...within].slice(0, limit);
}

/** Near here: the current place's own places, then its neighbours (the other places under the same parent). */
export function nearHere(places: readonly PackPlace[], current: PackPlace | null): PackPlace[] {
  if (!current) return [];
  const own = childrenOf(places, current);
  const parent = parentOf(places, current);
  const siblings = parent ? childrenOf(places, parent).filter((p) => p !== current) : [];
  return [...own, ...siblings];
}

/** The chain of parents from the place up to the root (nearest first). */
export function ancestorsOf(places: readonly PackPlace[], place: PackPlace): PackPlace[] {
  const out: PackPlace[] = [];
  let at = parentOf(places, place);
  const seen = new Set<string>();
  while (at && !seen.has(at.entryId)) {
    out.push(at);
    seen.add(at.entryId);
    at = parentOf(places, at);
  }
  return out;
}

/** The way back up from a place: the places it is in, outermost first. */
export const pathTo = (places: readonly PackPlace[], place: PackPlace): PackPlace[] => ancestorsOf(places, place).reverse();

/**
 * Whether the party can be at a place that holds others, in the tree of places (#2496): a settlement or a hex always;
 * else not a Region, whether it holds Locations or hexes, and not an Area that `holdersOfLocations` names.
 */
export const canBeAt = (place: PackPlace, holders: ReadonlySet<PackPlace>): boolean => place.settlement || !!place.hex || (place.type !== 'region' && !holders.has(place));

/** The packs that list places, each with its count, in the packs' order. */
export function packsWithPlaces(places: readonly PackPlace[]): { packId: string; name: string; kind: string; count: number }[] {
  const out = new Map<string, { packId: string; name: string; kind: string; count: number }>();
  for (const p of places) {
    const got = out.get(p.packId) ?? { packId: p.packId, name: p.packName, kind: p.packKind, count: 0 };
    got.count += 1;
    out.set(p.packId, got);
  }
  return [...out.values()];
}
