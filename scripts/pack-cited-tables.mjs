// The pack checker's warnings for a rule that cites a table (#2530; Francis, 29 Dec 2026: "when rules cite a table, the
// table should be included in the sheet"). The app draws a table where the pack puts it and never looks for one by its
// name, so the pack's text must hold it. Three warnings, never an error:
//   1. a class's or a kindred's ability, or a spell, whose words cite a table and that holds none (`table`, `tableRef`,
//      `tableId` or `turningTableId`);
//   2. a `table` written out in words that players read, with the name of a table of this pack that is the GM's (no
//      `"gmOnly": false`): by `tableRef` the database keeps its rows and its title from players;
//   3. a `tableRef` in an ability or a spell to a table by level: drawn by its id it has no head "Level", so the row of
//      the character's own level is not bold.
// A word alone is no proof: "sits at a table" cites none, so the first looks for the ways a book cites one (CITES).
//
// Used by scripts/pack-format.mjs; its tests beside it use invented packs.
import { linksIn, plainLinks } from '../src/modules/library/linkMarks.ts';
import { rangeOf } from '../src/modules/expedition/tables.ts';
import { abilitiesIn, playerActionTextFields, ruleTextFields, skillNoteFields, spellNoteFields, spreadTextFields, traitNoteFields } from './pack-rule-text.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const list = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.name) ? entry.name.trim() : isText(entry.id) ? entry.id.trim() : '(no name)');
const sameWords = (text) => plainLinks(text).trim().replace(/\s+/g, ' ').toLowerCase();

