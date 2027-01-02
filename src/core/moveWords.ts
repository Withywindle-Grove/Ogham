// The log's words for a move between linked places (Move on, place.moveOn; December step 4, piece c), ruled by the
// lead as words, 2026-11-11. They live here and nowhere else, after the pattern fm-1 sets for travel
// (`TRAVEL_PLACE_WORDS` in src/core/travelWords.ts, pull request #628, not on main yet): when that merges, these can
// sit beside it. A place's name reaches a player's device only once the place has been shown to their group
// (public.party_moves gives null until then), and the words then name no place. The way taken is the GM's alone.

const turnsWords = (turns: number) => `${turns} ${turns === 1 ? 'turn' : 'turns'}`;
const tail = (turns: number | null) => (turns === null ? '' : `: ${turnsWords(turns)}`);

export const MOVE_ON_WORDS = {
  /** After the GM's name: "moved the party to The Moth Gallery: Rowing, 3 turns" (no way named: "…: 3 turns"; a group split off: "moved Group 2 to …"). */
  gmMoved: (group: string | null, place: string | null, way: string | null, turns: number | null, passed: string) =>
    `moved ${group ?? 'the party'} to ${place || 'a place'}: ${way ? `${way}, ` : ''}${turns === null ? passed : turnsWords(turns)}`,
  /** A player's line: "The party moved to The Gallery: 3 turns." or, the place not shown to them, "The party moved on: 3 turns." */
  playerMoved: (place: string | null, turns: number | null) => (place ? `The party moved to ${place}${tail(turns)}.` : `The party moved on${tail(turns)}.`),
  /** After the GM's name: "undid the move to The Moth Gallery: the party is back at The Reed Stair" (or "Group 2 is back at …"). */
  gmUndone: (group: string | null, to: string | null, from: string | null) => `undid the move to ${to || 'a place'}: ${group ?? 'the party'} is back at ${from || 'somewhere unnamed'}`,
  /** A player's line: "The party is back at The Stair." or, that place not shown to them, "The party went back." */
  playerUndone: (from: string | null) => (from ? `The party is back at ${from}.` : 'The party went back.'),
};

/**
 * The words for a change of exploration method (EB7; spec encounter-loop-b, "A crossing" and "By hand"; frames 69-17,
 * 69-18 B, D and E, 69-19 C). The method's and the Area's names are the packs'. Here, beside the move's words,
 * because the log (core) says them too; the step's "Changes" line is Move on's own (`changesWords`, moveOnRows.ts).
 */
export const METHOD_WORDS = {
  /** The toast's sentence after a crossing or a change by hand (69-18 B and E): "Now exploring by Wilderness." */
  now: (method: string) => `Now exploring by ${method}.`,
  /** A player's sentence after the party's move or a change by hand (69-18 D): "Exploring by Wilderness now." */
  playerNow: (method: string | null) => (method ? `Exploring by ${method} now.` : 'The exploration method changed.'),
  /** After the GM's name, a change by hand: "changed the exploration method to Dungeon" (no name known: "changed the exploration method"). */
  gmChanged: (method: string | null) => (method ? `changed the exploration method to ${method}` : 'changed the exploration method'),
};

/** A name inside a sentence (a leading "The" lower-cased), its first letter raised to start one. */
const inSentence = (name: string) => name.replace(/^The /, 'the ');
const opening = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/**
 * The words for a way's state that the log says too (EB8; spec encounter-loop-b, "A locked way" and "A way that opens
 * after an event"; frames 69-11 D, 69-12 C; finding 3): here, beside the move's words, because the log (core) says
 * them. Move on's own (the row, the step, Open the way) are the module's (`WAY_WORDS`, wayStates.ts).
 */
export const WAY_LOG_WORDS = {
  /** After a lock's Yes, the toast's and the log's sentence (finding 3: open, never "unlocked"): "The strongroom door is open." */
  isOpen: (name: string | null) => (name ? `${opening(inSentence(name))} is open.` : 'The way is open.'),
  /** After the GM's name, the log's line: "opened the way to 5. The Reed Gate". */
  gmOpened: (to: string | null) => (to ? `opened the way to ${to}` : 'opened a way'),
  /** After the GM's name, its Undo: "undid opening the way to 5. The Reed Gate". */
  gmClosed: (to: string | null) => (to ? `undid opening the way to ${to}` : 'undid opening a way'),
};
