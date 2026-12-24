// A player's suggestions on their Scene (scene-build SB16; #1690; page 97, 97-P13 to 97-P17, 97-Q5, 97-Q8): what the
// page's parts share. PlayersSuggestions.tsx reads, sends and opens the sheets; the Move on tile opens its three small
// tiles by it (PlayersSceneTiles.tsx), and the notices draw the caller's tiles from it (PlayersSuggestionTile.tsx).
import { createContext, type ReactNode } from 'react';
import type { SceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import type { SuggestKind } from '../modules/expedition/suggestionRows.ts';

/** A suggestion with the caller: who made it, and its words. */
export interface AskedOfCaller {
  suggestion: SceneSuggestion;
  /** The character's name and circle. */
  by: string;
  circle: ReactNode;
  /** “Let’s go to the fish market.” */
  words: string;
}

export interface PlayersSuggestionsView {
  /** Move on's three small tiles show. */
  choosing: boolean;
  setChoosing: (on: boolean) => void;
  /** Opens a sheet to suggest from. */
  open: (kind: SuggestKind) => void;
  /** What stands with this Scene's player as the caller, the newest first; none for anyone else. */
  asked: readonly AskedOfCaller[];
  /** The caller's tap on one: the same sheet, with its row marked. */
  look: (asked: AskedOfCaller) => void;
  /** ✕. True when it goes; false where it is not this person's to put away. */
  putAway: (asked: AskedOfCaller) => boolean;
}

/** Null where nothing can be suggested: outside an expedition. */
export const PlayersSuggestionsContext = createContext<PlayersSuggestionsView | null>(null);

export const SUGGEST_WORDS = {
  theGm: 'the GM',
  /** The Rest sheet's button (97-P14). */
  suggestTo: (who: string) => `Suggest to ${who}`,
  sentTo: (who: string) => `Sent to ${who}`,
  /** Travel's list failed to read again, and was never read (PL9). */
  stale: 'The ways didn’t refresh. These are as they were when last read.',
  unread: 'The ways didn’t load.',
  none: 'No way on from here that you know of.',
  /** A suggestion that is a line on the map alone (SB23). */
  onTheMap: 'The way on the map',
  /** Nobody here may suggest: the GM's own character's Scene. No frame draws it. */
  notYou: 'Only a player can suggest',
  notYouWhy: 'It needs a character of a player in this group.',
} as const;
