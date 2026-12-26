// The player moves skill points (PLT11, #1826; ptb-26): after approval the owner lowers one skill and raises another in
// one change. The database reads the class's points for itself and checks the sum and each limit (public.move_skill_points,
// private.points_problem); expertise.ts reads the same rule for the screen. The GM moves points through character.edit.
import { defineCommand, failed, fromError, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import { possessive } from '../../core/nameWords.ts';
import { expertiseProblem, isOwner, type CharacterRef } from './commands.ts';
import type { Expertise } from './expertise.ts';

const movePointsSentence: LogSentence = ({ main }, { names, named, by }) => by(`moved ${possessive(named(names.characters, main.targetId, 'a character'))} skill points`);

export const movePoints = defineCommand({
  name: 'character.movePoints',
  describe: movePointsSentence,
  /** `seen`: the points as the screen read them; changed since on another device, nothing is written and it answers stale. */
  target: (input: { character: CharacterRef; seen: Expertise; points: Expertise }) => input.character,
  wrote: (input) => ({ table: 'actors', id: input.character.id }),
  allowed: (user, character) => isOwner(user, character) && character.approval === 'approved' && !character.archived && !character.dead,
  run: async (db, _user, { character, seen, points }): Promise<CommandResult<CharacterRef>> => {
    const problem = expertiseProblem(points);
    if (problem) return failed(problem);
    const { error } = await db.rpc('move_skill_points', { actor: character.id, seen, points });
    return error ? fromError(error) : ok(character);
  },
});
