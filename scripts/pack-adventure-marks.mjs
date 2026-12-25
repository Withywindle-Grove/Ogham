// Three marks of an adventure in the pack checker (spec adventure-format, B2, #373; 07 Adventure packs §3, §5, §7,
// §7a): a person's `canJoin`, a route's `added` (and its `locked` and `onlyAfter`, EB1, #798; and `stuck`, #1791), and the `givenAt` of a rumour row or an adventure hook. Each is read by
// the app's own reader (packPeople.ts, routes.ts, rumours.ts, adventureHooks.ts) and kept as the GM's; none reaches a
// player. Notes only: nothing blocks an import, and the exit code stays. The list of added links per Area is
// `areaAddedLinks` (scripts/pack-areas.mjs), which reads Areas through `areaOf`.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-adventure-marks.test.mjs with invented packs.

import { readAdventureHooks } from '../src/modules/library/adventureHooks.ts';
import { settingRefOf } from '../src/modules/expedition/settingEntries.ts';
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
    else if (joinAs === 'pet' && !settingRefOf(person, 'statBlock')) notes.push(`${where}: canJoin is "pet" but ${isText(person.statBlockRef) ? `its statBlockRef ${JSON.stringify(person.statBlockRef)} names no stat block (write "<pack id>:<id>")` : 'it has no statBlockId'}; a pet needs its stat block.`);
  }

  // A link the Pack Creator drew where the book draws none (07 §3, lb-21): only a plain true is the mark.
  // A lock and a way the GM opens (07 §3, `locked` and `onlyAfter`; G-173, G-177; EB1, #798): their shapes, a key that
  // names no item, and `onlyAfter` beside `opensAfter`. A key a required pack may hold is the stack's check (the one
  // walk, packReferences, names it when no pack of the stack has it).
  const items = new Set(listOf(file, 'items').filter((i) => isText(i.id)).map((i) => i.id.trim()));
  const requires = Array.isArray(file.meta?.requires) && file.meta.requires.length > 0;
  for (const route of listOf(file, 'routes')) {
    const where = `routes: "${label(route)}"`;
    if (route.added !== undefined && route.added !== true) notes.push(`${where}: added should be true (a link the book doesn't draw) or left out; ${JSON.stringify(route.added)} is read as the book's own link.`);
    if (route.locked !== undefined) {
      if (!isObject(route.locked)) notes.push(`${where}: locked should be { "keyItemId", "note" } (either may be left out); it is read as not locked.`);
      else if (route.locked.keyItemId !== undefined && !isText(route.locked.keyItemId)) notes.push(`${where}: locked.keyItemId should be an item's id; the lock is read with no key.`);
      else if (isText(route.locked.keyItemId) && !items.has(route.locked.keyItemId.trim()) && !requires)
        notes.push(`${where}: locked.keyItemId "${route.locked.keyItemId.trim()}" isn't an item in this pack; the lock names a key no one can carry.`);
    }
    // A door the book calls stuck (07 §3, `stuck`; G-314).
    const isDoor = route.type === 'door' || route.type === 'secret';
    if (route.stuck !== undefined) {
      if (route.stuck !== true) notes.push(`${where}: stuck should be true (a door the book calls stuck) or left out; ${JSON.stringify(route.stuck)} is read as not stuck.`);
      else if (!isDoor) notes.push(`${where}: stuck is only for a route of type "door" or "secret"; it is not read here.`);
      else if (isObject(route.locked)) notes.push(`${where}: has both locked and stuck; the door is read as locked.`);
    }
    if (route.onlyAfter !== undefined && !isObject(route.onlyAfter)) notes.push(`${where}: onlyAfter should be { "note" } (the words for what opens it); it is read as a way that is always there.`);
    if (route.onlyAfter !== undefined && route.opensAfter !== undefined) notes.push(`${where}: has both onlyAfter (the GM opens it) and opensAfter (a visit opens it); keep one.`);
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
