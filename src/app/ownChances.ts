// Whose chances stand over a rule in a player's Adventure (scene-build SB17; pts-4; page 97, 97-P35; #1691): the player's
// own character, as the player's screen has worked their figures out. The Scene's page gets it from here, so no other
// character's sheet is read for it. OwnChances.tsx draws them.
import { createContext } from 'react';
import type { ActionCharacter } from '../modules/characters/actionFigures.ts';

export interface OwnCharacter {
  id: string;
  name: string;
  initials: string;
  portraitAssetId: string | null;
  figures: ActionCharacter;
  /** A score's name as the sheet has it. */
  abilityName: (key: string) => string;
}

/** The player's character round their Scene; null anywhere else, the GM's own Scene included. */
export const OwnCharacterContext = createContext<OwnCharacter | null>(null);
