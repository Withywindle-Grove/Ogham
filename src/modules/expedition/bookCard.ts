// A place's book text as the Scene's card sets it out (#1671; scene-build SB3; page 97, 97-G1 and 97-H2): the rows
// `bookRowsOf` reads, in the card's order, each list under the words it belongs to, the source lines at the foot, and
// what a table's rows and a row's eye are called. The words stay the pack's. Pure.
import { plainLinks } from '../library/linkMarks.ts';
import type { BookRow } from './bookRows.ts';
import { tableBlock, type TableEntry } from './placeRules.ts';
import { readTable } from './tables.ts';

/** One part of the card: a row, and the lists that stand under it. */
export interface BookCardPart<E> {
  /** The row's place in the book's text: a key for the screen. */
  at: number;
  row: BookRow<E>;
  under: { at: number; row: BookRow<E> }[];
}

export interface BookCard<E> {
  parts: BookCardPart<E>[];
  /** The book's page, at the foot. */
  sources: string[];
}

/** Where a row stands (SB3): read aloud, the narrative, the danger, the place's rules, people, items, tables. */
function rankOf(row: BookRow<unknown>): number {
  if (row.aloud) return 0;
  const { kind } = row.block;
  if (kind === 'table' || kind === 'tableRef') return 6;
  if (kind !== 'box') return 1;
  if (row.named) return 4;
  switch (row.tap?.kind) {
    case 'fight':
      return 2;
    case 'npc':
      return 4;
    case 'item':
      return 5;
    case 'rule':
    case 'hoard':
    case undefined:
      return 3;
  }
}

/**
 * The card of a place's rows. A heading starts a part of the text of its own, so nothing leaves its heading; within one,
 * the rows stand in SB3's order, those of a kind in the book's. A list stands with what comes before it.
 */
export function bookCardOf<E>(rows: readonly BookRow<E>[]): BookCard<E> {
  const sources: string[] = [];
  const sections: { rank: number; part: BookCardPart<E> }[][] = [[]];
  rows.forEach((row, at) => {
    if (row.block.kind === 'source') return void sources.push(row.block.text);
    if (row.block.kind === 'h') return void sections.push([{ rank: -1, part: { at, row, under: [] } }]);
    const section = sections[sections.length - 1]!;
    const last = section[section.length - 1];
    if (row.block.kind === 'list' && last && last.rank >= 0) {
      if (last.part.row.block.kind === 'lead' || last.part.row.block.kind === 'p') last.part.under.push({ at, row });
      else section.push({ rank: last.rank, part: { at, row, under: [] } });
      return;
    }
    section.push({ rank: rankOf(row), part: { at, row, under: [] } });
  });
  return { parts: sections.flatMap((section) => section.sort((a, b) => a.rank - b.rank).map(({ part }) => part)), sources };
}

/** A table as the card draws it: `at` is each row's place in the pack's own list, which its eye names (#1657). */
export interface BookCardTable {
  title: string;
  die: string | null;
  columns: string[];
  rows: { at: number; cells: string[] }[];
  /** The first cell is the roll. */
  byRoll: boolean;
}

/** The table a row draws: its own, or the one it names by id (`entryOf`, `tableEntriesOf`); null when no pack has it. */
export function bookCardTable(block: BookRow<unknown>['block'], entryOf: (tableId: string) => TableEntry | null): BookCardTable | null {
  if (block.kind === 'table') {
    // A text's table is read whole or not at all, so its rows are the pack's.
    const [head = ''] = block.columns;
    return {
      title: plainLinks(block.title),
      die: block.die,
      columns: block.columns.map(plainLinks),
      rows: block.rows.map((cells, at) => ({ at, cells: cells.map(plainLinks) })),
      byRoll: block.die !== null || /^(roll|\d*d\d+%?)$/i.test(head.trim()),
    };
  }
  if (block.kind !== 'tableRef') return null;
  const entry = entryOf(block.tableId);
  const table = entry ? readTable(entry.packEntryId, entry.name, entry.data) : null;
  const drawn = table ? tableBlock(table) : null;
  if (!entry || !table || drawn?.kind !== 'table') return null;
  const raw = Array.isArray(entry.data.rows) ? entry.data.rows : [];
  // The reader leaves out a row it can't use; the pack's list counts it.
  const kept = raw.flatMap((row: unknown, at) => (readTable(entry.packEntryId, entry.name, { ...entry.data, rows: [row] }) ? [at] : []));
  const [, ...columns] = drawn.columns;
  return { title: drawn.title, die: table.die, columns: ['', ...columns], rows: drawn.rows.map((cells, i) => ({ at: kept[i] ?? i, cells })), byRoll: true };
}

/** A row's own name in its eye's label: its term or title, else its first words. */
export function bookRowName(row: BookRow<unknown>): string {
  const { block } = row;
  switch (block.kind) {
    case 'lead':
      return plainLinks(block.lead);
    case 'box': {
      if (block.title) return plainLinks(block.title);
      const [first] = block.blocks;
      return first ? bookRowName({ ...row, block: first }) : '';
    }
    case 'list':
      return shortWords(block.items[0] ?? '');
    case 'table':
      return plainLinks(block.title);
    case 'tableRef':
      return '';
    default:
      return shortWords(block.text);
  }
}

const NAME_WORDS = 6;
function shortWords(value: string): string {
  const all = plainLinks(value).trim().split(/\s+/);
  return all.length <= NAME_WORDS ? all.join(' ') : `${all.slice(0, NAME_WORDS).join(' ')}…`;
}
