// The caller's ask (sl-1; docs/specs/scene-loop.md SC1, #909): a request of kind `moveOn` (requests.ts) that the
// caller's own player sends the GM, naming the way chosen. Its prompt, pure: built from what the player tapped, read
// back from the stored row.

/**
 * What the caller's ask names: only what the player's own ways list holds (`PlayersDestination`, `PlayersWay`,
 * src/modules/expedition/playersWays.ts). `to`: the far end's id as the player reads it; `place`: it as read ("4.
 * Unexplored", or its players' name); `way`: the way's key; `word`, `time`, `by`: the way's words, its time, its mark.
 * The database keeps these six short strings and drops anything else (20261210230000_sl1_909_caller_ask.sql). A type,
 * not an interface, so it is sent as the request's prompt as it is.
 */
export type MoveOnPrompt = {
  to: string;
  place: string;
  way: string;
  word: string;
  time: string;
  by: string;
};

const MOVE_ON_KEYS = ['to', 'place', 'way', 'word', 'time', 'by'] as const;

/** The ask's prompt from what the player tapped: the six fields, nothing more (a wider object passed in loses the rest). Pure. */
export function moveOnPromptOf(ask: MoveOnPrompt): MoveOnPrompt {
  return { to: ask.to, place: ask.place, way: ask.way, word: ask.word, time: ask.time, by: ask.by };
}

/** A stored `moveOn` prompt read back; null without the far end and the way. Pure. */
export function readMoveOnPrompt(prompt: Record<string, unknown>): MoveOnPrompt | null {
  const read = Object.fromEntries(MOVE_ON_KEYS.map((k) => [k, typeof prompt[k] === 'string' ? prompt[k] : ''])) as unknown as MoveOnPrompt;
  return read.to && read.way ? read : null;
}

/**
 * The caller's path (DM8, sb-2): the same `moveOn` ask carrying a path on a level's grid instead of a way. `grid`: the
 * level's grid; `path`: the squares moved into, the start left out, each next to the one before; `doors`: the squares
 * of the path that hold a door. The database checks it against the grid, refuses a malformed one, and works out its
 * feet (20261211180000_dm_c_955_dungeon_maps.sql): `feet` is read back, never sent.
 */
export type PathAsk = {
  grid: string;
  path: [number, number][];
  doors: [number, number][];
};

/** A square as sent: two whole numbers from 0. */
const isSquare = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((n) => Number.isInteger(n) && (n as number) >= 0);

/** The ask's path part from what the caller dragged: the three fields, nothing more. Pure. */
export function pathAskOf(ask: PathAsk): PathAsk {
  return { grid: ask.grid, path: ask.path.map(([x, y]) => [x, y]), doors: ask.doors.map(([x, y]) => [x, y]) };
}

/** A stored `moveOn` prompt's path, with the feet the database worked out; null when it carries none. Pure. */
export function readPathAsk(prompt: Record<string, unknown>): (PathAsk & { feet: number }) | null {
  const { grid, path, doors, feet } = prompt;
  if (typeof grid !== 'string' || !Array.isArray(path) || path.length === 0 || !path.every(isSquare)) return null;
  return {
    grid,
    path: path.map(([x, y]) => [x, y]),
    doors: Array.isArray(doors) ? doors.filter(isSquare).map(([x, y]) => [x, y]) : [],
    feet: typeof feet === 'number' && Number.isInteger(feet) ? feet : 0,
  };
}