/** The ways a book cites a table: "see the … table", "in the table", "the table below", "the Reed Signs table", "table 4". */
const CITES = [
  /\b(?:see|consult|consulting|refer to|check|rolls? on|rolled on|rolling on|according to|depending on|(?:given|shown|listed|indicated) (?:in|by|on)|as per) (?:the|this|that|its|their|one of the)(?: [^\s.,;:!?]+){0,7} tables?\b/i,
  /\b(?:using|uses?|in|per) (?:the|this|that) tables?\b/i,
  /\bsee tables?\b/i,
  /\btables? (?:opposite|below|above|overleaf|shows?|gives?|lists?|on (?:the (?:next|facing|opposite|previous|following) page|pages?\b|pp?\.))/i,
  /\b(?:following|accompanying|advancement|progression) tables?\b/i,
  // A table by its name, never a sentence's first word ("Wooden tables may be broken").
  /(?<=[\p{L},] )(?!(?:The|A|An|This|That|Each|Every|No|Any|His|Her|Its|Their|Your|At|On|Under)\b)\p{Lu}[\p{L}’'-]+ [Tt]ables?\b/u,
  /\btable \d/i,
];

/** Every value under a key anywhere inside a value, with its path. */
function found(value, key, path = '', out = []) {
  if (Array.isArray(value)) value.forEach((v, i) => found(v, key, `${path}[${i}]`, out));
  else if (isObject(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (k === key) out.push({ path: `${path}.${k}`, value: v });
      found(v, key, `${path}.${k}`, out);
    }
  }
  return out;
}

/** The words of a text that may cite a table: every string in it but a table's own, an id and the source line. */
function wordsOf(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(wordsOf);
  return isObject(value) ? Object.entries(value).flatMap(([key, v]) => (key === 'table' || key === 'tableRef' || key === 'source' ? [] : wordsOf(v))) : [];
}

const cites = (text) => {
  const plain = plainLinks(text).replace(/\s+/g, ' ');
  return CITES.some((way) => way.test(plain)) || linksIn(text).some((link) => link.kind === 'table');
};
const holdsTable = (value) => found(value, 'table').some((t) => isObject(t.value)) || ['tableRef', 'tableId', 'turningTableId'].some((key) => found(value, key).some((t) => isText(t.value)));

/** The pack's table that an id names. */
const tableNamed = (file, id) => list(file.tables).find((table) => isObject(table) && isText(table.id) && table.id.trim() === id.trim()) ?? null;

/** A table by level: no die, and a level or a span of levels at the start of every row, by its rows' `level` or by its name. */
function byLevel(table) {
  const rows = list(table.rows).filter(isObject);
  if (isText(table.die) || isText(table.roll) || rows.length === 0) return false;
  if (rows.every((row) => rangeOf(row.level) !== null)) return true;
  return /\b(?:levels?|advancement|progression)\b/i.test(label(table)) && rows.every((row) => Number.isInteger(row.min) || rangeOf(row.key) !== null);
}

/** The texts of a part's reference panels that players may open, as [path, value]. */
const openPanelTexts = (file, part) =>
  list(file[part]).flatMap((entry, i) =>
    list(isObject(entry) ? entry.gmReference : null).flatMap((panel, j) =>
      isObject(panel) && (panel.gmOnly === undefined || panel.gmOnly === false) ? list(panel.entries).flatMap((row, k) => (isObject(row) ? [[`${part}[${i}].gmReference[${j}].entries[${k}].text`, row.text]] : [])) : [],
    ),
  );

/** The texts players read, as [path, value]: never a place's words for the GM, nor a rule or a panel kept for the GM. */
function playersTexts(file) {
  const openRules = ruleTextFields(file).filter(([path]) => {
    const at = /^locations\[(\d+)\]\.rules\[(\d+)\]\.text$/.exec(path);
    return at !== null && file.locations[at[1]].rules[at[2]].gmOnly !== true;
  });
  return [...openRules, ...openPanelTexts(file, 'rulesSets'), ...openPanelTexts(file, 'adventures'), ...traitNoteFields(file), ...skillNoteFields(file), ...playerActionTextFields(file), ...spreadTextFields(file), ...spellNoteFields(file)];
}

/** Each ability and spell with its words. */
const abilitiesAndSpells = (file) => [
  ...abilitiesIn(file).map(({ path, ability }) => ({ path, entry: ability, texts: [ability.note] })),
  ...list(file.spells).flatMap((spell, i) => (isObject(spell) ? [{ path: `spells[${i}]`, entry: spell, texts: [spell.notes, isObject(spell.reversed) ? spell.reversed.text : undefined] }] : [])),
];

/** The warnings of a pack's cited tables, each a sentence with its place. */
export function citedTableNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  for (const { path, entry, texts } of abilitiesAndSpells(file)) {
    const at = `${path} ("${label(entry)}")`;
    if (!holdsTable(entry) && texts.flatMap(wordsOf).some(cites)) {
      notes.push(`${at}: its words cite a table and it holds none. Put the table straight after the words that cite it, as a table block; one that is the GM's goes in by tableRef.`);
    }
    for (const ref of texts.flatMap((text) => found(text, 'tableRef'))) {
      const table = isText(ref.value) ? tableNamed(file, ref.value) : null;
      // A GM's table stays by its id, whatever its rows: written out, players would get it.
      if (table?.gmOnly === false && byLevel(table)) {
        notes.push(`${at}: the tableRef "${ref.value.trim()}" names a table by level. Drawn by its id it has no head "Level", so the row of the character's own level isn't bold; write it out as a table block whose first column is "Level".`);
      }
    }
  }
  const gmTables = new Map(list(file.tables).flatMap((table) => (isObject(table) && table.gmOnly !== false && isText(table.name) ? [[sameWords(table.name), table]] : [])));
  for (const [path, value] of playersTexts(file)) {
    for (const { path: inside, value: table } of found(value, 'table')) {
      const gms = isObject(table) && isText(table.title) ? gmTables.get(sameWords(table.title)) : undefined;
      if (gms) notes.push(`${path}${inside} ("${table.title.trim()}"): players read this table, and the pack's table "${label(gms)}" (${isText(gms.id) ? gms.id.trim() : 'no id'}) is the GM's. Name it by tableRef, so that players get neither its rows nor its title; or, where the book gives it to players, write "gmOnly": false on the pack's table.`);
    }
  }
  return notes;
}
