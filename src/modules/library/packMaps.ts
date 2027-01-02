// A pack's maps (07 Adventure packs §9, ruling 9; plans/dec-7-5-place-page-and-map.md piece 5m-1): the `images` of
// type `map`, `images: [{ id, file, type, title, alt, visibility, playerVersionId, locationIds, keys?, source }]` at the
// top of an adventure pack. The picture files never come with the pack: they stay with the GM, who picks one for a
// place from their device (piece 5m-2); the entry says which file and which places.
//
// Pure, shared by the app's importer (packFile.ts) and the pack checker (it prints the importer's warnings). Kept as
// library entries of kind `map`, which is not player-facing: the database's read rule on library entries keeps every
// map entry from players (hard rule 5). A map reaches players only as the campaign's own copy, once the GM shares it.
//
// The checker's rules (5m-1): a type it knows; `alt` required; each named place is one of the pack's places. Only maps
// are read here: a handout, art or a crop is valid in the format and left out, said once; a printed sheet's page
// (type `sheet`) is read in printedSheet.ts.
//
// A map's keys (F15, sp-16; spec supplement-format, #312): `keys: [{ n, x, y, label, players }]`, data only (drawing
// them over the picture waits for its own mockup). A key players may not see (`players: false`, or none given: hard
// rule 5) files the map's `keys` with its hidden fields (its gmOnly list), so the database's split as built keeps them
// apart (A-3 A, no migration of its own); the whole list goes, as one field, so a file exported from the library
// writes it back as written.
//
// A map's pins (#2389; mbm-1): `pins: [{ locationId, x, y }]`, where each place's number stands on the picture. Always
// with the map's hidden fields: a pin names a place, so players are sent none (what the caller's own map gets is the
// database's to say, a way at a time).
import { ID } from './entryId.ts';
import { keptPictures } from './packArt.ts';
import { samePath } from './packBundle.ts';
import type { PackEntry } from './packFile.ts';
import { sourceWords } from './sourceTitles.ts';
import { plainTrimmed } from './linkMarks.ts';

/** The types an image may have (07 §9). */
export const IMAGE_TYPES = ['map', 'handout', 'art', 'crop', 'sheet'] as const;

/** One map as the app reads it. */
export interface PackMap {
  id: string;
  /** The file's name as the pack gives it ("maps/abbey-lower.webp"): what the GM is asked for. */
  file: string;
  /** Its title; the id when the pack gives none. */
  title: string;
  /** Words for someone who can't see the picture. */
  alt: string;
  /** The places it belongs to (location ids in the pack), in the pack's order. */
  locationIds: string[];
  /** Where it is in the book ("p. 29"); empty without one. */
  source: string;
  /** Where its places' numbers stand on the picture, the GM's (#2389); absent with none. */
  pins?: MapPin[];
}

/** Where a place's number stands on a map's picture: percentages, 0 to 100, from the left and the top. */
export interface MapPin {
  /** The place's id in the pack. */
  locationId: string;
  x: number;
  y: number;
}

/** One key on a map (F15): the number on the picture, where it sits, its words, and whether players may see it. */
export interface MapKey {
  /** The number (or mark) written on the picture, as text: "3". */
  n: string;
  /** Where it sits: x and y are percentages of the picture, 0 to 100, from the left and the top (#312). */
  x: number;
  y: number;
  label: string;
  /** False for a key kept from players, and for one that doesn't say (hard rule 5). */
  players: boolean;
}

