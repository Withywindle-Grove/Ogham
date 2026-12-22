// PF7 of spec pack-format-for-the-scene (#1563; P7, P8, P9): the pack checker's notes on a hook's giver and on a
// rumours table's roll line. A hook with both `giverNpcId` and `giver` (the person is the giver; `giver` is not read);
// a `giver.placeId` naming no place of the pack; a rumours table with no `description`, its roll line in the book's
// words. The shape of `suits` and `giver` is the importer's to say (src/modules/library/adventureHooks.ts; its notes
// are the import's warnings, which the checker prints), and a `rulesFor` outside "gear" and "adventuring" is said by
// the reader of the mark (src/modules/library/rulesFor.ts), so neither is said twice here. Notes only: the exit code
// stays.
//
// Used by scripts/pack-scene-format.mjs; tested in scripts/pack-pf7-hooks-rumours.test.mjs on the invented test pack.
import { readAdventureHooks } from '../src/modules/library/adventureHooks.ts';
import { isRumoursTable } from '../src/modules/library/rumours.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');

/** The PF7 notes on one file: plain lines, empty when all is as 07 says. Never throws. */
export function hookRumourNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  const places = new Set(listOf(file, 'locations').filter((l) => isText(l.id)).map((l) => l.id.trim()));
  const raw = new Map(listOf(file, 'adventureHooks').filter((h) => isText(h.id)).map((h) => [h.id.trim(), h]));
  for (const hook of readAdventureHooks(file).hooks) {
    const where = `adventureHooks: "${hook.id}"`;
    const written = raw.get(hook.id);
    if (hook.giverNpcId && written && written.giver !== undefined && written.giver !== null)
      notes.push(`${where}: has both giverNpcId and giver; the person is the giver and giver is not read. Keep one.`);
    if (hook.giver?.placeId && !places.has(hook.giver.placeId))
      notes.push(`${where}: giver.placeId "${hook.giver.placeId}" isn't a place in this pack; the giver is read with no place.`);
  }
  for (const table of listOf(file, 'tables').filter((t) => isRumoursTable(t))) {
    if (!isText(table.description))
      notes.push(`tables: "${label(table)}": a rumours table should have a description, its roll line in the book's words (the roll, its modifier, its reroll rule); the GM rolls it with none.`);
  }
  return notes;
}
