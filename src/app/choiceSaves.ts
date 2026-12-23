// The saves of what a character chose for the next rest, one at a time (#1991). Each save is the whole list with no
// version, so two on their way at once could land in the wrong order and keep the older choice.
import { firstSpellsOpen } from '../modules/characters/magicState.ts';
import type { CharacterPlay, PreparedSpell } from '../modules/characters/playState.ts';

type Choice = PreparedSpell[] | null;

interface ChoiceSave {
  chosen: Choice;
  /** Whether it was saved. */
  ended: Promise<boolean>;
}

/** Each character's newest save still on its way: kept through a close of Prepare. */
const saving = new Map<string, ChoiceSave>();

/** Each character's last choice saved, with the play row on screen when it was made: that row doesn't show it yet. */
const answered = new Map<string, { chosen: Choice; play: CharacterPlay }>();

/** The newest save of this character's choice still on its way, with what it chose; undefined with none. */
export const choiceUnderWay = (characterId: string): ChoiceSave | undefined => saving.get(characterId);

/** The choice last known to be saved: the one that answered since this row was read, else the row's own. */
export function savedChoice(characterId: string, play: CharacterPlay): Choice {
  const last = answered.get(characterId);
  return last?.play === play ? last.chosen : play.chosen;
}

/** The choice a row read just now holds. A first choice is ready at once, so it stands in the ready spells (fsr-1). */
export const choiceIn = (play: CharacterPlay): Choice => play.chosen ?? (firstSpellsOpen(play) && play.prepared.length > 0 ? play.prepared : null);

/** Sends a save of the choice, made with this row on screen, once the one before it has answered. `send` says whether it was saved. */
export function inTurn(characterId: string, play: CharacterPlay, chosen: Choice, send: () => Promise<boolean>): Promise<boolean> {
  const before = saving.get(characterId);
  const sent = async () => {
    const saved = await send();
    if (saved) answered.set(characterId, { chosen, play });
    return saved;
  };
  const mine: ChoiceSave = { chosen, ended: before ? before.ended.then(sent, sent) : sent() };
  saving.set(characterId, mine);
  const ended = () => void (saving.get(characterId) === mine && saving.delete(characterId));
  mine.ended.then(ended, ended);
  return mine.ended;
}
