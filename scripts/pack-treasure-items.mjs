// Treasure tied to its item (A-I1, lb-24; spec adventure-format, B5, ticket #376): every treasure line that names an
// item carries its `itemId` (07 Adventure packs §2). The app reads `itemId` alone (⚑ B-4 ruled A, 2026-12-01): a line
// that names an item by its words only is a one-off in the hoard, found by no one. So `pack:check` warns on a treasure
// line (a location's `treasure`, a table row's `treasure`) with no `itemId` whose words hold an item's name, from the
// pack itself or, with `--stack`, from another pack of the stack.
// Names are compared by the rule the checker already uses for same-named entries (`sameNameKey`, sn-1): capitals and
// spaces don't count. A line matches an item when its words are the name, or hold it as whole words ("a tarnished
// Lantern of Wardens" holds "Lantern of Wardens"; "Lanterns" doesn't hold "Lantern"). Warnings: the exit code stays.
import { plainLinks } from '../src/modules/library/linkMarks.ts';
import { sameNameKey } from '../src/modules/library/namesakes.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every treasure line of a pack file, with where it is: a location's `treasure`, then each table row's (as the other treasure notes read them). */
function treasureLines(file) {
  if (!isObject(file)) return [];
  const lines = [];
  const list = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
  for (const loc of list(file.locations)) {
    list(loc.treasure).forEach((entry, t) => lines.push({ at: `locations: "${label(loc)}": treasure ${t + 1}`, entry }));
  }
  for (const table of list(file.tables)) {
    list(table.rows).forEach((row, r) => list(row.treasure).forEach((entry, t) => lines.push({ at: `tables: "${label(table)}", row ${r + 1}: treasure ${t + 1}`, entry })));
  }
  return lines;
}

/** Whether a line's words hold a name as whole words, both read by `sameNameKey`. */
function holdsName(lineKey, nameKey) {
  if (nameKey === '') return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${escape(nameKey)}(?![\\p{L}\\p{N}])`, 'u').test(lineKey);
}

/**
 * One warning per treasure line with no `itemId` and each item its words name. `packs` are `{ name, file, entries }`
 * as the checker holds them (items are the reader's entries of kind `item`). Checked alone, a pack's lines are matched
 * against its own items. With `across` (`--stack`), each pack's lines are matched against the other packs' items only
 * (its own were said when it was checked alone), and both packs are named.
 */
export function treasureItemNotes(packs, { across = false } = {}) {
  const known = packs.flatMap((pack) =>
    (pack.entries ?? []).filter((e) => e.kind === 'item').map((e) => ({ key: sameNameKey(e.name), name: String(e.name).trim(), id: e.packEntryId, pack })),
  );
  const notes = [];
  for (const pack of packs) {
    const items = known.filter((k) => (across ? k.pack !== pack : k.pack === pack));
    for (const { at, entry } of treasureLines(pack.file)) {
      // A line naming its item by reference (`itemRef`, `<pack id>:<id>`; ZS-T9) is tied too.
      if (isText(entry.itemId) || isText(entry.itemRef) || !isText(entry.text)) continue;
      const words = plainLinks(entry.text).trim();
      const lineKey = sameNameKey(words);
      for (const item of items.filter((k) => holdsName(lineKey, k.key))) {
        const where = across ? `${pack.name}: ` : '';
        const from = across ? `, from ${item.pack.name}` : '';
        notes.push(`${where}${at}: "${words}" has no itemId, and its words name the item "${item.name}" (${item.id}${from}). If it is that item, give it "itemId": "${item.id}": the app reads the itemId alone, so without it the hoard hands out a one-off by its words.`);
      }
    }
  }
  return notes;
}
