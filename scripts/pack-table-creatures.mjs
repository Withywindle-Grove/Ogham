// The pack checker's note on a table row that names a creature and brings no stat block (#2368; 07, an encounter table's rows): the
// book prints a creature in bold where its stat block belongs with it, so a row of a table with a die whose words hold a
// link to a stat block or a person, or words in bold (`[[mark:b|…]]`), should carry `statBlockId`, `statBlockRef` or
// `statBlockIds`. Silent for a row that names a person (`npcId`, whose own entry has the stat block), and for bold words
// that are a link to something else (an item, a place, a spell …). The checker can't tell a creature from another bold
// word, so its note asks. Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-table-creatures.test.mjs.
import { readTable, rowLabel, rowMarked } from '../src/modules/expedition/tables.ts';
import { textRuns } from '../src/modules/library/linkMarks.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value) => (Array.isArray(value) ? value : []);
const CREATURE_LINKS = new Set(['statBlock', 'npc']);

/** The creatures a row's words seem to name: a link to a stat block or a person, or bold words that link to nothing. */
const creaturesIn = (words) => textRuns(words).filter(({ link, style }) => (link ? CREATURE_LINKS.has(link.kind) : style.includes('b')));

/** One file's notes on the creatures of its tables' rows. */
export function tableCreatureNotes(file) {
  if (!isObject(file)) return [];
  return listOf(file.tables).filter(isObject).flatMap((entry) => {
    const table = readTable(String(entry.id ?? ''), String(entry.name ?? ''), entry);
    if (!table?.die) return [];
    // `readTable` leaves out a row it can't read, so what a row says of a person is asked of the rows as written.
    const people = new Set(listOf(entry.rows).filter((row) => isObject(row) && row.npcId).map((row) => row.result));
    return table.rows.flatMap((row) => {
      if (row.statBlockId || row.statBlockRef || row.creatures.length > 0 || people.has(row.result)) return [];
      const named = creaturesIn(rowMarked(table, row, null)).map(({ text }) => `"${text.trim()}"`);
      if (named.length === 0) return [];
      return [`tables: "${table.id}" row ${rowLabel(row) || '(no number)'}: ${[...new Set(named)].join(', ')} ${named.length === 1 ? 'is' : 'are'} linked or in bold and the row has no stat block; if that is a creature, give the row its statBlockId or statBlockIds.`];
    });
  });
}