export interface PackMapsRead {
  maps: PackMap[];
  /** What was off, one line each, in the checker's words ("images: …"). */
  notes: string[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The ids of the pack's own places. */
function placeIds(file: Record<string, unknown>): Set<string> {
  const locations = Array.isArray(file.locations) ? file.locations.filter(isObject) : [];
  return new Set(locations.map((l) => words(l.id)).filter(Boolean));
}

/** The two pictures a level's `vtt` may name (#2046; 07 §2, "Two pictures of one level"). */
const LEVEL_SIDES = ['gmPicture', 'playersPicture'] as const;

/** The maps that the pack's levels name for one side: a level uses them, so they need no `locationIds`. */
function levelPictureIds(file: Record<string, unknown>, side: (typeof LEVEL_SIDES)[number]): Set<string> {
  const levels = (Array.isArray(file.locations) ? file.locations : []).filter(isObject).filter((l) => isObject(l.vtt));
  return new Set(levels.map((l) => (l.vtt as Record<string, unknown>)[side]).flatMap((p) => (isObject(p) ? [words(p.image)] : [])).filter(Boolean));
}

/**
 * Why the players may not get the image a level names as its `playersPicture`, by the image's id, in words that follow
 * its name (hard rule 5): the pack keeps it for the GM, a level of the pack names it as its `gmPicture`, or its file is
 * the file of one. Read over the whole pack, because one level can't see what another says. The import leaves such a
 * picture out (`withoutGmPictures`), and the checker refuses it.
 */
export function notForPlayers(file: unknown): Map<string, string> {
  const why = new Map<string, string>();
  if (!isObject(file)) return why;
  const images = new Map((Array.isArray(file.images) ? file.images : []).filter(isObject).map((i) => [words(i.id), i]));
  const fileOf = (id: string) => samePath(words(images.get(id)?.file));
  const labelled = levelPictureIds(file, 'gmPicture');
  const labelledFiles = new Set([...labelled].map(fileOf).filter(Boolean));
  for (const id of levelPictureIds(file, 'playersPicture')) {
    const image = images.get(id);
    if (labelled.has(id)) why.set(id, "which is the GM's picture (gmPicture) of a level");
    else if (image && labelledFiles.has(fileOf(id))) why.set(id, `whose file (${words(image.file)}) is the file of a level's gmPicture`);
    else if (image && words(image.type) === 'crop') why.set(id, "which is a crop, always the GM's");
    else if (image && words(image.visibility) !== 'revealable') why.set(id, `which isn't revealable (visibility "${words(image.visibility) || '(none)'}"), so the players may never see it`);
  }
  return why;
}

/** The places without a `playersPicture` that players may not get (`notForPlayers`), and a line for each one left out. */
export function withoutGmPictures(entries: PackEntry[], why: ReadonlyMap<string, string>): { entries: PackEntry[]; notes: string[] } {
  const notes: string[] = [];
  const kept = entries.map((entry) => {
    const { vtt } = entry.data;
    if (entry.kind !== 'location' || !isObject(vtt) || !isObject(vtt.playersPicture)) return entry;
    const id = words(vtt.playersPicture.image);
    if (!why.has(id)) return entry;
    notes.push(`locations: "${entry.packEntryId}" vtt: playersPicture names "${id}", ${why.get(id)}; left out.`);
    return { ...entry, data: { ...entry.data, vtt: Object.fromEntries(Object.entries(vtt).filter(([key]) => key !== 'playersPicture')) } };
  });
  return { entries: kept, notes };
}

/** A map's keys as read, and what was off in them (`where` starts each line: `images: "<id>"`). Never throws. */
function readKeys(value: unknown, where: string): { keys: MapKey[]; notes: string[] } {
  const keys: MapKey[] = [];
  const notes: string[] = [];
  if (value === undefined) return { keys, notes };
  if (!Array.isArray(value)) return { keys, notes: [`${where}: keys should be a list, each { n, x, y, label, players }; none was read.`] };
  value.forEach((raw: unknown, index: number) => {
    const at = `${where}, key ${index + 1}`;
    if (!isObject(raw)) return notes.push(`${at} isn't a key { n, x, y, label, players }; skipped.`);
    const n = typeof raw.n === 'number' && Number.isFinite(raw.n) ? String(raw.n) : words(raw.n);
    if (!n) return notes.push(`${at} has no n (the number on the map); skipped.`);
    const { x, y } = raw;
    if (typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y)) return notes.push(`${at} has an x or y that isn't a number; skipped.`);
    const label = words(raw.label);
    if (!label) return notes.push(`${at} has no label; skipped.`);
    // x and y are percentages of the picture, 0 to 100 (#312 ruled "Percentages", 2026-12-01): one outside is kept, and named.
    if (x < 0 || x > 100 || y < 0 || y > 100) notes.push(`${at} has x ${x} and y ${y}; each is a percentage of the picture, 0 to 100 (0 at the left or top), so it sits off the picture.`);
    if (raw.players === undefined) notes.push(`${at} has no players (true or false), so it is read as the GM's. Write "players": true for a key players may see.`);
    else if (typeof raw.players !== 'boolean') notes.push(`${at} has players ${JSON.stringify(raw.players)}, which isn't true or false, so it is read as the GM's.`);
    keys.push({ n, x, y, label, players: raw.players === true });
  });
  return { keys, notes };
}

const onPicture = (n: number) => n >= 0 && n <= 100;

/**
 * A map's pins as read, and what was off in them. The first pin of a place is kept, and one off the picture is left out:
 * no tap reaches it. `places`: the pack's own; left out, a place isn't looked for (a stored map). Never throws.
 */
function readPins(value: unknown, where: string, places?: ReadonlySet<string>): { pins: MapPin[]; notes: string[] } {
  const pins: MapPin[] = [];
  const notes: string[] = [];
  if (value === undefined) return { pins, notes };
  if (!Array.isArray(value)) return { pins, notes: [`${where}: pins should be a list, each { locationId, x, y }; none was read.`] };
  value.forEach((raw: unknown, index: number) => {
    const at = `${where}, pin ${index + 1}`;
    const locationId = isObject(raw) ? words(raw.locationId) : '';
    if (!isObject(raw) || !locationId) return notes.push(`${at} isn't a pin { locationId, x, y }; skipped.`);
    const { x, y } = raw;
    if (typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y)) return notes.push(`${at} ("${locationId}") has an x or y that isn't a number; skipped.`);
    if (places && !places.has(locationId)) return notes.push(`${at} names place "${locationId}", which isn't one of this pack's places; skipped.`);
    if (!onPicture(x) || !onPicture(y)) return notes.push(`${at} ("${locationId}") has x ${x} and y ${y}; each is a percentage of the picture, 0 to 100, so it sits off the picture; skipped.`);
    if (pins.some((pin) => pin.locationId === locationId)) return notes.push(`${at} names place "${locationId}" again; skipped (the first is kept).`);
    pins.push({ locationId, x, y });
  });
  return { pins, notes };
}

