// The full tiles of a town's page (#2246; docs/specs/town.md, TWN3; twn-7): a person's box, a group's and a boxed rule
// leave the card and stand as tiles of their own, people first, then groups, then rules, each in the book's order. A danger
// box, an item's, a creature's and a treasure's stay in the card, and so does a trap (`stays`), whose tap is its row's. Pure.
import type { BookCard, BookCardPart } from './bookCard.ts';
import type { BookRow } from './bookRows.ts';

export type BookTileKind = 'person' | 'group' | 'rule';

export interface BookTileOf<E> {
  kind: BookTileKind;
  /** Its name for what the device keeps: the person's, else the row's own id, else its place in the text. */
  key: string;
  part: BookCardPart<E>;
}

const ORDER: readonly BookTileKind[] = ['person', 'group', 'rule'];

/** The tile a row is; null for one that stays in the card. */
export function bookTileKind(row: BookRow<unknown>): BookTileKind | null {
  if (row.block.kind !== 'box' || row.aloud) return null;
  if (row.group) return 'group';
  if (row.tap?.kind === 'npc') return 'person';
  if (row.named || (row.tap !== null && row.tap.kind !== 'rule')) return null;
  return row.block.title && !row.block.blocks.some((block) => block.kind === 'statLine') ? 'rule' : null;
}

const keyOf = ({ at, row }: BookCardPart<unknown>): string => (row.tap?.kind === 'npc' ? `npc:${row.tap.id}` : (row.id ?? `at:${at}`));

/** The card without its tiles, and the tiles. A heading that only tiles stood under goes with them, unless the GM can show it. */
export function bookTilesOf<E>(card: BookCard<E>, stays: (row: BookRow<E>) => boolean = () => false): { card: BookCard<E>; tiles: BookTileOf<E>[] } {
  const tiles: BookTileOf<E>[] = [];
  const kept = (parts: readonly BookCardPart<E>[]) =>
    parts.filter((part) => {
      const kind = stays(part.row) ? null : bookTileKind(part.row);
      if (kind) tiles.push({ kind, key: keyOf(part), part });
      return kind === null;
    });
  const parts = kept(card.parts);
  const sections = card.sections.flatMap((section) => {
    const left = kept(section.parts);
    const emptied = left.length === 0 && section.parts.length > 0 && section.pictures.length === 0 && section.heading.row.id === null;
    return emptied ? [] : [{ ...section, parts: left }];
  });
  // The card ranks its rows; the tiles keep the book's own order.
  tiles.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.part.at - b.part.at);
  return { card: { ...card, parts, sections }, tiles };
}
