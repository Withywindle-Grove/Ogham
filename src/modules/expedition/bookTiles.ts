// The full tiles of a town's page (#2246; docs/specs/town.md, TWN3; twn-7): a person's box, a group's and a boxed rule
// leave the card and stand as tiles of their own, people first, then groups, then rules, each in the book's order. A danger
// box, an item's, a creature's and a treasure's stay in the card, and so does a trap (`stays`), whose tap is its row's. Pure.
import type { BookCard, BookCardPart } from './bookCard.ts';
import type { RuleBlock } from '../library/ruleText.ts';
import type { BookRow } from './bookRows.ts';
import { sameName } from './placeRules.ts';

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

/**
 * The same for a player's page (#2248), from the rows they were sent: each box with a title is a tile, all of one look,
 * since what a box stands for is the GM's to know. Those of which only the name may be read come first, then the others,
 * each in the book's order. Words read aloud stay in the card, and so does an item known to be magic (`stays`). A heading
 * stays with nothing under it: the GM showed it by its own eye. Pure.
 */
export function playersTilesOf(card: BookCard<never>, stays: (at: number) => boolean): { card: BookCard<never>; tiles: BookCardPart<never>[] } {
  const tiles: BookCardPart<never>[] = [];
  const kept = (parts: readonly BookCardPart<never>[]) =>
    parts.filter((part) => {
      const { block, aloud } = part.row;
      const leaves = block.kind === 'box' && !!block.title && !aloud && !stays(part.at);
      if (leaves) tiles.push(part);
      return !leaves;
    });
  const parts = kept(card.parts);
  const sections = card.sections.map((section) => ({ ...section, parts: kept(section.parts) }));
  tiles.sort((a, b) => Number(!!b.row.named) - Number(!!a.row.named) || a.at - b.at);
  return { card: { ...card, parts, sections }, tiles };
}

/**
 * A box's words under the head of its tile (F47, #2361's rule): where the one lead or heading in them is a lead that says
 * the box's name again, its text stands without it, so the name shows once. Any other text is as the pack wrote it.
 */
export function wordsUnderHead(title: string | null, blocks: RuleBlock[]): RuleBlock[] {
  const heads = blocks.filter((b) => b.kind === 'h' || b.kind === 'lead' || b.kind === 'box');
  const [only] = heads;
  if (only?.kind !== 'lead' || heads.length > 1 || !sameName(only.lead, title ?? '')) return blocks;
  return blocks.map((b) => (b === only ? { kind: 'p', text: only.text } : b));
}
