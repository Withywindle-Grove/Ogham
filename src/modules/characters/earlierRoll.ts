// level.rollEarlier (#2569, part 2): a roll made now for a level taken before, with its row in `earlier_rolls`. A miss is
// kept too, so its level no longer asks. The database locks the character and refuses a level that owes none, so two
// devices never give two results for one level. Its Undo takes the result off the sheet, and the level asks again.
import { defineCommand, fromError, isGm, isMember, ok } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { EarlierKind } from './earlierLevels.ts';
import { rollEarlierUndoWords, rollEarlierWords } from './levelLogWords.ts';
import type { LevelRollStep } from './levelRoll.ts';
import type { LevellingCharacter } from './levelUpData.ts';

/** What came of the roll: a growth's words, or the rows tapped with the spells they gave (none on a miss), `added` those the character did not have yet. */
export type EarlierPicks = { growth: [string]; words: string[] } | { roll: { steps: LevelRollStep[]; added: string[] }; spells: string[]; words: string[] };

export interface EarlierRollMade {
  id: string;
  kind: EarlierKind;
  level: number;
}

/** The database's words when another device has made this level's roll. */
export const NO_ROLL_LEFT = 'No roll is left for that level.';

export const rollEarlier = defineCommand({
  name: 'level.rollEarlier',
  describe: rollEarlierWords,
  describeUndo: rollEarlierUndoWords,
  // Undo marks the roll's row undone; the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { character: LevellingCharacter; level: number; picks: EarlierPicks }) => ({ campaignId: input.character.campaignId, ownerUserId: input.character.ownerUserId }),
  allowed: (user, target) => isGm(user, target.campaignId) || (isMember(user, target.campaignId) && target.ownerUserId === user.id),
  wrote: (_input, made: EarlierRollMade) => ({ table: 'earlier_rolls', id: made.id }),
  run: async (db, _user, input) => {
    const { data, error } = await db.rpc('roll_earlier_level', {
      campaign: input.character.campaignId,
      actor: input.character.id,
      kind: 'growth' in input.picks ? 'growth' : 'roll',
      class_at: 0,
      at_level: input.level,
      // Plain words and lists alone (EarlierPicks); an interface has no index signature, so the compiler can't see it is Json.
      picks: input.picks as unknown as Json,
    });
    if (error) return fromError(error);
    return ok({ id: data.id, kind: data.kind === 'growth' ? 'growth' : 'roll', level: data.level });
  },
});
