// An adventure's Areas in the pack checker (lb-19; spec adventure-format, B1, ticket #372): an Area's `mode`, its
// `arrivalId` and its `settlement` block, checked as 07 Adventure packs §2 says, and each Area's entrances listed (routes
// into it from another Area), and the links the Pack Creator added counted per Area (#373): notes and lists only,
// and the exit code stays. And a place's `exploration` (SB1, #1655) and `outdoors` (#2438), where another value is an error.
// The app's one reading of an Area (src/modules/expedition/areas.ts) decides what an Area is and which Area a place sits
// in; a place's type is read by the file's version there (placeTypeOf), never compared here.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-areas.test.mjs with invented packs.

import { AREA_MODES, areaOf, areaPlacesOf, readArea } from '../src/modules/expedition/areas.ts';
import { isLocation } from '../src/modules/expedition/placeTree.ts';
import { explorationMark, outdoorsMark, WAYS_OF_EXPLORING } from '../src/modules/expedition/wayOfExploring.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
/** The format version a file's place words are read by: as pack-additions.mjs reads it (E-D10), 1 when none or unknown. */
const placeVersion = (file) => ([1, 2, 3, 4].includes(file.formatVersion) ? file.formatVersion : 1);

/** A file's places, the raw entries beside the Area rules' reading of each, by id. */
function placesOf(file) {
  const raw = Array.isArray(file.locations) ? file.locations.filter((l) => isObject(l) && isText(l.id)) : [];
  const version = placeVersion(file);
  const read = areaPlacesOf(raw, version);
  const byId = new Map(read.map((p) => [p.entryId, p]));
  const rawById = new Map(raw.map((l) => [l.id.trim(), l]));
  return { raw, version, read, byId, rawById };
}

/** The places whose `exploration` the app can't read (SB1): errors, as a mistyped way would change the rules in play unseen. */
export function explorationErrors(file) {
  if (!isObject(file) || !Array.isArray(file.locations)) return [];
  return file.locations
    .filter((loc) => isObject(loc) && loc.exploration !== undefined && !explorationMark(loc))
    .map((loc) => `locations: "${label(loc)}": exploration ${JSON.stringify(loc.exploration)} isn't one of ${WAYS_OF_EXPLORING.join(', ')}.`);
}

/** The places whose `outdoors` is not true or false (#2438): errors, as the app would read no mark, unseen. */
export function outdoorsErrors(file) {
  if (!isObject(file) || !Array.isArray(file.locations)) return [];
  return file.locations
    .filter((loc) => isObject(loc) && loc.outdoors !== undefined && outdoorsMark(loc) === null)
    .map((loc) => `locations: "${label(loc)}": outdoors ${JSON.stringify(loc.outdoors)} isn't true or false.`);
}

/** The notes on a file's Areas (lb-19): plain lines, empty when all is as 07 says. Never throws. */
export function areaNotes(file) {
  if (!isObject(file) || !Array.isArray(file.locations)) return [];
  const { raw, version, read, byId } = placesOf(file);
  const notes = [];
  for (const loc of raw) {
    const where = `locations: "${label(loc)}"`;
    const area = readArea(loc, version);
    if (!area) {
      for (const field of ['mode', 'arrivalId'].filter((f) => loc[f] !== undefined)) {
        notes.push(`${where}: ${field} is an Area's (a place of type "area"); this place isn't an Area, so nothing reads it.`);
      }
      continue;
    }
    if (loc.mode !== undefined && !AREA_MODES.includes(loc.mode)) notes.push(`${where}: mode ${JSON.stringify(loc.mode)} isn't one of ${AREA_MODES.join(', ')}; the Area is read with no mode.`);
    if (loc.arrivalId !== undefined) {
      const arrival = area.arrivalId ? byId.get(area.arrivalId) : undefined;
      const self = byId.get(loc.id.trim());
      if (!area.arrivalId) notes.push(`${where}: arrivalId should be the id of a Location inside this Area.`);
      else if (!arrival) notes.push(`${where}: arrivalId "${area.arrivalId}" isn't a place in this pack.`);
      else if (!isLocation(arrival)) notes.push(`${where}: arrivalId "${area.arrivalId}" isn't a Location (a place of type "location"); the party arrives at a Location.`);
      else if (areaOf(arrival, read) !== self) notes.push(`${where}: arrivalId "${area.arrivalId}" isn't inside this Area; name one of its own Locations.`);
    }
    // A settlement Area writes both (lb-19, Francis's choice): the mode and the block, never one without the other.
    if (area.mode === 'settlement' && !isObject(loc.settlement)) notes.push(`${where}: mode is "settlement" but it has no settlement block; give it { "size", "population" } as a town has.`);
    else if (area.mode !== 'settlement' && isObject(loc.settlement)) notes.push(`${where}: it has a settlement block but ${area.mode ? `its mode is "${area.mode}"` : 'no mode'}; a settlement Area writes "mode": "settlement" with its block.`);
  }
  return notes;
}

