// The pack checker on the setting's spell-book rule (#2094, point 7; 07 Options, `ruleKey: "spell-books"`), its advanced
// choices read as the app reads them (src/modules/characters/spellBookRule.ts). The app drops what it can't find and says
// nothing: copying a spell then has no roll, a book has no cap, and creation asks for the class's own number of first spells.
//   an error  a choice whose `tableId` names no table of the pack, or whose `chanceColumn`, `capColumn` or `firstSpellsColumn` is
//             no column of it; a `firstSpellsColumn` in a table that players can't read
//   a note    an advanced choice with no `tableId`, `ability` or `chanceColumn`: the app shows no copy chance; its table
//             kept for the GM (no `"gmOnly": false`): a player sees no copy chance, and no cap is kept (#2225)
//
// Used by scripts/pack-ruled-fields.mjs; tested in scripts/pack-spell-books.test.mjs with invented packs.
import { SPELL_BOOKS_RULE_KEY, spellBookKindOf } from '../src/modules/characters/spellBookRule.ts';
import { readTable } from '../src/modules/expedition/tables.ts';
import { ofKindByRef } from '../src/modules/library/stack.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value.filter(isObject) : []);

/** The columns the choice names, each with what the app lacks without it. */
const COLUMNS = { chanceColumn: 'copy chance', capColumn: 'cap', firstSpellsColumn: 'number of first spells' };

/** Every finding on the advanced choices of the spell-book rule, `{ level: 'error' | 'note', text }`. */
export function spellBookFindings(file) {
  if (!isObject(file)) return [];
  const tables = listOf(file.tables).filter((t) => isText(t.id)).map((data) => ({ kind: 'table', packEntryId: data.id.trim(), data }));
  return listOf(file.options)
    .filter((option) => option.ruleKey === SPELL_BOOKS_RULE_KEY)
    .flatMap((option) => listOf(option.choices).filter((c) => isText(c.id) && spellBookKindOf(c.id, option.choices) === 'advanced').flatMap((choice) => {
      const at = `options: "${option.id ?? option.name}": choice "${choice.id}"`;
      const left = ['tableId', 'ability', 'chanceColumn'].filter((key) => !isText(choice[key]));
      const found = left.length > 0 ? [{ level: 'note', text: `${at} is the advanced spell-book rule and gives no ${left.join(', no ')}, so the app shows no copy chance (07, Spell books).` }] : [];
      if (!isText(choice.tableId)) return found;
      const table = ofKindByRef(tables, 'table', choice.tableId);
      if (!table) return [...found, { level: 'error', text: `${at}: tableId "${choice.tableId}" names no table in this pack, so the app shows no copy chance and no cap (07, Spell books).` }];
      // A table with no row the app can read has its own note; its columns can't be told here.
      const columns = readTable(table.packEntryId, '', table.data)?.columns;
      if (!columns) return found;
      for (const [key, lost] of Object.entries(COLUMNS).filter(([k]) => isText(choice[k]))) {
        if (columns.some((c) => c.toLowerCase() === choice[key].trim().toLowerCase())) continue;
        found.push({ level: 'error', text: `${at}: ${key} "${choice[key]}" is no column of table "${table.packEntryId}" (${columns.join(', ') || 'it has none'}), so the app shows no ${lost} (07, Spell books).` });
      }
      if (table.data.gmOnly === false) return found;
      if (!isText(choice.firstSpellsColumn)) found.push({ level: 'note', text: `${at}: table "${table.packEntryId}" is the GM's alone (no "gmOnly": false), so a player sees no copy chance and a book has no cap (07, Spell books).` });
      else found.push({ level: 'error', text: `${at}: firstSpellsColumn is in table "${table.packEntryId}", which is the GM's alone (no "gmOnly": false), so a player is asked for the class's own number of first spells (07, Spell books).` });
      return found;
    }));
}
