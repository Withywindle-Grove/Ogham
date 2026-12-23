// A dungeon level's map as the pack writes it (dungeon-maps DM2; dxa-1, dxa-3, dxa-4, dxa-10, dxa-11; 07 Adventure
// packs §2 `vtt`, §3 `door`, `fromSquare`, `toSquare`): the level's VTT file, its square's feet, its grid's size, its
// rooms' outlines; a secret route's door; a way between levels' square on each level. Pure: a place's data in, its
// level map out; never guesses. Also what the app draws a level from (crosshatch-maps CM1): its corridors, doors,
// stairs and features, on a level that may have no VTT file (levelSquares.ts: whether that is enough). The level's `vtt.windows` are kept in the pack and read by nothing (11, G-301).
// Everything here is the GM's: a place entry and a route never reach a player's device whole (locations and routes are
// not player-facing kinds, `PLAYER_FACING`; players read places through the database's narrow functions).
// Used by the checker (scripts/pack-dungeon-maps.mjs) and the routes reader (`readRoute`).

import type { Door, SquarePoint } from './vttReader.ts';

/** A rectangle of whole squares, from its top-left square (`x0`, `y0`) up to but not including `x1`, `y1`. */
export interface SquareRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const ROOM_SHAPES = ['cave', 'round'] as const;

/** A room's outline on its level: the place's `key` and the squares it covers. */
export interface LevelRoom {
  key: string;
  squares: SquareRect[];
  /** How its wall is drawn (CM1); left out for straight walls. The room keeps its whole squares. */
  shape?: (typeof ROOM_SHAPES)[number];
}

/** A place where a room's edge, or a corridor, can be passed: its middle, on a line of the grid (CM1). */
export interface LevelDoor extends SquarePoint {
  /** A gap with no door in it. */
  opening: boolean;
}

const SIDES = ['north', 'east', 'south', 'west'] as const;

/** A flight's steps and the side where they go down (CM1). */
export interface LevelStair {
  squares: SquareRect;
  down: (typeof SIDES)[number];
}

const FEATURE_KINDS = ['pillar', 'water', 'pit', 'well'] as const;

/** What stands in a room or a corridor: at a point, or over a rectangle; halves of a square allowed (CM1). */
export type LevelFeature = {
  kind: (typeof FEATURE_KINDS)[number];
  /** Players see it; else it is the GM's alone (a pit can be a trap). */
  seen: boolean;
} & ({ at: SquarePoint } | { squares: SquareRect });