/** Whether a map's keys are all for players as written; otherwise they are filed with its hidden fields. */
const keysAllForPlayers = (value: unknown): boolean => Array.isArray(value) && value.every((key) => isObject(key) && key.players === true);

/** A pack file's maps, in the file's order. Never throws on odd input. */
export function readPackMaps(file: unknown): PackMapsRead {
  const maps: PackMap[] = [];
  const notes: string[] = [];
  if (!isObject(file) || file.images === undefined) return { maps, notes };
  if (!Array.isArray(file.images)) return { maps, notes: ['images: should be a list of pictures, each { id, file, type, title, alt, locationIds }; none was read.'] };
  const places = placeIds(file);
  const kept = new Set(keptPictures(file).map((a) => a.id));
  const onLevels = new Set(LEVEL_SIDES.flatMap((side) => [...levelPictureIds(file, side)]));
  const seen = new Set<string>();
  const notMaps: Record<string, number> = {};
  file.images.forEach((raw: unknown, index: number) => {
    if (!isObject(raw)) return notes.push(`images: entry ${index + 1} isn't a picture; skipped.`);
    const id = words(raw.id);
    if (!id) return notes.push(`images: entry ${index + 1} has no id; skipped.`);
    if (!ID.test(id)) return notes.push(`images: "${id}" isn't a valid id (lowercase letters, digits and dashes); skipped.`);
    if (seen.has(id)) return notes.push(`images: entry ${index + 1} repeats "${id}"; skipped (the first is kept).`);
    seen.add(id);
    const where = `images: "${id}"`;
    const type = words(raw.type);
    if (!(IMAGE_TYPES as readonly string[]).includes(type)) {
      return notes.push(type ? `${where}: type "${type}" isn't one the app knows (map, handout, art, crop or sheet); skipped.` : `${where} has no type (map, handout, art, crop or sheet); skipped.`);
    }
    // A printed sheet's page (PRS2, printedSheet.ts) is read with the layout that prints on it, and needs no alt.
    if (type === 'sheet') return;
    const alt = words(raw.alt);
    if (!alt) notes.push(`${where} has no alt (words for someone who can't see the picture); alt is required, so it was skipped.`);
    if (type !== 'map') {
      // Art a stat block or a person names, and a picture in a place's text, are kept with the pack (PF6, #2046;
      // packArt.ts); one that can't be kept is left out.
      if (kept.has(id)) return;
      notMaps[type] = (notMaps[type] ?? 0) + 1;
      return;
    }
    const fileName = words(raw.file);
    if (!fileName) notes.push(`${where} has no file (the picture's file name); skipped.`);
    if (!alt || !fileName) return;
    const title = words(raw.title);
    if (!title) notes.push(`${where} has no title; the GM sees its id.`);
    let locationIds: string[] = [];
    if (raw.locationIds !== undefined && !Array.isArray(raw.locationIds)) notes.push(`${where}: locationIds should be a list of the pack's place ids; it belongs to no place.`);
    else {
      locationIds = [...new Set((Array.isArray(raw.locationIds) ? raw.locationIds : []).map(words).filter(Boolean))];
      if (locationIds.length === 0 && !onLevels.has(id)) notes.push(`${where} names no place (locationIds), so no place offers it.`);
      for (const place of locationIds.filter((p) => !places.has(p))) notes.push(`${where} names place "${place}", which isn't one of this pack's places.`);
    }
    notes.push(...readKeys(raw.keys, where).notes);
    const { pins, notes: pinNotes } = readPins(raw.pins, where, places);
    notes.push(...pinNotes);
    maps.push({ id, file: fileName, title: title || id, alt, locationIds, source: sourceWords(raw.source), ...(pins.length > 0 ? { pins } : {}) });
  });
  const left = Object.entries(notMaps);
  if (left.length > 0) {
    // "2 handouts, 3 art, 1 crop": art has no plural.
    const what = left.map(([type, n]) => `${n} ${type === 'art' ? 'art' : n === 1 ? type : `${type}s`}`).join(', ');
    notes.push(`images: ${what} left out; the app reads maps, and the pictures a creature, a person or a place's text names, only so far.`);
  }
  return { maps, notes };
}