/**
 * Each Area's entrances (lb-19): the routes whose `to` sits in the Area (`areaOf`) and whose `from` sits in another
 * Area, as lines "<Area> (<id>): <route> from <place> in <Area>", grouped by Area in the pack's order. A list, not a fault.
 */
export function areaEntrances(file) {
  if (!isObject(file) || !Array.isArray(file.locations) || !Array.isArray(file.routes)) return [];
  const { read, byId, rawById } = placesOf(file);
  const nameOf = (place) => {
    const raw = rawById.get(place.entryId);
    return raw && isText(raw.name) ? raw.name.trim() : place.entryId;
  };
  const byArea = new Map();
  for (const route of file.routes.filter((r) => isObject(r) && isText(r.from) && isText(r.to))) {
    const from = byId.get(route.from.trim());
    const to = byId.get(route.to.trim());
    if (!from || !to) continue;
    const into = areaOf(to, read);
    const out = areaOf(from, read);
    if (!into || !out || into === out) continue;
    const lines = byArea.get(into) ?? [];
    lines.push(`${label(route)} from ${from.entryId} in ${nameOf(out)}, to ${to.entryId}`);
    byArea.set(into, lines);
  }
  return read.filter((p) => byArea.has(p)).map((area) => `${nameOf(area)} (${area.entryId}): ${byArea.get(area).join('; ')}`);
}

/**
 * The links the Pack Creator added, per Area (lb-21; spec adventure-format, B2, #373): each route marked `added: true`,
 * counted under the Area its `from` sits in (`areaOf`), as lines "<Area>: N added link(s): <from> to <to>; …", in the
 * pack's order, for the Pack Creator to take to the GM before the pack is finalized. A link whose `from` sits in no
 * Area (or is no place of the pack) is counted under "Outside any Area", last, so none goes uncounted. Empty when none.
 */
export function areaAddedLinks(file) {
  if (!isObject(file) || !Array.isArray(file.routes)) return [];
  const { read, byId, rawById } = Array.isArray(file.locations) ? placesOf(file) : { read: [], byId: new Map(), rawById: new Map() };
  const nameOf = (id) => {
    const raw = rawById.get(id);
    return raw && isText(raw.name) ? raw.name.trim() : id;
  };
  const OUTSIDE = 'Outside any Area';
  const byArea = new Map();
  for (const route of file.routes.filter((r) => isObject(r) && r.added === true)) {
    const fromId = isText(route.from) ? route.from.trim() : '';
    const toId = isText(route.to) ? route.to.trim() : '';
    const from = byId.get(fromId);
    const area = from ? areaOf(from, read) : null;
    const key = area ?? OUTSIDE;
    const lines = byArea.get(key) ?? [];
    lines.push(`${nameOf(fromId) || '(no from)'} to ${nameOf(toId) || '(no to)'}`);
    byArea.set(key, lines);
  }
  const line = (name, links) => `${name}: ${links.length} added link${links.length === 1 ? '' : 's'}: ${links.join('; ')}`;
  return [...read.filter((p) => byArea.has(p)).map((area) => line(nameOf(area.entryId), byArea.get(area))), ...(byArea.has(OUTSIDE) ? [line(OUTSIDE, byArea.get(OUTSIDE))] : [])];
}
