// A trait's words for the printed sheet (PRS4 of docs/specs/print-sheets.md): its text, and under it the rows of each
// table in it, one plain line a row. On paper nobody can open a table, so each of them is written out, and whatever
// can't be written has a line that says so.
import type { Trait } from '../modules/characters/bonuses.ts';
import type { PrintedCharacter } from '../modules/characters/filledPages.ts';
import type { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { pickColumns, readTable, resultOf, resultWords, rowLabel, rowText } from '../modules/expedition/tables.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { type RuleBlock, ruleTextParagraphs } from '../modules/library/ruleText.ts';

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

/** The line over the rows: the title, then the columns' names; the die stands for a first one with no name. */
function headLine(title: string, [first = '', ...rest]: readonly string[], die: string | null): string {
  const start = first.trim() || die;
  const columns = start ? rowLine([start, ...rest]) : rest.filter((name) => name.trim()).join('; ');
  return columns ? `${ended(title)} ${columns}`.trim() : title;
}

/** A table that the trait names by its id, from its own entry: every row with its count and its note. */
function namedTable(entry: { packEntryId: string; name: string; data: Record<string, unknown> }): string[] {
  const table = readTable(entry.packEntryId, entry.name, entry.data);
  if (!table) return [entry.name, SOMETHING_MISSING];
  const matrix = pickColumns(table);
  const rows = table.rows.map((row) => {
    const said = matrix.length > 0 ? matrix.map((column) => resultOf(table, row, column) ?? '') : [rowText(table, row, null)];
    const line = resultWords(rowLine([rowLabel(row), ...said]), row.count);
    return row.note ? `${ended(line)} ${row.note}` : line;
  });
  const unread = Array.isArray(entry.data.rows) && entry.data.rows.length > table.rows.length;
  return [headLine(table.name, ['', ...matrix], table.die), ...rows, ...(unread ? [SOMETHING_MISSING] : []), ...(table.note ? [table.note] : [])];
}

/** `tableOf`: a table's entry by its id. `isOff`: the campaign's options put that table out of play. */
export function traitWords(
  { name, note, noteBlocks, noteTables, noteCut }: Pick<Trait, 'name' | 'note' | 'noteBlocks' | 'noteTables' | 'noteCut'>,
  tableOf: ReturnType<typeof tableEntriesOf>,
  isOff: (tableId: string) => boolean = () => false,
): PrintedCharacter['traits'][number] {
  const isTable = ({ kind }: RuleBlock) => kind === 'table' || kind === 'tableRef';
  const blocks = ((noteBlocks ?? noteTables)?.blocks ?? []).flatMap((block): RuleBlock[] => (block.kind === 'box' ? [...(block.title ? [{ kind: 'p' as const, text: block.title }] : []), ...block.blocks] : [block]));
  const words = (some: RuleBlock[]) => ruleTextParagraphs({ blocks: some });
  const linesOf = (block: RuleBlock): string[] => {
    if (block.kind === 'table') return [headLine(block.title, block.columns, block.die), ...block.rows.map(rowLine)];
    if (block.kind !== 'tableRef') return words([block]);
    const entry = tableOf(block.tableId);
    return entry ? namedTable(entry) : isOff(block.tableId) ? [] : [NO_TABLE];
  };
  const at = blocks.findIndex(isTable);
  const lines = [...(at < 0 ? [] : blocks.slice(at).flatMap(linesOf)), ...(noteCut ? [SOMETHING_MISSING] : [])].map(plainLinks).filter((line) => line.trim());
  // A note that has no words has the trait's short text, as on the screen.
  const text = at < 0 || noteTables ? plainLinks(note) : words(blocks.slice(0, at)).join(' ');
  return { name, text, ...(lines.length > 0 ? { lines } : {}) };
}
