// A player's suggestions on their Scene (scene-build SB16; #1690; page 97, 97-P13 to 97-P17, 97-Q5, 97-Q8): what the
// page's parts share. PlayersSuggestions.tsx reads, sends and opens the sheets; the Move on tile opens its three small
// tiles by it (PlayersSceneTiles.tsx), and the notices draw the caller's tiles from it (PlayersSuggestionTile.tsx).
import { createContext, type ReactNode } from 'react';
import type { MapWay } from '../modules/expedition/placeMap.ts';
import type { SceneSuggestion, SuggestedWay } from '../modules/expedition/sceneSuggestions.ts';
import type { LineTo } from '../modules/expedition/playersLine.ts';
import type { SuggestKind, SuggestWayRow } from '../modules/expedition/suggestionRows.ts';
import type { PathAsk } from '../modules/requests/moveOnAsk.ts';

/** A suggestion with the caller: who made it, and its words. */
export interface AskedOfCaller {
  suggestion: SceneSuggestion;
  /** The character's name and circle. */
  by: string;
  circle: ReactNode;
  /** “Let’s go to the fish market.” */
  words: string;
}

/** What the open dungeon map needs of the suggestions (SB23; #1794; PlayersBigMap.tsx). */
export interface PlayersLineView {
  /** Who gets a line sent from here. */
  to: LineTo;
  isCaller: boolean;
  /** What stands that this person may read, the newest first; none but the caller's while no map is open. */
  standing: readonly SceneSuggestion[];
  /** The map opened, or closed. */
  onOpen: (open: boolean) => void;
  /** The line whose tile the caller tapped, while it stands. */
  looked: AskedOfCaller | null;
  endLook: () => void;
  /** The letter in the circle of the character who suggests. */
  letterOf: (actorId: string) => string;
  /** Sends a line. True when it was sent; the map says so itself, with no toast. */
  send: (path: PathAsk) => Promise<boolean>;
  /** The caller passes a player's line on to the GM. */
  passOn: (asked: AskedOfCaller) => Promise<void>;
  /** The caller drops it from their own view. */
  notNow: (asked: AskedOfCaller) => void;
  /** Ends what this person sent, or takes back what they passed on. */
  takeBack: (sent: readonly SceneSuggestion[]) => Promise<void>;
}

/** What the caller's own map needs to suggest a place from it (#2390; mbm-6; PlayersMapRings.tsx). */
export interface MapSuggestView {
  /** Where the group is: spots read at another place are not drawn. */
  at: string;
  /** Changes with each new read of that place, when the spots are asked for again: the GM may have shown it since. */
  asOf?: unknown;
  /** The ways of the caller's Travel list, as Travel says them; null: not read yet. */
  ways: readonly SuggestWayRow[] | null;
  /** Where they lead on the map: asked when the map opens. Null when it can't be read. */
  loadSpots: () => Promise<readonly MapWay[] | null>;
  /** Sends one to the GM, as a row of Travel does. False when it could not start: the pop-up then stays. */
  send: (way: SuggestedWay) => boolean;
}

export interface PlayersSuggestionsView {
  /** Move on's three small tiles show. */
  choosing: boolean;
  setChoosing: (on: boolean) => void;
  /** Opens a sheet to suggest from. */
  open: (kind: SuggestKind) => void;
  /** What stands with this Scene's player as the caller, the newest first; none for anyone else. */
  asked: readonly AskedOfCaller[];
  /** The caller's tap on one: the same sheet, with its row marked; for a line on a level they know, the dungeon map. */
  look: (asked: AskedOfCaller) => void;
  /** ✕. True when it goes; false where it is not this person's to put away. */
  putAway: (asked: AskedOfCaller) => boolean;
  line: PlayersLineView;
  /** Null for anyone but the caller: they suggest from Travel. */
  map: MapSuggestView | null;
}

/** Null where nothing can be suggested: outside an expedition. */
export const PlayersSuggestionsContext = createContext<PlayersSuggestionsView | null>(null);

export const SUGGEST_WORDS = {
  theGm: 'the GM',
  /** The Rest sheet's button (97-P14). */
  suggestTo: (who: string) => `Suggest to ${who}`,
  /** The button of the map's pop-up (frames C1 and C2). */
  toGm: 'Suggest to GM',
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
