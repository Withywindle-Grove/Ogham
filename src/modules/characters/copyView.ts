// What Copy a spell shows (specs/magic-tab.md, MGT10, #999; page 104, frames 104-D6, D7, D9, D10): the things a
// character can copy from, each with its spells and why one can't be copied now, and the books a copy can go into.
// Pure. The database checks a copy again (`copy_spell`), but for a spell above the caster's level and one off the
// class's list: only `whyNotCopy` stops those.
import type { InventoryLine } from '../inventory/inventory.ts';
import { heldSpellsOf } from '../library/magicTabFields.ts';
import type { SpellBookVolume } from './spellBook.ts';

/** A scroll or a book that the character carries, with the spells it holds, as the pack names them. */
export interface CopyThing {
  lineId: string;
  name: string;
  spells: string[];
}

/**
 * The things of this character that hold spells, in the pack's order. One that is not identified gives none, on the GM's
 * device too (hard rule 5: no word that it holds any), and one that still waits for the GM's yes is not carried yet.
 */
export const copyThings = (lines: readonly InventoryLine[], actorId: string): CopyThing[] =>
  lines.flatMap((line) => {
    if (line.actorId !== actorId || line.approval === 'pending' || line.identified === false) return [];
    const spells = heldSpellsOf(line.details);
    return spells.length > 0 ? [{ lineId: line.id, name: line.name, spells }] : [];
  });

/** Why a spell can't be copied now. */
export type CopyBlock = { kind: 'known' } | { kind: 'never' } | { kind: 'later'; level: number } | { kind: 'offList' } | { kind: 'tooHigh' };

/** The caster, as a copy reads it. */
export interface Copyist {
  level: number;
  /** Spells a day by level (`slotsOf`): index 0 is level 1. */
  slots: readonly number[];
  books: readonly SpellBookVolume[];
  /** Copies that failed, each with the level it may be tried again at; null: never. */
  failures: readonly { spell: string; againAtLevel: number | null }[];
  /** The id a spell has now (`spellIdNow`): a book, a scroll and a list may each name an old one. */
  idNow: (spell: string) => string;
  /** The spell's level on the class's own list; null when it is not on it. */
  listLevel: (spell: string) => number | null;
}

/**
 * Why this spell can't be copied now, or null when it can. The first that holds, in this order: it is in a book at hand;
 * a copy of it failed before; it is not the class's; the caster has no spells of its level. A spell that is only in a
 * lost or destroyed book can be copied again (#2140).
 */
export function whyNotCopy(spell: string, { level, slots, books, failures, idNow, listLevel }: Copyist): CopyBlock | null {
  const id = idNow(spell);
  if (books.some((book) => book.state === null && book.spells.some((s) => idNow(s) === id))) return { kind: 'known' };
  const failed = failures.find((f) => idNow(f.spell) === id);
  if (failed && failed.againAtLevel === null) return { kind: 'never' };
  if (failed?.againAtLevel && failed.againAtLevel > level) return { kind: 'later', level: failed.againAtLevel };
  const at = listLevel(spell);
  if (at === null) return { kind: 'offList' };
  return at > 0 && (slots[at - 1] ?? 0) === 0 ? { kind: 'tooHigh' } : null;
}

/** A book that a copy can go into. */
export interface CopyBook {
  id: string;
  name: string;
  /** Its place among all the character's books, lost ones too: its cover stays the same when another is lost. */
  place: number;
  /** No room at the spell's level. */
  full: boolean;
}

/** The books at hand, each full or not for a spell of `level`; `cap` is the rule's limit there (`bookCapAt`), null for none. */
export const copyBooks = (books: readonly SpellBookVolume[], level: number, cap: number | null, levelOf: (spell: string) => number | null): CopyBook[] =>
  books.flatMap(({ id, name, state, spells }, place) =>
    state === null ? [{ id, name, place, full: cap !== null && spells.filter((s) => levelOf(s) === level).length >= cap }] : [],
  );
