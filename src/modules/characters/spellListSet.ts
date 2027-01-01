// The GM sets the spell list of an approved character that has none (#2575; drawing approved 2026-12-30): its class was
// given a choice of lists after the character was made, so creation never asked. Only the pick is written, on the same
// creation record as creation's own (`spellListPick.ts`); the spells in the book stay. A list already picked is never
// changed here: only the Undo of this change takes it off.
import { defineCommand, failed, fromError, isGm, notAllowed, ok, stale, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { CharacterRef } from './commands.ts';
import { spellListSentence } from './characterLog.ts';
import { pickedListOf, withSpellList } from './spellListPick.ts';

export interface SetSpellListInput {
  character: CharacterRef;
  /** The list picked, one of `offered`. */
  list: string;
  /** The lists the character's class offers (`listChoicesOf`). */
  offered: readonly string[];
}

const recordOf = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** How often a record that another save changed between the read and the write is read again. */
const TRIES = 3;

export const setSpellList = defineCommand({
  name: 'character.setSpellList',
  describe: spellListSentence,
  log: 'simple',
  target: (input: SetSpellListInput) => input.character,
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  // Before approval the list is picked with creation's First spells.
  allowed: (user, character) => isGm(user, character.campaignId) && character.approval === 'approved' && !character.archived,
  run: async (db, _user, { character, list, offered }): Promise<CommandResult<CharacterRef>> => {
    if (offered.length < 2 || !offered.includes(list)) return failed("That list isn't one of the class's spell lists.");
    let tried: string | null = null;
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const now = await db.from('actors').select('creation, updated_at, approval, status').eq('id', character.id).maybeSingle();
      if (now.error) return fromError(now.error);
      // As the character stands now, not as this device last read it: it may be sent back or archived since.
      if (!now.data || now.data.approval !== 'approved' || now.data.status === 'archived') return notAllowed();
      // The write changed nothing, and no other save came between: the database refuses this person.
      if (now.data.updated_at === tried) return notAllowed();
      tried = now.data.updated_at;
      const picked = pickedListOf(now.data.creation);
      if (picked && offered.includes(picked)) return failed('This character has a spell list already.');
      // On the record just read: a save in between is never written over.
      const written = await db
        .from('actors')
        .update({ creation: withSpellList(recordOf(now.data.creation), list) as Json })
        .eq('id', character.id)
        .eq('updated_at', now.data.updated_at)
        .select('id');
      if (written.error) return fromError(written.error);
      if (written.data.length > 0) return ok(character);
    }
    return stale();
  },
});
