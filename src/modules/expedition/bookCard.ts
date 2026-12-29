// A place's book text as the Scene's card sets it out (#1671; scene-build SB3; page 97, 97-G1 and 97-H2): the rows
// `bookRowsOf` reads, in the card's order, each list under the words it belongs to, the source lines at the foot, and
// what a table's rows and a row's eye are called. The words stay the pack's. Pure.
import { plainLinks } from '../library/linkMarks.ts';
import type { BookRow, BookRowPicture } from './bookRows.ts';
import type { TableEntry } from './placeRules.ts';
import { readTable, wholeTable } from './tables.ts';

/** Whether a row has the book's small arrow (#2415), and so stands under the row before it; read-aloud words have none. */
const isSmall = ({ block, aloud }: BookRow<unknown>): boolean => (block.kind === 'lead' || block.kind === 'p') && block.sub === true && !aloud;

/** One part of the card: a row, and the lists and the small-arrow rows that stand under it. */
export interface BookCardPart<E> {
  /** The row's place in the book's text: a key for the screen. */
  at: number;
  row: BookRow<E>;
  under: { at: number; row: BookRow<E> }[];
}

/** A heading of the book's text and what stands under it, up to the next heading. */
export interface BookCardSection<E> {
  heading: BookCardPart<E>;
  /** Its pictures, which stand above its words (102-G2). */
  pictures: BookRowPicture[];
  parts: BookCardPart<E>[];
}

export interface BookCard<E> {
  /** What stands before the first heading: its pictures, then its words. */
  pictures: BookRowPicture[];
  parts: BookCardPart<E>[];
  sections: BookCardSection<E>[];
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
 * the rows stand in SB3's order, those of a kind in the book's. A list and a small-arrow row stand with what comes before them. The `pictures`
 * of a part of the text stand above its words (sfm-1).
 */
export function bookCardOf<E>(rows: readonly BookRow<E>[], pictures: readonly BookRowPicture[] = []): BookCard<E> {
  const sources: string[] = [];
  type Ranked = { rank: number; part: BookCardPart<E> }[];
  const top: Ranked = [];
  const headed: { heading: BookCardPart<E>; section: Ranked }[] = [];
  rows.forEach((row, at) => {
    if (row.block.kind === 'source') return void sources.push(row.block.text);
    if (row.block.kind === 'h') return void headed.push({ heading: { at, row, under: [] }, section: [] });
    const section = headed[headed.length - 1]?.section ?? top;
    const last = section[section.length - 1];
    const small = isSmall(row);
    if ((row.block.kind === 'list' || small) && last) {
      const over = last.part.row;
      if ((over.block.kind === 'lead' || over.block.kind === 'p') && !(small && isSmall(over))) last.part.under.push({ at, row });
      else section.push({ rank: last.rank, part: { at, row, under: [] } });
      return;
    }
    section.push({ rank: rankOf(row), part: { at, row, under: [] } });
  });
  const ordered = (section: Ranked) => section.sort((a, b) => a.rank - b.rank).map(({ part }) => part);
  const picturesOf = (heading: number) => pictures.filter((picture) => picture.heading === heading);
  return { pictures: picturesOf(0), parts: ordered(top), sections: headed.map(({ heading, section }, i) => ({ heading, pictures: picturesOf(i + 1), parts: ordered(section) })), sources };
}

/** Every part of the card, its headings too, in the card's order. */
export const allParts = <E>(card: BookCard<E>): BookCardPart<E>[] => [...card.parts, ...card.sections.flatMap(({ heading, parts }) => [heading, ...parts])];

/**
 * How many rows of these parts players see (sfm-1: a shut section says so). `shownOf` counts what is stored as shown of
 * one row, a table's rows each for itself: also of a table that the card can't draw, because players still read those.
 */
export const shownIn = <E>(parts: readonly BookCardPart<E>[], shownOf: (rowId: string) => number): number =>
  parts.flatMap(({ row, under }) => [row, ...under.map((list) => list.row)]).reduce((count, { id }) => count + (id === null ? 0 : shownOf(id)), 0);

/** Every picture of the card, each once. */
export const allPictures = (card: BookCard<unknown>): BookRowPicture[] => [...new Map([...card.pictures, ...card.sections.flatMap((section) => section.pictures)].map((picture) => [picture.id, picture])).values()];

/** Whether a picture may have an eye: never a crop, which is the GM's alone (hard rule 5; the database refuses it too). */
export const mayShow = (picture: BookRowPicture): boolean => picture.kept?.type !== 'crop';

/** A table as the card draws it: `at` is each row's place in the pack's own list, which its eye names (#1657). */
export interface BookCardTable {
  title: string;
  die: string | null;
  columns: string[];
  /** Its cells keep the pack's link marks: a screen draws them as links or as their words, never raw. */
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
      rows: block.rows.map((cells, at) => ({ at, cells })),
      byRoll: block.die !== null || /^(roll|\d*d\d+%?)$/i.test(head.trim()),
    };
  }
  if (block.kind !== 'tableRef') return null;
  const entry = entryOf(block.tableId);
  const table = entry ? readTable(entry.packEntryId, entry.name, entry.data) : null;
  if (!entry || !table) return null;
  const drawn = wholeTable(table);
  const raw = Array.isArray(entry.data.rows) ? entry.data.rows : [];
  // The reader leaves out a row it can't use; the pack's list counts it.
  const kept = raw.flatMap((row: unknown, at) => (readTable(entry.packEntryId, entry.name, { ...entry.data, rows: [row] }) ? [at] : []));
  const [, ...columns] = drawn.columns;
  return { title: plainLinks(table.name).trim(), die: table.die, columns: ['', ...columns.map(plainLinks)], rows: drawn.rows.map((cells, i) => ({ at: kept[i] ?? i, cells })), byRoll: true };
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

/** A picture's name in its eye's label: its title, else the first words of what it shows. */
export const bookPictureName = ({ kept }: BookRowPicture): string => plainLinks(kept?.title ?? '') || shortWords(kept?.alt ?? '') || 'the picture';

const NAME_WORDS = 6;
function shortWords(value: string): string {
  const all = plainLinks(value).trim().split(/\s+/);
  return all.length <= NAME_WORDS ? all.join(' ') : `${all.slice(0, NAME_WORDS).join(' ')}…`;
}
