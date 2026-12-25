// Dies (PLT8, #1828; ptb-16): the GM marks a character dead, and the log's Undo puts back the status that stood before.
// Nobody dies by itself. The whole act is one database function (public.character_dies), never a plain update from here,
// so what follows a death is in the same change: all the character carried goes to the Party Stash (pkb-27, #1870).
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import { possessive } from '../../core/nameWords.ts';
import type { CharacterRef } from './commands.ts';

/**
 * Everyone reads it: the name they know, and where the things went when something did (its change is one of the line's).
 * Never what or how much. A light that went out may lead the line, so the character is read from its own change.
 */
const diesSentence: LogSentence = ({ main, events }, { names, named }) => {
  const died = events.find((e) => e.targetTable === 'actors') ?? main;
  const who = named(names.characters, died.targetId, 'A character');
  const left = events.some((e) => e.targetTable === 'purses' || (e.targetTable === 'inventory_lines' && !!e.after?.location_id));
  return `${who} has died.${left ? ` What ${who} carried is in the Party Stash.` : ''}`;
};

/** The Undo of a death reads as that of any change of status, whichever of its changes leads the line. */
const undoneSentence: LogSentence = ({ events }, { names, named, by }) => {
  // Known by what it did: the death's own line may be on a page of the log not loaded yet.
  const back = events.find((e) => e.targetTable === 'actors' && e.revertsEventId && e.before?.status === 'dead');
  return back ? by(`undid a change to ${possessive(named(names.characters, back.targetId, 'a character'))} status`) : null;
};

export const characterDies = defineCommand({
  name: 'character.die',
  describe: diesSentence,
  describeUndo: undoneSentence,
  target: (input: { character: CharacterRef }) => input.character,
  // The character's own row, where its toast's Undo looks (FX3-15; #1841).
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  allowed: (user, character) => character.approval === 'approved' && !character.archived && isGm(user, character.campaignId),
  run: async (db, _user, input): Promise<CommandResult<CharacterRef>> => {
    const { error } = await db.rpc('character_dies', { actor: input.character.id });
    return error ? fromError(error) : ok(input.character);
  },
});
