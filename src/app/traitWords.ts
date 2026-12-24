// A trait's words for the printed sheet (PRS4 of docs/specs/print-sheets.md): its text, a line for each block of it with
// its bold words, and the rows of each table in it, one plain line a row. On paper nobody can open a table, so each of
// them is written out, and whatever can't be written has a line that says so.
import type { Trait } from '../modules/characters/bonuses.ts';
import type { PrintedCharacter, TraitLine } from '../modules/characters/filledPages.ts';
import type { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { pickColumns, readTable, resultOf, resultWords, rowLabel, rowText } from '../modules/expedition/tables.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';

/** In the place of a table that the character's player may not read, or that no pack in play has. */
export const NO_TABLE = 'A table belongs here. Ask your GM for it.';
/** After what the app could not read: a row, a table, a paragraph. */
export const SOMETHING_MISSING = 'Something is missing here. Ask your GM for it.';

/** Words with a full stop, unless they end with a mark of their own. */
const ended = (words: string) => (/[.:!?]$/.test(words) || !words ? words : `${words}.`);

/** A row as one line: "1-2: Mist", "Level 3: 40 ft; twice a day". An empty cell before another is a dash. */
function rowLine(cells: readonly string[]): string {
  const last = cells.findLastIndex((cell) => cell.trim());
  const [first, ...rest] = cells.slice(0, last + 1).map((cell) => cell.trim() || '–');
  return rest.length > 0 ? `${first}: ${rest.join('; ')}` : (first ?? '');
}

const plain = (text: string): TraitLine => ({ lead: '', text });
const row = (text: string): TraitLine => ({ lead: '', text, row: true });

/** The line over the rows: the title, then the columns' names; the die stands for a first one with no name. */
function headLine(title: string, [first = '', ...rest]: readonly string[], die: string | null): TraitLine {
  const start = first.trim() || die;
  return { lead: title, text: start ? rowLine([start, ...rest]) : rest.filter((name) => name.trim()).join('; '), row: true };
}

/** A table that the trait names by its id, from its own entry: every row with its count and its note. */
function namedTable(entry: { packEntryId: string; name: string; data: Record<string, unknown> }): TraitLine[] {
  const table = readTable(entry.packEntryId, entry.name, entry.data);
  if (!table) return [headLine(entry.name, [], null), row(SOMETHING_MISSING)];
  const matrix = pickColumns(table);
  const rows = table.rows.map((read) => {
    const { note } = read;
    const said = matrix.length > 0 ? matrix.map((column) => resultOf(table, read, column) ?? '') : [rowText(table, read, null)];
    const line = resultWords(rowLine([rowLabel(read), ...said]), read.count);
    return note ? `${ended(line)} ${note}` : line;
  });
  const unread = Array.isArray(entry.data.rows) && entry.data.rows.length > table.rows.length;
  return [headLine(table.name, ['', ...matrix], table.die), ...[...rows, ...(unread ? [SOMETHING_MISSING] : []), ...(table.note ? [table.note] : [])].map(row)];
}

/** `tableOf`: a table's entry by its id. `isOff`: the campaign's options put that table out of play. */
export function traitWords(
  { name, note, noteBlocks, noteTables, noteCut }: Pick<Trait, 'name' | 'note' | 'noteBlocks' | 'noteTables' | 'noteCut'>,
  tableOf: ReturnType<typeof tableEntriesOf>,
  isOff: (tableId: string) => boolean = () => false,
): PrintedCharacter['traits'][number] {
  const linesOf = (block: RuleBlock): TraitLine[] => {
    switch (block.kind) {
      case 'h':
        return [{ lead: block.text, text: '' }];
      case 'lead':
        return [{ lead: block.lead, text: block.text }];
      case 'list':
        return block.items.map((item, i) => plain(`${block.numbered ? `${i + 1}.` : '•'} ${item}`));
      case 'table':
        return [headLine(block.title, block.columns, block.die), ...block.rows.map((cells) => row(rowLine(cells)))];
      case 'tableRef': {
        const entry = tableOf(block.tableId);
        return entry ? namedTable(entry) : isOff(block.tableId) ? [] : [row(NO_TABLE)];
      }
      case 'box':
        return [{ lead: block.title ?? '', text: '' }, ...block.blocks.flatMap(linesOf)];
      default:
        return [plain(block.text)];
    }
  };
  // Plain words have a line for each paragraph, as on the screen. A note that has no words has the trait's short text.
  const own = noteBlocks ? noteBlocks.blocks.flatMap(linesOf) : [...note.split(/\n\s*\n/).map(plain), ...(noteTables?.blocks ?? []).flatMap(linesOf)];
  const all = [...own, ...(noteCut ? [row(SOMETHING_MISSING)] : [])].map((line) => ({ ...line, lead: plainLinks(line.lead).trim(), text: plainLinks(line.text).trim() })).filter((line) => line.lead || line.text);
  // The first words stand beside the trait's name; a list keeps its items under each other.
  const beside = noteBlocks?.blocks[0]?.kind !== 'list' && all[0] && !all[0].lead && !all[0].row ? all[0].text : '';
  const lines = beside ? all.slice(1) : all;
  return { name, text: beside, ...(lines.length > 0 ? { lines } : {}) };
}
