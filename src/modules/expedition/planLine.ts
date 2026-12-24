// The line a finger draws from a group's marker on the dungeon map (spec scene-build, SB20 and SB23; pts-11, pts-12; #1792): its own
// way, square by square, with no search for a way round. It ends for good at the first wall or shut door; the finger going
// back one square takes the last one off. Pure: points and squares in the grid's own units.
import type { PlanStop } from './bigMapWords.ts';
import type { Square } from './dungeonMaps.ts';
import { canStep, PATH_MOST_SQUARES, type OpenGrid } from './gridPath.ts';
import type { SquarePoint } from './vttReader.ts';

/** A level as a finger's line meets it. */
export interface LineLevel {
  grid: { width: number; height: number };
  /** Walls and shut doors shut it. */
  open: OpenGrid;
  /** The walls alone: tells a wall from a shut door. */
  walls: OpenGrid;
}

export interface DrawnLine {
  /** The marker's square first. */
  squares: readonly Square[];
  /** What ended it; null while it goes on, or where it ended for its length. */
  stop: PlanStop | null;
  ended: boolean;
}

export const lineFrom = (marker: Square): DrawnLine => ({ squares: [marker], stop: null, ended: false });

/** How near a square's middle the finger comes before the square joins, so a line past a corner doesn't take it. */
const NEAR = 0.4;
/** The finger's way between two events is followed in steps of this. */
const STEP = 0.1;

const same = (a: Square | undefined, b: Square) => a !== undefined && a[0] === b[0] && a[1] === b[1];

/** The line with one more square, next to its last: joined, or ended there. */
function join(line: DrawnLine, to: Square, level: Pick<LineLevel, 'open' | 'walls'>): DrawnLine {
  const last = line.squares[line.squares.length - 1]!;
  if (canStep(level.open, last, to)) {
    const squares = [...line.squares, to];
    return { squares, stop: null, ended: squares.length > PATH_MOST_SQUARES };
  }
  // A slanted step past a wall's end is shut, though the finger went round it: by the square beside, where that is open.
  if (last[0] !== to[0] && last[1] !== to[1]) {
    const beside = ([[to[0], last[1]], [last[0], to[1]]] as Square[]).find((s) => canStep(level.open, last, s) && canStep(level.open, s, to));
    // Two squares more than the longest path takes: it ends here.
    if (beside && line.squares.length + 1 > PATH_MOST_SQUARES) return { ...line, stop: null, ended: true };
    if (beside) return { squares: [...line.squares, beside, to], stop: null, ended: line.squares.length + 2 > PATH_MOST_SQUARES };
  }
  return { ...line, stop: canStep(level.walls, last, to) ? 'door' : 'wall', ended: true };
}

/** The line once the finger is at a point. `lifted`: the finger let go there, so the square under it joins. */
function reach(line: DrawnLine, at: SquarePoint, level: LineLevel, lifted: boolean): DrawnLine {
  const under: Square = [Math.floor(at.x), Math.floor(at.y)];
  if (under[0] < 0 || under[1] < 0 || under[0] >= level.grid.width || under[1] >= level.grid.height) return line;
  let now = line;
  while (!now.ended) {
    const last = now.squares[now.squares.length - 1]!;
    if (same(last, under)) return now;
    const [dx, dy] = [under[0] - last[0], under[1] - last[1]];
    const far = Math.max(Math.abs(dx), Math.abs(dy)) > 1;
    if (!far && !lifted && Math.hypot(at.x - under[0] - 0.5, at.y - under[1] - 0.5) > NEAR) return now;
    const next: Square = [last[0] + Math.sign(dx), last[1] + Math.sign(dy)];
    now = same(now.squares[now.squares.length - 2], next) ? { ...now, squares: now.squares.slice(0, -1) } : join(now, next, level);
  }
  return now;
}

/** The finger went from a point to a point. */
export function drawOn(line: DrawnLine, from: SquarePoint, to: SquarePoint, level: LineLevel): DrawnLine {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP));
  let now = line;
  for (let i = 1; i <= steps && !now.ended; i += 1) now = reach(now, { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }, level, false);
  return now;
}

/** The finger let go at a point. */
export const letGo = (line: DrawnLine, at: SquarePoint, level: LineLevel): DrawnLine => (line.ended ? line : reach(line, at, level, true));
