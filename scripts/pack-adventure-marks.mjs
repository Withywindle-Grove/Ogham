// Three marks of an adventure in the pack checker (spec adventure-format, B2, #373; 07 Adventure packs §3, §5, §7,
// §7a): a person's `canJoin`, a route's `added`, and the `givenAt` of a rumour row or an adventure hook. Each is read by
// the app's own reader (packPeople.ts, routes.ts, rumours.ts, adventureHooks.ts) and kept as the GM's; none reaches a
// player. Notes only: nothing blocks an import, and the exit code stays. The list of added links per Area is
// `areaAddedLinks` (scripts/pack-areas.mjs), which reads Areas through `areaOf`.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-adventure-marks.test.mjs with invented packs.

import { readAdventureHooks } from '../src/modules/library/adventureHooks.ts';
import { canJoinOf, JOIN_AS } from '../src/modules/library/packPeople.ts';
import { isRumoursTable } from '../src/modules/library/rumours.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const listOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);

/** The notes on a file's three marks: plain lines, empty when all is as 07 says. Never throws. */
export function adventureMarkNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  const places = new Set(listOf(file, 'locations').filter((l) => isText(l.id)).map((l) => l.id.trim()));

  // A person who can join the party (07 §5): one of three words; a pet needs its stat block.
  for (const person of listOf(file, 'npcs')) {
    if (person.canJoin === undefined) continue;
    const where = `npcs: "${label(person)}"`;
    const joinAs = canJoinOf(person);
    if (joinAs === null) notes.push(`${where}: canJoin ${JSON.stringify(person.canJoin)} isn't one of ${JOIN_AS.join(', ')}; it is read as none.`);
    else if (joinAs === 'pet' && !isText(person.statBlockId)) notes.push(`${where}: canJoin is "pet" but it has no statBlockId; a pet needs its stat block.`);
  }

  // A link the Pack Creator drew where the book draws none (07 §3, lb-21): only a plain true is the mark.
  for (const route of listOf(file, 'routes')) {
    if (route.added !== undefined && route.added !== true) notes.push(`routes: "${label(route)}": added should be true (a link the book doesn't draw) or left out; ${JSON.stringify(route.added)} is read as the book's own link.`);
  }

  // Where a rumour is heard or a hook given (07 §7, §7a): one place of the pack, or none (anywhere).
  const givenAtNote = (where, value) => {
    if (value === undefined || value === null) return;
    if (!isText(value)) notes.push(`${where}: givenAt should be a place's id; it is read as anywhere.`);
    else if (!places.has(value.trim())) notes.push(`${where}: givenAt "${value.trim()}" isn't a place in this pack; it is read as written, and names nowhere.`);
  };
  for (const table of listOf(file, 'tables').filter((t) => isRumoursTable(t))) {
    for (const row of (Array.isArray(table.rows) ? table.rows : []).filter(isObject)) {
      const range = row.min === row.max ? `${row.min}` : `${row.min}–${row.max}`;
      givenAtNote(`tables: "${label(table)}": row ${range}`, row.givenAt);
    }
  }
  // A hook's givenAt that isn't words is the importer's note (adventureHooks.ts), printed with its warnings.
  for (const hook of readAdventureHooks(file).hooks) {
    if (hook.givenAt) givenAtNote(`adventureHooks: "${hook.id}"`, hook.givenAt);
  }
  return notes;
}
