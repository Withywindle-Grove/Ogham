// The pack checker's notes on the title players read over a table row the GM shows (#2092; 07 §2, "The title players read
// over a shown table row"): `playerView.title` on a table in a place's book text, `playerView.name` on a table of the
// pack named there by id (`tableRef`). Of each such table whose rows the GM can show (a block that is a row, bookRows.ts):
// - one with no title for players: a reminder of what players read. The same words again as the title for players say
//   that the writer looked, and clear the note;
// - one whose title for players can't be used (not words, over 200 characters, kept for the GM by `gmOnly`, or not where
//   the app reads it: a `playerView` that is no object, or the key of the other kind of table), or that has none and whose `gmOnly` keeps the name: players get no title.
// A table of the pack gets one note, whatever the number of places that name it. Silent for a table marked
// `"gmOnly": false` (players read it whole) and for a `tableRef` to another pack's table: the title is that pack's to write, and its own
// check names the table only when one of its own places does.
// Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-table-titles.test.mjs.
import { bookRowsOf } from '../src/modules/expedition/bookRows.ts';
import { plainLinks } from '../src/modules/library/linkMarks.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');

/** What is off with the title players read; null for nothing. `key`: where in `playerView` the pack writes it. */
function titleNote(printed, view, key, gmOnly) {
  const field = `playerView.${key}`;
  if (view !== undefined && view !== null && (!isObject(view) || (!(key in view) && ('title' in view || 'name' in view)))) return `the title for players goes in ${field} here; until then players get no title over a row the GM shows.`;
  const forPlayers = isObject(view) ? view[key] : undefined;
  const kept = (name) => Array.isArray(gmOnly) && gmOnly.includes(name);
  if (forPlayers === undefined || forPlayers === null || (typeof forPlayers === 'string' && !forPlayers.trim())) {
    if (kept('name')) return `gmOnly keeps the name and there is no ${field}; players get no title over a row the GM shows.`;
    return `players read ${isText(printed) ? `"${plainLinks(printed).trim()}" and ` : ''}the column heads over each row the GM shows. If the title tells a secret, write a ${field}; if a head does, take the block's id off. The same words again as the ${field} say that you looked.`;
  }
  const words = typeof forPlayers === 'string' ? plainLinks(forPlayers).trim() : '';
  if (!words || [...words].length > 200 || kept('playerView')) return `${field} should be words, 200 characters or fewer, and not kept by gmOnly; until then players get no title over a row the GM shows.`;
  return null;
}

/** One file's notes on the titles players read over its tables' rows. */
export function tableTitleNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  /** The places that name each table of the pack, by the table. */
  const named = new Map();
  const tables = listOf(file.tables).filter(isObject);
  const tableOf = (id) => tables.find((t) => isText(t.id) && t.id.trim() === id) ?? tables.find((t) => listOf(t.replaces).includes(id));
  for (const place of listOf(file.locations).filter(isObject)) {
    const blocks = isObject(place.gm) && isObject(place.gm.text) ? listOf(place.gm.text.blocks) : [];
    // The app's own reader says which blocks are rows; read without the place's source, which it would add as a block.
    for (const { id, block } of bookRowsOf({ gm: place.gm }, [])) {
      if (id === null) continue;
      if (block.kind === 'tableRef') {
        const table = tableOf(block.tableId);
        if (table && table.gmOnly !== false) named.set(table, (named.get(table) ?? new Set()).add(place));
      } else if (block.kind === 'table') {
        // The reader drops the title for players: the first block it reads as this row holds it.
        const raw = blocks.find((b) => bookRowsOf({ gm: { text: { blocks: [b] } } }, [])[0]?.id === id);
        const note = titleNote(raw.table.title, raw.table.playerView, 'title', undefined);
        if (note) notes.push(`locations: "${label(place)}": gm.text block ${blocks.indexOf(raw) + 1}: ${note}`);
      }
    }
  }
  for (const [table, places] of named) {
    const note = titleNote(table.name === table.id ? undefined : table.name, table.playerView, 'name', table.gmOnly);
    if (note) notes.push(`tables: "${label(table)}" (named in the text of ${places.size === 1 ? '1 place' : `${places.size} places`}): ${note}`);
  }
  return notes;
}
