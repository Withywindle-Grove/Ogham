// The shortest open path on a level's grid (dungeon-maps DM4; dxa-15 item 6; P-2; #957). The GM drags the marker or
// taps a square; the party walks the shortest open path there. Walls block; a door, closed or not, does not (the GM
// settles it at the table). A step goes to any of the eight squares around (the database's own rule,
// private.grid_path_ok), and a diagonal step counts one square, as the database counts a move's feet (squares × a
// square's feet); a diagonal step may not pass a wall's end or corner (dm-e-1, docs/09-new/dm-e-957-path-logic.md).
// Pure: a level's grid in (its size and its wall pieces, as place.addGrid keeps them), squares out. The fog (#958)
// reads `canStep` too.
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';

/** The most squares one move may hold (the database's `grid_moves.path`, 1 to 500). */
export const PATH_MOST_SQUARES = 500;

/** A level's grid as the path reads it: its size in squares and its walls (doors are left out: they never block). */
export interface GridShape {
  width: number;
  height: number;
  walls: readonly Pick<GridWall, 'line'>[];
}

/** The grid, its walls read once into the steps they shut; build it once a level, then ask it many paths. */
export interface OpenGrid {
  width: number;
  height: number;
  /** Per square, a bit for each forward step it can't take (FORWARD's order). */
  shut: Uint8Array;
}

/** The four steps forward; each other step is one of these taken backwards from the square it reaches. */
const FORWARD: readonly Square[] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 1],
];

/** The order a square's neighbours are tried: straight steps first, so a path bends no more than it must. */
const AROUND: readonly Square[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

const EPS = 1e-9;

/** Which side of the line a-b the point c lies on: 1, -1, or 0 on the line (within EPS). */
function side(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  return cross > EPS ? 1 : cross < -EPS ? -1 : 0;
}

/** Whether c, on the line a-b, lies within the segment a-b. */
function within(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): boolean {
  return Math.min(ax, bx) - EPS <= cx && cx <= Math.max(ax, bx) + EPS && Math.min(ay, by) - EPS <= cy && cy <= Math.max(ay, by) + EPS;
}

/** Whether segments p1-p2 and q1-q2 meet; touching counts (a step through a wall's end is shut). */
function meet(p1x: number, p1y: number, p2x: number, p2y: number, q1x: number, q1y: number, q2x: number, q2y: number): boolean {
  const d1 = side(q1x, q1y, q2x, q2y, p1x, p1y);
  const d2 = side(q1x, q1y, q2x, q2y, p2x, p2y);
  const d3 = side(p1x, p1y, p2x, p2y, q1x, q1y);
  const d4 = side(p1x, p1y, p2x, p2y, q2x, q2y);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  if (d1 === 0 && within(q1x, q1y, q2x, q2y, p1x, p1y)) return true;
  if (d2 === 0 && within(q1x, q1y, q2x, q2y, p2x, p2y)) return true;
  if (d3 === 0 && within(p1x, p1y, p2x, p2y, q1x, q1y)) return true;
  if (d4 === 0 && within(p1x, p1y, p2x, p2y, q2x, q2y)) return true;
  return false;
}

/**
 * The grid the party walks (review of PR 972, finding 5; hard rule 5): the walls, and each door of `unfound` (its index
 * in `doors`) as a wall too, so a walked path never goes through one. Other doors never block. For the GM's own marker
 * these are the doors known to be secret (`walled`), for what players are sent every door kept from them.
 */
export function walkGrid(level: GridShape & { doors: readonly Pick<GridDoor, 'line'>[] }, unfound: ReadonlySet<number>): OpenGrid {
  return openGrid({ width: level.width, height: level.height, walls: [...level.walls, ...level.doors.filter((_, i) => unfound.has(i))] });
}

/** Reads a level's walls once into the steps they shut. A step shuts when the line between the two squares' middles
 *  meets a wall piece. */
export function openGrid(level: GridShape): OpenGrid {
  const { width, height } = level;
  const shut = new Uint8Array(width * height);
  for (const wall of level.walls) {
    for (let i = 1; i < wall.line.length; i += 1) {
      const [ax, ay] = wall.line[i - 1]!;
      const [bx, by] = wall.line[i]!;
      // Only squares whose middle is within a square of the piece can have a step that meets it.
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx)) - 2);
      const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx)) + 1);
      const y0 = Math.max(0, Math.floor(Math.min(ay, by)) - 2);
      const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by)) + 1);
      for (let y = y0; y <= y1; y += 1)
        for (let x = x0; x <= x1; x += 1)
          FORWARD.forEach(([dx, dy], bit) => {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= width || ny >= height) return;
            if (meet(x + 0.5, y + 0.5, nx + 0.5, ny + 0.5, ax, ay, bx, by)) shut[y * width + x] = shut[y * width + x]! | (1 << bit);
          });
    }
  }
  return { width, height, shut };
}

