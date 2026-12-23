// The saves of what a character chose for the next rest, one at a time (#1991). Each save is the whole list with no
// version, so two on their way at once could land in the wrong order and keep the older choice.
import type { PreparedSpell } from '../modules/characters/playState.ts';

interface ChoiceSave {
  chosen: PreparedSpell[] | null;
  ended: Promise<void>;
}

/** Each character's newest save still on its way: kept through a close of Prepare. */
const saving = new Map<string, ChoiceSave>();

/** The newest save of this character's choice still on its way, with what it chose; undefined with none. */
export const choiceUnderWay = (characterId: string): ChoiceSave | undefined => saving.get(characterId);

/** Sends a save of the choice once the one before it has answered. */
export function inTurn(characterId: string, chosen: PreparedSpell[] | null, send: () => Promise<void>): Promise<void> {
  const before = saving.get(characterId);
  const mine: ChoiceSave = { chosen, ended: before ? before.ended.then(send, send) : send() };
  saving.set(characterId, mine);
  const ended = () => void (saving.get(characterId) === mine && saving.delete(characterId));
  mine.ended.then(ended, ended);
  return mine.ended;
}
