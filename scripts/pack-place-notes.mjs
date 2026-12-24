// Two notes on a pack's places in the pack checker (spec fixes-loop, FX6, ticket #660; rulings fxl-4 and fxl-8 of
// docs/design/rulings/fixes-loop-a-2026-12-05.md; SB-9 for the two readings the rulings left open):
//  - an Area's arrival place not written "0. Arrival" (07, An Area): its `key` is not 0, its `name` is not "Arrival", or
//    it writes a `playerView.name` that is not "Arrival";
//  - one being written twice (07, a place's `contents`): a person a place's `playerView.people` names and one of its
//    `contents` entries, both using one stat block and carrying the same words.
//  - a place's own activities (spec scene-loop, SC4, ticket #912; sl-8, sb-2): its `playerActions` not a list, an entry
//    that is not an activity, or one with no `name`, no `text` or an `id` another of the same place's has.
// Notes only: nothing blocks an import, and the exit code stays.
// Areas are read through the app's one reading (src/modules/expedition/areas.ts), as scripts/pack-areas.mjs does.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-place-notes.test.mjs with invented packs.

import { areaOf, areaPlacesOf, readArea } from '../src/modules/expedition/areas.ts';
import { isLocation } from '../src/modules/expedition/placeTree.ts';
import { refWords, settingEntryOf, settingRefOf } from '../src/modules/expedition/settingEntries.ts';
import { packRefId } from '../src/modules/library/packMeta.ts';
import { resolveReplaced, stackOrder } from '../src/modules/library/stack.ts';
import { areaNotes } from './pack-areas.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const words = (value) => (typeof value === 'string' ? value.trim() : '');
const list = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
/** The format version a file's place words are read by: as pack-areas.mjs reads it, 1 when none or unknown. */
const placeVersion = (file) => ([1, 2, 3, 4].includes(file.formatVersion) ? file.formatVersion : 1);

/** A written value as a short quoted phrase for a note ("3", "The Gate"), or "nothing" when it is not there. */
const written = (value) => (value === undefined || value === null || value === '' ? 'nothing' : JSON.stringify(value));

/**
 * The notes on arrival places (fxl-4): one per Area whose `arrivalId` names a Location inside it that is not written
 * "0. Arrival", naming the Area, the place and what to write. An Area with no `arrivalId`, one the built Area notes
 * already fault (those notes start `locations: "<id>":`), and one whose `arrivalId` is no place of the pack earn none.
 * Never throws.
 */
export function arrivalPlaceNotes(file) {
  if (!isObject(file) || !Array.isArray(file.locations)) return [];
  const version = placeVersion(file);
  const raw = file.locations.filter((l) => isObject(l) && isText(l.id));
  const read = areaPlacesOf(raw, version);
  const byId = new Map(read.map((p) => [p.entryId, p]));
  const rawById = new Map(raw.map((l) => [l.id.trim(), l]));
  const faulted = areaNotes(file);
  const notes = [];
  for (const loc of raw) {
    const area = readArea(loc, version);
    if (!area?.arrivalId) continue;
    if (faulted.some((note) => note.startsWith(`locations: "${label(loc)}":`))) continue;
    const place = byId.get(area.arrivalId);
    if (!place || !isLocation(place) || areaOf(place, read) !== byId.get(loc.id.trim())) continue;
    const arrival = rawById.get(place.entryId);
    const fixes = [];
    if (!(arrival.key === 0 || words(arrival.key) === '0')) fixes.push(`its key is ${written(arrival.key)}; write "key": "0"`);
    if (words(arrival.name) !== 'Arrival') fixes.push(`its name is ${written(arrival.name)}; write "name": "Arrival"`);
    // A playerView.name of nothing but spaces counts as not written, as null does: the place's own name stands.
    const shown = isObject(arrival.playerView) ? arrival.playerView.name : undefined;
    if (shown !== undefined && shown !== null && !(typeof shown === 'string' && shown.trim() === '') && words(shown) !== 'Arrival') fixes.push(`its playerView.name is ${written(shown)}; write "Arrival" there too, or leave it out`);
    if (fixes.length > 0) notes.push(`locations: "${label(loc)}" (${words(loc.name) || 'no name'}): the arrival place "${place.entryId}" isn't written "0. Arrival": ${fixes.join('; ')} (07, An Area).`);
  }
  return notes;
}

/** The look a person or a contents entry writes, as it is compared: trimmed, no capitals, no closing full stop. */
const lookOf = (value) => words(value).replace(/\.$/, '').trim().toLowerCase();

/** Whether a contents entry is one being: a `count` of 1 (a number or text) or none. */
const isOneBeing = (count) => count === undefined || count === null || words(String(count)) === '' || words(String(count)) === '1';

/**
 * The stat block a person or a contents entry uses, as one name to compare: its plain id, or "<meta.id>:<id>" for a
 * required pack's (`statBlockRef`; 07, ZS-T9). A ref that names the file's own pack is its plain id. '' for none.
 */
function statBlockOf(entry, ownPack) {
  const ref = settingRefOf(entry, 'statBlock');
  if (!ref) return '';
  return refWords(ref.pack === ownPack ? { ...ref, pack: null } : ref);
}

/**
 * Each being written twice in a file (fxl-8): a person a place's `playerView.people` names and one of its `contents`
 * entries that use one stat block (`nameOf` gives each one's name for it) and carry the same words. `key` tells the
 * pairs apart; `note` is the pair's line.
 */
