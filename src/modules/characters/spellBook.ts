// The spell book (M5b step 0c, slice 1; cr-13, cr-25; docs/04 PC extras): the character's known spells as a list of
// spell ids, written by First spells at creation. A list only: prepare, cast and Lost when hit stay in M7.
// Who sets it: the GM always; the owner while the character isn't approved, or while "spells" is still on its To
// finish list (Decide later on First spells, finished after approval). The database holds the same rule
// (supabase/migrations/20261102200000_m5b_0c_creation_data.sql, guard_spell_book; an Undo held to it too since
// 20261120110000_fix_spellbook_undo_after_approval.sql).
import { defineCommand, failed, fromWrite, isGm, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import { gmRuling, isOwner, toCharacterRef, type CharacterRef } from './commands.ts';

/** The most spells a book holds, and the longest id (the database's limits). */
export const SPELL_BOOK_MAX = 200;
const ID_MAX = 80;

/** The character, with the steps its creation record still lists to finish (toFinishOf, creationGuide.ts). */
export interface SpellBookCharacter extends CharacterRef {
  toFinish?: readonly string[];
}

/** Whether the owner may still write the book: not approved yet, or First spells left for later. */
export const ownerMayWriteSpellBook = (character: SpellBookCharacter) => character.approval !== 'approved' || (character.toFinish ?? []).includes('spells');

/** The ids cleaned: trimmed, each once, in the order given; null with a reason when one is too long or there are too many. */
export function cleanSpellBook(spellIds: readonly string[]): { ok: true; ids: string[] } | { ok: false; message: string } {
  const ids = [...new Set(spellIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.some((id) => id.length > ID_MAX)) return { ok: false, message: "That spell's id is too long." };
  if (ids.length > SPELL_BOOK_MAX) return { ok: false, message: `A spell book holds at most ${SPELL_BOOK_MAX} spells.` };
  return { ok: true, ids };
}

/** Set the spell book (creation.spellBook.set): the whole list, as First spells leaves it. */
export const setSpellBook = defineCommand({
  name: 'creation.spellBook.set',
  log: 'simple',
  target: (input: { character: SpellBookCharacter; spellIds: readonly string[] }) => input.character,
  allowed: (user, character: SpellBookCharacter) => !character.archived && (isGm(user, character.campaignId) || (isOwner(user, character) && ownerMayWriteSpellBook(character))),
  fiat: gmRuling,
  run: async (db, _user, input): Promise<CommandResult<CharacterRef>> => {
    const cleaned = cleanSpellBook(input.spellIds);
    if (!cleaned.ok) return failed<CharacterRef>(cleaned.message);
    const result = fromWrite(
      await db.from('actors').update({ spell_book: cleaned.ids as unknown as Json }).eq('id', input.character.id).select('id, campaign_id, owner_type, owner_user_id, approval, status'),
    );
    return result.ok ? { ok: true, value: toCharacterRef(result.value) } : result;
  },
});

/** Where a book is (spec magic-tab-spell-books, The data): with the caster, at home, lost or captured. */
export type SpellBookState = 'with' | 'home' | 'lost' | 'captured';

/** One of a caster's books, as the readers give it. */
export interface SpellBookVolume {
  id: string;
  name: string;
  state: SpellBookState;
  /** Where it is kept, in the player's words ("at the tower in Saltmere"); null when none is written. */
  where: string | null;
  /** The spell ids in the book, in the order stored. */
  spells: string[];
}

const BOOK_STATES: readonly SpellBookState[] = ['with', 'home', 'lost', 'captured'];
/** The id and name the old flat list reads as: the one book the migration (SB-2) makes of it. */
const OLD_BOOK_ID = 'spell-book';
const OLD_BOOK_NAME = 'Spell book';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const spellIds = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
const unique = (ids: readonly string[]) => [...new Set(ids)];

/**
 * The caster's books, from either stored shape (SB-1, expand; spec magic-tab-spell-books, Every reader of the spell
 * book). The old shape, a flat list of spell ids, reads as one book, "Spell book", with the caster, as the migration
 * makes it; an empty list reads as no book. The new shape, a list of books, reads each book that has a spells list: a
 * missing id or name reads as its place in the list and "Spell book", and a state the app doesn't know reads as with
 * the caster (a spell is never hidden by a value the app can't read). Anything else reads as no book. Pure.
 */
export function booksOf(value: unknown): SpellBookVolume[] {
  if (!Array.isArray(value)) return [];
  if (!value.some(isRecord)) {
    const spells = spellIds(value);
    return spells.length > 0 ? [{ id: OLD_BOOK_ID, name: OLD_BOOK_NAME, state: 'with', where: null, spells }] : [];
  }
  return value.flatMap((book, n): SpellBookVolume[] => {
    if (!isRecord(book) || !Array.isArray(book.spells)) return [];
    const id = typeof book.id === 'string' && book.id.trim() ? book.id : `book-${n + 1}`;
    const name = typeof book.name === 'string' && book.name.trim() ? book.name : OLD_BOOK_NAME;
    const state = BOOK_STATES.find((s) => s === book.state) ?? 'with';
    const where = typeof book.where === 'string' && book.where.trim() ? book.where : null;
    return [{ id, name, state, where, spells: spellIds(book.spells) }];
  });
}

/** Every spell of every book in any state, each once, in book order: the marks, counts and "used by" read these. Pure. */
export const spellsKnown = (value: unknown): string[] => unique(booksOf(value).flatMap((book) => book.spells));

/** The spells of the books with the caster, each once: what Memorise offers (a book at home, lost or captured is not at hand). Pure. */
export const spellsAtHand = (value: unknown): string[] => unique(booksOf(value).filter((book) => book.state === 'with').flatMap((book) => book.spells));
