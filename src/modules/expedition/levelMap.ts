// A dungeon level's map as the pack writes it (dungeon-maps DM2; dxa-1, dxa-3, dxa-4, dxa-10, dxa-11; 07 Adventure
// packs §2 `vtt`, §3 `door`, `fromSquare`, `toSquare`): the level's VTT file, its square's feet, its grid's size, its
// rooms' outlines; a secret route's door; a way between levels' square on each level. Pure: a place's data in, its
// level map out; never guesses. The level's `vtt.windows` are kept in the pack and read by nothing (11, G-296).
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

/** A room's outline on its level: the place's `key` and the squares it covers. */
export interface LevelRoom {
  key: string;
  squares: SquareRect[];
}

/** A level's map as the pack writes it; a size it can't read is null (the reader's 5 ft and the file's grid stand). */
export interface LevelMap {
  /** The VTT file's path from the pack file's folder, as an image's `file` is. */
  file: string;
  squareFeet: number | null;
  columns: number | null;
  rows: number | null;
  rooms: LevelRoom[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '');
const whole = (value: unknown, min: number): value is number => Number.isInteger(value) && (value as number) >= min;
const counted = (value: unknown) => (whole(value, 1) ? value : null);

/** `[x0, y0, x1, y1]` of whole squares, its far corner past its near one; null when it isn't one. */
export function readRect(raw: unknown): SquareRect | null {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((n) => whole(n, 0))) return null;
  const [x0, y0, x1, y1] = raw as [number, number, number, number];
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/** A level's `vtt` block, or null when the place has none or it names no file. */
export function readLevelMap(data: unknown): LevelMap | null {
  if (!isRecord(data) || !isRecord(data.vtt)) return null;
  const vtt = data.vtt;
  const file = words(vtt.file);
  if (!file) return null;
  const rooms = (Array.isArray(vtt.rooms) ? vtt.rooms : []).flatMap((raw): LevelRoom[] => {
    if (!isRecord(raw)) return [];
    const key = words(raw.key);
    const squares = (Array.isArray(raw.squares) ? raw.squares : []).map(readRect).filter((r): r is SquareRect => r !== null);
    return key && squares.length ? [{ key, squares }] : [];
  });
  return { file, squareFeet: counted(vtt.squareFeet), columns: counted(vtt.columns), rows: counted(vtt.rows), rooms };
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