/** A level's map as the pack writes it; a size it can't read is null (the reader's 5 ft and the file's grid stand). */
export interface LevelMap {
  /** The VTT file's path from the pack file's folder, as an image's `file` is; null when the level names none. */
  file: string | null;
  squareFeet: number | null;
  columns: number | null;
  rows: number | null;
  rooms: LevelRoom[];
  corridors: SquareRect[];
  /** Null when the pack writes no list: it doesn't say where the doors are. An empty list says there is none. */
  doors: LevelDoor[] | null;
  stairs: LevelStair[];
  features: LevelFeature[];
  /** The pack asks for the drawn map, whatever picture the level has (chm-5). */
  draw: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
const whole = (value: unknown, min: number): value is number => Number.isInteger(value) && (value as number) >= min;
const counted = (value: unknown) => (whole(value, 1) ? value : null);
const half = (value: unknown): value is number => typeof value === 'number' && value >= 0 && Number.isInteger(value * 2);
const listed = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const oneOf = <Word extends string>(known: readonly Word[], value: unknown): Word | null => known.find((word) => word === value) ?? null;
const readAll = <Read>(value: unknown, read: (raw: unknown) => Read | null): Read[] => listed(value).map(read).filter((r): r is Read => r !== null);

/** Four numbers of the wanted sort, the far corner past the near one; null when they aren't. */
function rectOf(raw: unknown, sort: (n: unknown) => n is number): SquareRect | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const [x0, y0, x1, y1] = raw as unknown[];
  return sort(x0) && sort(y0) && sort(x1) && sort(y1) && x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/** `[x0, y0, x1, y1]` of whole squares, its far corner past its near one; null when it isn't one. */
export const readRect = (raw: unknown): SquareRect | null => rectOf(raw, (n): n is number => whole(n, 0));

/** A room of a level; null with no key or no rectangle that reads. A `round` room is one rectangle, else it has no shape. */
function readRoom(raw: unknown): LevelRoom | null {
  if (!isRecord(raw)) return null;
  const key = words(raw.key);
  const squares = readAll(raw.squares, readRect);
  if (!key || !squares.length) return null;
  const shape = oneOf(ROOM_SHAPES, raw.shape);
  return shape && !(shape === 'round' && listed(raw.squares).length > 1) ? { key, squares, shape } : { key, squares };
}

/**
 * A door of a level, the middle of one square's edge: one number whole, the line it stands on, and the other a half.
 * Null for any other point (off the lines, or where two lines cross), which names no one edge.
 */
export function readLevelDoor(raw: unknown): LevelDoor | null {
  const at = readDoorPoint(raw);
  if (!at || !half(at.x) || !half(at.y) || Number.isInteger(at.x) === Number.isInteger(at.y)) return null;
  return { ...at, opening: isRecord(raw) && raw.opening === true };
}

/** A flight of a level: a rectangle of whole squares and the side it goes down; null without both. */
export function readStair(raw: unknown): LevelStair | null {
  if (!isRecord(raw)) return null;
  const squares = readRect(raw.squares);
  const down = oneOf(SIDES, raw.down);
  return squares && down ? { squares, down } : null;
}

/** A feature of a level: a known kind, at one point or over one rectangle; null with neither or both. */
export function readFeature(raw: unknown): LevelFeature | null {
  if (!isRecord(raw)) return null;
  const kind = oneOf(FEATURE_KINDS, raw.kind);
  if (!kind || (raw.at === undefined) === (raw.squares === undefined)) return null;
  const seen = raw.seen === true;
  if (raw.at === undefined) {
    const squares = rectOf(raw.squares, half);
    return squares && { kind, seen, squares };
  }
  const [x, y, ...more] = listed(raw.at);
  return half(x) && half(y) && !more.length ? { kind, seen, at: { x, y } } : null;
}

/** All that reads in a `vtt` block, whether or not it makes the place a level (the checker says what is missing). */
export function readVttBlock(vtt: Record<string, unknown>): LevelMap {
  return {
    file: words(vtt.file) || null,
    squareFeet: counted(vtt.squareFeet),
    columns: counted(vtt.columns),
    rows: counted(vtt.rows),
    rooms: readAll(vtt.rooms, readRoom),
    corridors: readAll(vtt.corridors, readRect),
    doors: Array.isArray(vtt.doors) ? readAll(vtt.doors, readLevelDoor) : null,
    stairs: readAll(vtt.stairs, readStair),
    features: readAll(vtt.features, readFeature),
    draw: vtt.draw === true,
  };
}

/** A level's `vtt` block; null when the place has none, or one with neither a file nor a grid's size and a room (CM1). */
export function readLevelMap(data: unknown): LevelMap | null {
  if (!isRecord(data) || !isRecord(data.vtt)) return null;
  const map = readVttBlock(data.vtt);
  return map.file || (map.columns && map.rows && map.rooms.length) ? map : null;
}

/** The key of the room whose outline holds `square` (a whole square), or null in a corridor. */
export function inRoom(map: Pick<LevelMap, 'rooms'>, square: SquarePoint): string | null {
  const within = (r: SquareRect) => square.x >= r.x0 && square.x < r.x1 && square.y >= r.y0 && square.y < r.y1;
  return map.rooms.find((room) => room.squares.some(within))?.key ?? null;
}

/** A route's `door`: the door's middle in squares from the grid's top-left (numbers, halves allowed); null if not one. */
export function readDoorPoint(raw: unknown): SquarePoint | null {
  if (!isRecord(raw)) return null;
  const { x, y } = raw;
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/** A way's `fromSquare` or `toSquare`: a whole square (column and row from 0); null if not one. */
export function readSquare(raw: unknown): SquarePoint | null {
  return isRecord(raw) && whole(raw.x, 0) && whole(raw.y, 0) ? { x: raw.x, y: raw.y } : null;
}

/** How far, in squares, a route's `door` may sit from the file's door it names. */
const DOOR_REACH = 0.5;

/** The index of the file's door (`readVtt`'s `doors`) a route's `door` names: the nearest within half a square, or null. */
export function doorOfRoute(at: SquarePoint, doors: readonly Pick<Door, 'at'>[]): number | null {
  let best: number | null = null;
  let nearest = DOOR_REACH;
  doors.forEach((door, i) => {
    const d = Math.hypot(door.at.x - at.x, door.at.y - at.y);
    if (d < nearest || (best === null && d === nearest)) {
      best = i;
      nearest = d;
    }
  });
  return best;
}