const onGrid = (grid: OpenGrid, [x, y]: Square) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < grid.width && y < grid.height;

/** Whether the party can step from one square to a square next to it (one of the eight around), no wall between. */
export function canStep(grid: OpenGrid, from: Square, to: Square): boolean {
  if (!onGrid(grid, from) || !onGrid(grid, to)) return false;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
  const ahead = FORWARD.findIndex(([fx, fy]) => fx === dx && fy === dy);
  if (ahead >= 0) return (grid.shut[from[1] * grid.width + from[0]]! & (1 << ahead)) === 0;
  const back = FORWARD.findIndex(([fx, fy]) => fx === -dx && fy === -dy);
  return (grid.shut[to[1] * grid.width + to[0]]! & (1 << back)) === 0;
}

/** The same grid with every step open that isn't between two squares of `known` (their indexes, row by row). */
export function openBeyond(grid: OpenGrid, known: ReadonlySet<number>): OpenGrid {
  const { width, height } = grid;
  const shut = grid.shut.map((bits, at) => {
    if (bits === 0) return 0;
    if (!known.has(at)) return 0;
    return FORWARD.reduce((kept, [dx, dy], bit) => {
      const [x, y] = [(at % width) + dx, Math.floor(at / width) + dy];
      const both = x >= 0 && x < width && y < height && known.has(y * width + x);
      return both ? kept : kept & ~(1 << bit);
    }, bits);
  });
  return { width, height, shut };
}

/** Two readings of one grid as one: a step that either shuts is shut. */
export const shutWhereEither = (a: OpenGrid, b: OpenGrid): OpenGrid => ({ ...a, shut: a.shut.map((bits, at) => bits | b.shut[at]!) });

/** The answer: the squares moved into (the start left out, the last where the marker stops), or why there is none. */
export type GridPath =
  | { kind: 'path'; squares: Square[] }
  /** `off`: a square is not on the grid; `shut`: walls close every way; `long`: the way is over PATH_MOST_SQUARES. */
  | { kind: 'none'; why: 'off' | 'shut' | 'long' };

/** The shortest open path from a square to a square: as few squares as can be, straight steps tried first. From a
 *  square to itself, no squares. */
export function shortestPath(grid: OpenGrid, from: Square, to: Square): GridPath {
  if (!onGrid(grid, from) || !onGrid(grid, to)) return { kind: 'none', why: 'off' };
  const { width, height } = grid;
  const start = from[1] * width + from[0];
  const goal = to[1] * width + to[0];
  if (start === goal) return { kind: 'path', squares: [] };
  const before = new Int32Array(width * height).fill(-1);
  before[start] = start;
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  while (head < tail) {
    const at = queue[head++]!;
    const here: Square = [at % width, Math.floor(at / width)];
    for (const [dx, dy] of AROUND) {
      const next: Square = [here[0] + dx, here[1] + dy];
      if (next[0] < 0 || next[1] < 0 || next[0] >= width || next[1] >= height) continue;
      const n = next[1] * width + next[0];
      if (before[n] !== -1 || !canStep(grid, here, next)) continue;
      before[n] = at;
      if (n === goal) {
        const squares: Square[] = [];
        for (let s = goal; s !== start; s = before[s]!) squares.push([s % width, Math.floor(s / width)]);
        squares.reverse();
        return squares.length > PATH_MOST_SQUARES ? { kind: 'none', why: 'long' } : { kind: 'path', squares };
      }
      queue[tail++] = n;
    }
  }
  return { kind: 'none', why: 'shut' };
}
