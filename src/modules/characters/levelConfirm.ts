// What level.confirm takes, and when it refuses before it sends (the level-up loop, LU12a, #1329; lu-25 to lu-27).
// The command itself is in levelUpData.ts, with the other level-up commands; this part is its own file to keep that one
// under the size rule (cs-10).
import type { Json } from '../../core/database.types.ts';
import type { LevellingCharacter } from './levelUpData.ts';
import { previewFootWords } from './levelUpPreview.ts';

/** What level.confirm takes: the level as the preview worked it out. */
export interface LevelConfirm {
  character: LevellingCharacter;
  classIndex: number;
  level: number;
  hpGain: number;
  /** The roll as entered; none for a set gain. */
  hpRoll?: number;
  /** The figures the level changes, by field key (never a score). */
  figures?: Record<string, unknown>;
  /** The picks, kept on the record; `spells`, `cantrips`, `traitSpells` and `expertise` also go on the character (04, LU7b). */
  picks?: Record<string, unknown>;
  /** The training done for this level, if any. */
  trainingId?: string;
  /**
   * The garb the level reaches (lu-27; LU12a): the library entry ids (`ItemCopy.libraryEntryId`) of the items of the
   * garb tiers the preview shows New (`PreviewAbility.itemIds`, from = 'garb'), one line each, given free into the pack.
   * Sent in the picks as `garb`, so the record keeps them; the level's Undo takes them back out while untouched.
   */
  garb?: string[];
  /** What the sheet says is left (lu-25): the command refuses while any is, with the foot's words. */
  left?: LevelLeft;
}

/** What is left before a level can be taken (lu-25): the roll, the choices, and the gate's needs. */
export interface LevelLeft {
  rollLeft: boolean;
  choicesLeft: number;
  /** Every need of the level's gate is met (`LevelGateRead.ready`), or the GM gave it. */
  needsMet: boolean;
}

/** Why a level can't be taken yet, in the foot's words (lu-25); null when it can. */
export function levelNotReady(left: LevelLeft | undefined): string | null {
  if (!left) return null;
  if (left.rollLeft || left.choicesLeft > 0) return previewFootWords(left);
  return left.needsMet ? null : "This level's needs aren't met yet.";
}

/** The picks as the database takes them: the garb, when there is some, rides in them (`picks.garb`). */
export const picksWithGarb = (input: LevelConfirm): Json => ({ ...(input.picks ?? {}), ...(input.garb && input.garb.length > 0 ? { garb: [...input.garb] } : {}) }) as Json;