function twicePairs(file, nameOf) {
  if (!isObject(file) || !Array.isArray(file.locations)) return [];
  const npcs = new Map(list(file.npcs).filter((n) => isObject(n) && isText(n.id)).map((n) => [n.id.trim(), n]));
  const pairs = [];
  file.locations.forEach((place, p) => {
    if (!isObject(place)) return;
    const contents = list(place.contents);
    for (const person of list(isObject(place.playerView) ? place.playerView.people : []).filter(isObject)) {
      const npc = npcs.get(words(person.npcId));
      const statBlock = nameOf(npc);
      if (!npc || !statBlock) continue;
      const look = lookOf(isText(person.description) ? person.description : isObject(npc.playerView) ? npc.playerView.description : '');
      if (!look) continue;
      contents.forEach((entry, at) => {
        if (!isObject(entry) || nameOf(entry) !== statBlock) return;
        const same = isText(entry.appearance) ? lookOf(entry.appearance) === look : isOneBeing(entry.count);
        if (same) {
          pairs.push({
            key: `${p}/${npc.id.trim()}/${at}`,
            note: `locations: "${label(place)}": ${words(npc.name) || npc.id} (${npc.id}) is written as a person and as contents[${at}] ("${statBlock}"): one stat block, the same words; write the being once and keep one (07, contents).`,
          });
        }
      });
    }
  });
  return pairs;
}

const ownPackOf = (file) => (isObject(file) && isObject(file.meta) ? words(file.meta.id) : '');
/** The pairs one file shows by itself: its plain ids are its own. */
const ownPairs = (file) => twicePairs(file, (entry) => statBlockOf(entry, ownPackOf(file)));

/**
 * The notes on one being written twice (fxl-8): for each place, one per pair of a person its `playerView.people` names
 * and one of its `contents` entries that use one stat block and carry the same words. The person's stat block is the
 * one on their entry in `npcs` (07 §5); their look is the place's `description` of them, else their own. A contents
 * entry of one being with no `appearance` counts as the same words (SB-9); one of several with no look earns none, nor
 * does a person with no look at all (the app makes no piece of them, so nothing is listed twice). Never throws.
 */
export function beingTwiceNotes(file) {
  return ownPairs(file).map((pair) => pair.note);
}

/**
 * The same notes that only a stack shows (`--stack`, #2026): two names that find one stat block as the app's screens
 * find it. A ref that names its pack is found in that pack (`settingEntryOf`). A plain id is the entry with that id in
 * any pack, else the one that `replaces` it, in the file's own pack first, then in the app's stack order (`bookReader`,
 * src/app/placeLinesAtHand.ts). A pair the file's own check notes is left out. Each line starts with its pack's name.
 */
export function beingTwiceStackNotes(packs) {
  const metaOf = (file) => (isObject(file) && isObject(file.meta) ? file.meta : {});
  // `packs` is lowest first, so a later one has the higher priority.
  const order = stackOrder(packs.map(({ name, file }, i) => ({ packId: String(i), refId: packRefId(metaOf(file), name), priority: i, kind: metaOf(file).kind })));
  const refIds = new Map(order.map((pack) => [pack.packId, pack.refId]));
  // Each pack's entries as the app's reader made them, so a Markdown pack's count too.
  const entries = packs.flatMap((pack, i) => pack.entries.filter((e) => e.kind === 'statBlock').map((e) => ({ ...e, packId: String(i) })));
  const find = (ref, home) => {
    if (!ref || ref.pack !== null) return settingEntryOf(ref, order, entries, home);
    const now = resolveReplaced(entries, 'statBlock', ref.id);
    return now && settingEntryOf({ ...ref, id: now.packEntryId }, order, entries.filter((e) => e.packEntryId === now.packEntryId), home);
  };
  return packs.flatMap(({ name, file }, i) => {
    const nameOf = (entry) => {
      const found = find(settingRefOf(entry, 'statBlock'), String(i));
      return found ? refWords({ kind: 'statBlock', id: found.packEntryId, pack: refIds.get(found.packId) }) : '';
    };
    const noted = new Set(ownPairs(file).map((pair) => pair.key));
    return twicePairs(file, nameOf).flatMap((pair) => (noted.has(pair.key) ? [] : [`${name}: ${pair.note}`]));
  });
}

/**
 * The notes on a place's own activities (SC4; sl-8, sb-2; 07, A place's own activities): on any place, an Area's
 * included, a `playerActions` that is not a list; an entry that is not an object; and an activity with no `name` (it is
 * left out), no `text` (nothing to open) or an `id` another activity of the same place has. A rule in blocks is checked
 * by the rule text check (pack-rule-text.mjs), as the common actions' is. Never throws.
 */
export function placeActionNotes(file) {
  if (!isObject(file) || !Array.isArray(file.locations)) return [];
  const notes = [];
  for (const place of file.locations.filter(isObject)) {
    if (place.playerActions === undefined) continue;
    const where = `locations: "${label(place)}"`;
    if (!Array.isArray(place.playerActions)) {
      notes.push(`${where}: playerActions should be a list of activities, each { id, name, group?, text, source? } (07, A place's own activities).`);
      continue;
    }
    const seen = new Set();
    place.playerActions.forEach((action, at) => {
      const which = `${where}: playerActions[${at}]`;
      if (!isObject(action)) {
        notes.push(`${which} isn't an activity: write { id, name, group?, text, source? }.`);
        return;
      }
      if (!isText(action.name)) notes.push(`${which} has no name, so players never see it.`);
      const text = action.text;
      if (!(isText(text) || isObject(text))) notes.push(`${which} has no text, so it has no words to open.`);
      if (isText(action.id)) {
        const id = action.id.trim();
        if (seen.has(id)) notes.push(`${which}: the id "${id}" is another activity's of this place; give each its own.`);
        seen.add(id);
      }
    });
  }
  return notes;
}