/**
 * The importer's entries for a pack's maps: one `map` entry each, named by its title, its data the picture as read
 * (file, title, alt, locationIds, source) plus what else the pack said of it (visibility, playerVersionId, keys…), kept
 * as written for the pieces that read it later. The reader's notes are the import's warnings. When a key is kept from
 * players, `keys` joins the map's gmOnly list (F15; the database's split files it with the hidden fields); `pins` always do.
 */
export function mapEntries(file: unknown): { entries: PackEntry[]; notes: string[] } {
  const { maps, notes } = readPackMaps(file);
  const raws = isObject(file) && Array.isArray(file.images) ? file.images.filter(isObject) : [];
  const entries: PackEntry[] = maps.map((map) => {
    const raw = raws.find((r) => words(r.id) === map.id) ?? {};
    const rest: Record<string, unknown> = { ...raw };
    delete rest.id;
    const hide = [...(rest.keys !== undefined && !keysAllForPlayers(rest.keys) ? ['keys'] : []), ...(rest.pins !== undefined ? ['pins'] : [])];
    if (hide.length > 0) {
      const gmOnly: unknown[] = Array.isArray(rest.gmOnly) ? rest.gmOnly : [];
      rest.gmOnly = [...gmOnly, ...hide.filter((field) => !gmOnly.includes(field))];
    }
    return { kind: 'map', packEntryId: map.id, name: map.title, data: { ...rest, file: map.file, title: map.title, alt: map.alt, locationIds: map.locationIds, source: map.source } };
  });
  return { entries, notes };
}

/** A stored map entry read back on the GM's device, its hidden part laid over it for the pins. Never throws on odd data. */
export function readStoredMap(entry: { packEntryId: string; name: string; data: unknown }): PackMap {
  const data = isObject(entry.data) ? entry.data : {};
  const { pins } = readPins(data.pins, '');
  return {
    id: entry.packEntryId,
    file: words(data.file),
    title: words(data.title) || words(entry.name) || entry.packEntryId,
    alt: plainTrimmed(data.alt),
    locationIds: Array.isArray(data.locationIds) ? data.locationIds.map(words).filter(Boolean) : [],
    source: sourceWords(data.source),
    ...(pins.length > 0 ? { pins } : {}),
  };
}

/**
 * A stored map's keys, in the pack's order, read quietly (the checker said what was off at import). The GM's read must
 * lay the entry's hidden part over it first (entryRead.ts, the shared read of library entries): a key kept from players is filed there.
 */
export function readStoredMapKeys(data: unknown): MapKey[] {
  return isObject(data) ? readKeys(data.keys, '').keys : [];
}

/** The maps that belong to a place (by its id in the pack), in the pack's order. */
export function mapsForPlace(maps: readonly PackMap[], locationId: string): PackMap[] {
  return maps.filter((map) => map.locationIds.includes(locationId));
}
