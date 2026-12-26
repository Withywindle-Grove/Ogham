// Dies (PLT8, #1828; ptb-16): the GM marks a character dead, and the log's Undo puts back the status that stood before.
// Nobody dies by itself. The whole act is one database function (public.character_dies), never a plain update from here,
// so what follows a death joins it there: the move of the character's things to the Party Stash (pkb-27) is #1870's.
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { CharacterRef } from './commands.ts';

/** Everyone reads it, and it says no more than the name they know. */
const diesSentence: LogSentence = ({ main }, { names, named }) => `${named(names.characters, main.targetId, 'A character')} has died.`;

export const characterDies = defineCommand({
  name: 'character.die',
  describe: diesSentence,
  target: (input: { character: CharacterRef }) => input.character,
  // The character's own row, where its toast's Undo looks (FX3-15; #1841).
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  allowed: (user, character) => character.approval === 'approved' && !character.archived && isGm(user, character.campaignId),
  run: async (db, _user, input): Promise<CommandResult<CharacterRef>> => {
    const { error } = await db.rpc('character_dies', { actor: input.character.id });
    return error ? fromError(error) : ok(input.character);
  },
});
