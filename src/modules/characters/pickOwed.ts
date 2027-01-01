// The player of a character in play picks what its class or its kindred gives since the character was made (#2803;
// design/rulings/new-choices-after-creation-2027-01-01.md): spells or powers for the book, or the spell list that the
// class asks for. One database function (…_new_picks_2803_by_the_player.sql) checks that each is owed; it only adds. The
// GM has the GM's own way: `setSpellBook` and `setSpellList`.
import { defineCommand, fromError, isGm, ok, type CurrentUser } from '../../core/commands.ts';
import { pickOwedSentence } from './characterLog.ts';
import { isOwner, type CharacterRef } from './commands.ts';

/** One pick: new spells for the book, or the spell list. */
export type OwedPick = { spellIds: readonly string[] } | { list: string };

/** Whether this person picks by `pickOwed`: the character's own player, once it is in play, and not as its GM. */
export const picksAsPlayer = (user: CurrentUser, character: CharacterRef): boolean => !isGm(user, character.campaignId) && isOwner(user, character) && character.approval === 'approved' && !character.archived && !character.dead;

export const pickOwed = defineCommand({
  name: 'character.pickOwed',
  describe: pickOwedSentence,
  log: 'simple',
  target: (input: { character: CharacterRef; pick: OwedPick }) => input.character,
  allowed: (user, character) => picksAsPlayer(user, character),
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  run: async (db, _user, { character, pick }) => {
    const { error } = await db.rpc('pick_owed', { campaign: character.campaignId, actor: character.id, ...('list' in pick ? { list: pick.list } : { spells: [...pick.spellIds] }) });
    return error ? fromError(error) : ok(character);
  },
});
