// The spell book (M5b step 0c, slice 1; cr-13, cr-25; docs/04 PC extras): the character's known spells as a list of
// spell ids, written by First spells at creation. A list only: prepare, cast and Lost when hit stay in M7.
// Who sets it: the GM always; the owner while the character isn't approved, or while "spells" is still on its To
// finish list (Decide later on First spells, finished after approval). The database holds the same rule
// (supabase/migrations/20261102200000_m5b_0c_creation_data.sql, guard_spell_book; an Undo held to it too since
// 20261120110000_fix_spellbook_undo_after_approval.sql).
import { defineCommand, failed, fromError, fromWrite, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { Json } from '../../core/database.types.ts';
import { gmRuling, isOwner, toCharacterRef, type CharacterRef } from './commands.ts';
import { spellBookSentence, SPELL_BOOKS_WORDS } from './characterLog.ts';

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
  describe: spellBookSentence,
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

/** What happened to a book (spec magic-tab, MGT2); null when nothing did. */
export type SpellBookState = 'lost' | 'destroyed' | null;

/** One of a caster's books, as the readers give it. */
export interface SpellBookVolume {
  id: string;
  name: string;
  state: SpellBookState;
  /** The spell ids in the book, in the order stored. */
  spells: string[];
}

/** The id and name the old flat list reads as: the one book the migration (#996) makes of it. */
const OLD_BOOK_ID = 'spell-book';
const OLD_BOOK_NAME = 'Spell book';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const spellIds = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
const unique = (ids: readonly string[]) => [...new Set(ids)];

/**
 * The caster's books, from either shape (spec magic-tab, MGT2, Every reader). The old shape, a flat list of spell ids,
 * reads as one book, "Spell book", as the migration makes it; an empty list reads as no book. A list of books reads
 * each book that has a spells list: a missing id or name reads as its place in the list and "Spell book", and a state
 * the app doesn't know reads as none (a spell is never hidden by a value the app can't read). Anything else reads as no
 * book. Pure.
 */
export function booksOf(value: unknown): SpellBookVolume[] {
  if (!Array.isArray(value)) return [];
  if (!value.some(isRecord)) {
    const spells = spellIds(value);
    return spells.length > 0 ? [{ id: OLD_BOOK_ID, name: OLD_BOOK_NAME, state: null, spells }] : [];
  }
  return value.flatMap((book, n): SpellBookVolume[] => {
    if (!isRecord(book) || !Array.isArray(book.spells)) return [];
    const id = typeof book.id === 'string' && book.id.trim() ? book.id : `book-${n + 1}`;
    const name = typeof book.name === 'string' && book.name.trim() ? book.name : OLD_BOOK_NAME;
    const state = book.state === 'lost' || book.state === 'destroyed' ? book.state : null;
    return [{ id, name, state, spells: spellIds(book.spells) }];
  });
}

/** Every spell of every book, lost and destroyed too, each once, in book order: the marks, counts and "used by" read these. Pure. */
export const spellsKnown = (value: unknown): string[] => unique(booksOf(value).flatMap((book) => book.spells));

/** The spells of the books that are neither lost nor destroyed, each once: what Memorise offers. Pure. */
export const spellsAtHand = (value: unknown): string[] => unique(booksOf(value).filter((book) => book.state === null).flatMap((book) => book.spells));

// The GM's changes to a character's books (MGT2, #996; ruling mgt-12: Lost, Destroyed, Found, add a spell, take one
// out, add or name a book). The books are public.spell_books, written by the database's functions alone
// (supabase/migrations/20261228000010_mgt2_996_spell_books.sql), which keep the old list, `actors.spell_book`, equal:
// every spell of the books once. Only the GM and the character's player read them (hard rule 5). No screen here.

/** The most books a character has, and the longest name (the database's limits). */
export const SPELL_BOOKS_MAX = 8;
const BOOK_NAME_MAX = 80;

type Caster = { id: string; campaignId: string };
/** A character and one of its books. */
interface BookOf {
  character: Caster;
  bookId: string;
}

const gmOnly = (user: CurrentUser, character: Caster) => isGm(user, character.campaignId);

type BookAnswer = PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
/** The book as the database's function gives it back. */
async function bookSaved(answer: BookAnswer): Promise<CommandResult<SpellBookVolume>> {
  const { data, error } = await answer;
  if (error) return fromError(error);
  const [book] = booksOf([data]);
  return book ? ok(book) : failed<SpellBookVolume>('That spell book could not be read.');
}

const nameProblem = (name: string) => (name.length === 0 || name.length > BOOK_NAME_MAX ? `A spell book's name is 1 to ${BOOK_NAME_MAX} characters.` : null);

/** spellBook.add: the GM gives a character one more book, empty, after its others. */
export const addSpellBook = defineCommand({
  name: 'spellBook.add',
  describe: SPELL_BOOKS_WORDS.add,
  // Undo marks the book added undone. The database lists it in public.undoable_makings (20261228000010).
  undo: ['making'],
  log: 'simple',
  target: (input: { character: Caster; name: string }) => input.character,
  allowed: gmOnly,
  wrote: (_input, book: SpellBookVolume) => ({ table: 'spell_books', id: book.id }),
  run: async (db: Db, _user, input): Promise<CommandResult<SpellBookVolume>> => {
    const name = input.name.trim();
    const problem = nameProblem(name);
    return problem ? failed<SpellBookVolume>(problem) : bookSaved(db.rpc('add_spell_book', { actor: input.character.id, name }));
  },
});

/** spellBook.rename: the GM names a book. */
export const renameSpellBook = defineCommand({
  name: 'spellBook.rename',
  describe: SPELL_BOOKS_WORDS.rename,
  describeUndo: SPELL_BOOKS_WORDS.undone,
  log: 'simple',
  target: (input: BookOf & { name: string }) => input.character,
  allowed: gmOnly,
  wrote: (_input, book: SpellBookVolume) => ({ table: 'spell_books', id: book.id }),
  run: async (db: Db, _user, input): Promise<CommandResult<SpellBookVolume>> => {
    const name = input.name.trim();
    const problem = nameProblem(name);
    return problem ? failed<SpellBookVolume>(problem) : bookSaved(db.rpc('name_spell_book', { book: input.bookId, name }));
  },
});

/** spellBook.mark: the GM marks a book lost or destroyed; null is Found: the book is there again. */
export const markSpellBook = defineCommand({
  name: 'spellBook.mark',
  describe: SPELL_BOOKS_WORDS.mark,
  log: 'simple',
  target: (input: BookOf & { state: SpellBookState }) => input.character,
  allowed: gmOnly,
  wrote: (_input, book: SpellBookVolume) => ({ table: 'spell_books', id: book.id }),
  // No state sent is Found (the function's default).
  run: (db: Db, _user, input) => bookSaved(db.rpc('mark_spell_book', input.state === null ? { book: input.bookId } : { book: input.bookId, state: input.state })),
});

/** spellBook.putSpell: the GM puts a spell in one book; one in another book already is then in both. */
export const putSpellInBook = defineCommand({
  name: 'spellBook.putSpell',
  describe: SPELL_BOOKS_WORDS.putSpell,
  log: 'simple',
  target: (input: BookOf & { spell: string }) => input.character,
  allowed: gmOnly,
  run: async (db: Db, _user, input): Promise<CommandResult<SpellBookVolume>> => {
    const cleaned = cleanSpellBook([input.spell]);
    if (!cleaned.ok) return failed<SpellBookVolume>(cleaned.message);
    const [spell] = cleaned.ids;
    return spell === undefined ? failed<SpellBookVolume>('Which spell?') : bookSaved(db.rpc('put_spell_in_book', { book: input.bookId, spell }));
  },
});

/** spellBook.takeSpell: the GM takes a spell out of one book; one in another book stays there. */
export const takeSpellFromBook = defineCommand({
  name: 'spellBook.takeSpell',
  describe: SPELL_BOOKS_WORDS.takeSpell,
  log: 'simple',
  target: (input: BookOf & { spell: string }) => input.character,
  allowed: gmOnly,
  run: (db: Db, _user, input) => bookSaved(db.rpc('take_spell_from_book', { book: input.bookId, spell: input.spell })),
});

/** A spell copied from a thing that the character carries, a scroll or a book, into one of its books. */
export interface SpellCopy {
  character: CharacterRef;
  /** The inventory line of the thing. */
  lineId: string;
  spell: string;
  bookId: string;
  /** The player's word after the roll at the table: Copied, or Failed. The app rolls nothing. */
  copied: boolean;
}

/**
 * spellBook.copy (#2140; spec magic-tab, MGT2, "Copy is one change"): the spell joins the book, or the failure is kept,
 * and the scroll is used up, as one change with one Undo. The database reads the pack's rule for itself
 * (supabase/migrations/20261228000030_mgt2_2140_copy_spell.sql) and refuses a thing that is not carried, one that is not
 * known and one without the spell in the same words. Answers whether the scroll was used up.
 */
export const copySpell = defineCommand({
  name: 'spellBook.copy',
  describe: SPELL_BOOKS_WORDS.copy,
  describeUndo: SPELL_BOOKS_WORDS.copyUndone,
  // Undo marks a kept failure undone and puts the last scroll back. The database lists both (20261228000030).
  undo: ['making', 'deletion'],
  log: 'simple',
  target: (input: SpellCopy) => input.character,
  allowed: (user, character: CharacterRef) => character.approval === 'approved' && !character.archived && (isGm(user, character.campaignId) || isOwner(user, character)),
  run: async (db: Db, _user, input): Promise<CommandResult<{ usedUp: boolean }>> => {
    const { data, error } = await db.rpc('copy_spell', { actor: input.character.id, line: input.lineId, spell: input.spell, book: input.bookId, copied: input.copied });
    return error ? fromError(error) : ok({ usedUp: data === true });
  },
});

export const SPELL_BOOK_COMMANDS = [setSpellBook, addSpellBook, renameSpellBook, markSpellBook, putSpellInBook, takeSpellFromBook, copySpell] as const;
