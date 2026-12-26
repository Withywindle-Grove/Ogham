// What the spell books' pop-up shows (specs/magic-tab.md, MGT9; page 104, frames 104-D1 to D4 and Q9): each book with
// its spells by level, and how full a level is where the campaign's rule has a limit by level. Pure.
import type { MagicRow } from './magic.ts';
import type { SpellBookState, SpellBookVolume } from './spellBook.ts';

/** One level of a book: its spells and, where the rule limits them, how many the book holds there. */
export interface BookLevel {
  level: number;
  rows: MagicRow[];
  /** The rule's limit at this level ("2/3"); null shows no count. */
  cap: number | null;
}

export interface BookPage {
  id: string;
  name: string;
  state: SpellBookState;
  levels: BookLevel[];
}

/**
 * The books in their order. `rowsOf` reads a book's spells by level (`magicOf`); `capAt` is the rule's limit at a level
 * (`bookCapAt`). A level shows when the book has a spell there, or when the caster casts there (`slots`, index 0 is
 * level 1) and the rule leaves room for one: "0/2" (104-D1). A lost or destroyed book shows what it held, with no
 * count (104-D4).
 */
export function bookPages(books: readonly SpellBookVolume[], rowsOf: (book: SpellBookVolume) => readonly MagicRow[], capAt: (level: number) => number | null, slots: readonly number[]): BookPage[] {
  const open = slots.flatMap((count, i) => (count > 0 && (capAt(i + 1) ?? 0) > 0 ? [i + 1] : []));
  return books.map((book) => {
    const atHand = book.state === null;
    const rows = rowsOf(book);
    const levels = [...new Set([...rows.map((r) => r.choice.level), ...(atHand ? open : [])])].sort((a, b) => a - b);
    return {
      id: book.id,
      name: book.name,
      state: book.state,
      levels: levels.map((level) => ({ level, rows: rows.filter((r) => r.choice.level === level), cap: atHand ? capAt(level) : null })),
    };
  });
}
