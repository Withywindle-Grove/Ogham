// Spells or powers added to a character's book: by its player once it is in play (`pickOwed`: the database checks that
// each is owed), by anyone else who may write the book as the whole book (`setSpellBook`).
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { picksAsPlayer, pickOwed } from '../modules/characters/pickOwed.ts';
import { ownerMayWriteSpellBook, setSpellBook, spellsKnown, type SpellBookCharacter } from '../modules/characters/spellBook.ts';
import { registry } from './services.ts';

/** Whether this person's picks for the book go by `pickOwed`. First spells put off at creation are still creation's. */
export const addsAsOwed = (user: CurrentUser, character: SpellBookCharacter): boolean => picksAsPlayer(user, character) && !ownerMayWriteSpellBook(character);

export function addToBook(db: Db, user: CurrentUser, character: SpellBookCharacter, book: unknown, added: readonly string[]) {
  return addsAsOwed(user, character)
    ? runCommand(registry, db, user, pickOwed, { character, pick: { spellIds: added } })
    : runCommand(registry, db, user, setSpellBook, { character, spellIds: [...spellsKnown(book), ...added] });
}
