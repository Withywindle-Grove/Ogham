// The shortest open path on a level's grid (dungeon-maps DM4, Seam 1; #957). Invented grids only (hard rule 2): "The
// Gull Tower"'s ground floor, drawn here as walls of one square each, as place.addGrid keeps them.
import { describe, expect, it } from 'vitest';
import type { Square } from './dungeonMaps.ts';
import { canStep, openGrid, PATH_MOST_SQUARES, shortestPath, type GridShape } from './gridPath.ts';
import * as gridPathModule from './gridPath.ts';

type Line = [number, number][];
const wall = (...line: Line) => ({ line });
/** A straight wall cut into pieces of one square, as wallPieces keeps a file's wall. */
function wallAlong(from: [number, number], to: [number, number]) {
  const [ax, ay] = from;
  const [bx, by] = to;
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  return Array.from({ length: steps }, (_, i) =>
    wall([ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps], [ax + ((bx - ax) * (i + 1)) / steps, ay + ((by - ay) * (i + 1)) / steps]),
  );
}
const grid = (width: number, height: number, walls: GridShape['walls'] = []) => openGrid({ width, height, walls });
const squaresOf = (answer: ReturnType<typeof shortestPath>) => (answer.kind === 'path' ? answer.squares : null);
/** Every step of a path is to a square next to the one before, and open. */
function walkable(g: ReturnType<typeof grid>, from: Square, squares: readonly Square[]) {
  let at = from;
  for (const next of squares) {
    if (!canStep(g, at, next)) return false;
    at = next;
  }
  return true;
}

describe('the shortest open path', () => {
  it('walks straight across an open room, the start left out and the last square where the marker stops', () => {
    // Purpose: with no wall between, the party goes the fewest squares, and the path holds the squares moved into.
    expect(squaresOf(shortestPath(grid(10, 8), [1, 1], [4, 1]))).toEqual([
      [2, 1],
      [3, 1],
      [4, 1],
    ]);
  });

  it('steps on the slant where that is shorter, a slanted step counting one square', () => {
    // Purpose: a step to any of the eight squares around counts one square, as the database counts a move's feet.
    expect(squaresOf(shortestPath(grid(10, 8), [0, 0], [3, 3]))).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
  });

  it('moves no square when the start is the end', () => {
    // Purpose: tapping the party's own square gives an empty path, so nothing is sent.
    expect(shortestPath(grid(10, 8), [2, 2], [2, 2])).toEqual({ kind: 'path', squares: [] });
  });

  it('goes round a wall, never through it', () => {
    // Purpose: walls block movement; the path goes round the end of a wall across the room.
    const g = grid(10, 8, wallAlong([3, 0], [3, 6]));
    const squares = squaresOf(shortestPath(g, [1, 2], [5, 2]))!;
    expect(squares.at(-1)).toEqual([5, 2]);
    expect(walkable(g, [1, 2], squares)).toBe(true);
    expect(squares.some(([, y]) => y >= 6)).toBe(true);
    // Around the wall's end at row 6, never on the slant past it: four down to row 6, one across, four back up.
    expect(squares).toHaveLength(9);
  });

  it('passes a doorway in a wall, closed door or not: doors never block', () => {
    // Purpose: a door (closed or not) does not block (dxa-15 item 6): the GM settles it. The grid reads walls only, so
    // the gap a door fills is open.
    const walls = [...wallAlong([3, 0], [3, 2]), ...wallAlong([3, 3], [3, 8])];
    const shape = { width: 10, height: 8, walls, doors: [{ line: [[3, 2], [3, 3]], squares: [[2, 2], [3, 2]], closed: true }] };
    expect(squaresOf(shortestPath(openGrid(shape), [1, 2], [5, 2]))).toEqual([
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
    ]);
  });

  it("does not slip on the slant past a wall's end or a corner", () => {
    // Purpose: a slanted step whose line touches a wall's end is shut (dm-e-1), so the party never squeezes past a
    // doorway's frame or a corner on the slant.
    const corner = grid(6, 6, [wall([2, 0], [2, 2]), wall([0, 2], [2, 2])]);
    expect(canStep(corner, [1, 1], [2, 2])).toBe(false);
    expect(canStep(corner, [2, 2], [1, 1])).toBe(false);
    const frame = grid(6, 6, [...wallAlong([0, 3], [2, 3]), ...wallAlong([3, 3], [6, 3])]);
    expect(canStep(frame, [2, 2], [2, 3])).toBe(true);
    expect(canStep(frame, [1, 2], [2, 3])).toBe(false);
    expect(canStep(frame, [3, 2], [2, 3])).toBe(false);
  });

  it('says so when walls close every way', () => {
    // Purpose: a square walled all round has no path, and the answer says why.
    const closed = grid(10, 8, [...wallAlong([5, 3], [7, 3]), ...wallAlong([7, 3], [7, 5]), ...wallAlong([7, 5], [5, 5]), ...wallAlong([5, 5], [5, 3])]);
    expect(shortestPath(closed, [1, 1], [6, 4])).toEqual({ kind: 'none', why: 'shut' });
    expect(shortestPath(closed, [6, 4], [1, 1])).toEqual({ kind: 'none', why: 'shut' });
  });

  it('says so when a square is off the grid', () => {
    // Purpose: a square outside the level, or not a whole square, has no path.
    expect(shortestPath(grid(10, 8), [1, 1], [10, 1])).toEqual({ kind: 'none', why: 'off' });
    expect(shortestPath(grid(10, 8), [-1, 1], [2, 1])).toEqual({ kind: 'none', why: 'off' });
    expect(shortestPath(grid(10, 8), [1.5, 1], [2, 1])).toEqual({ kind: 'none', why: 'off' });
  });

  it('says so when the way is longer than one move may hold', () => {
    // Purpose: the database keeps at most PATH_MOST_SQUARES squares a move; a longer way is refused before it is sent.
    const long = grid(PATH_MOST_SQUARES + 2, 1);
    expect(shortestPath(long, [0, 0], [PATH_MOST_SQUARES, 0]).kind).toBe('path');
    expect(shortestPath(long, [0, 0], [PATH_MOST_SQUARES + 1, 0])).toEqual({ kind: 'none', why: 'long' });
  });

  it('steps only to a square next to the one it leaves', () => {
    // Purpose: canStep, which the fog reads next, refuses a jump, a square to itself and a square off the grid.
    const g = grid(10, 8);
    expect(canStep(g, [1, 1], [2, 2])).toBe(true);
    expect(canStep(g, [1, 1], [3, 1])).toBe(false);
    expect(canStep(g, [1, 1], [1, 1])).toBe(false);
    expect(canStep(g, [0, 0], [-1, 0])).toBe(false);
  });

  it('finds a way on a 40 by 30 level with many walls within a tap’s budget', () => {
    // Purpose: the spec's Fragile note: the path on a large level with many walls runs well inside a tap (100 ms,
    // docs/testing.md, the speed budgets), reading the walls included.
    const walls: { line: Line }[] = [];
    // Long walls every third column, each with a gap at an alternating end, and short stubs between: a winding way.
    for (let x = 3; x < 40; x += 3) walls.push(...(x % 2 ? wallAlong([x, 1], [x, 30]) : wallAlong([x, 0], [x, 29])));
    for (let y = 2; y < 30; y += 4) for (let x = 1; x < 39; x += 3) walls.push(wall([x, y], [x + 1, y]));
    expect(walls.length).toBeGreaterThan(400);
    const started = performance.now();
    const g = openGrid({ width: 40, height: 30, walls });
    const answer = shortestPath(g, [0, 0], [39, 29]);
    const took = performance.now() - started;
    expect(answer.kind).toBe('path');
    expect(walkable(g, [0, 0], squaresOf(answer)!)).toBe(true);
    console.info(`gridPath: 40 by 30, ${walls.length} wall pieces, ${squaresOf(answer)!.length} squares, ${took.toFixed(1)} ms`);
    expect(took).toBeLessThan(100);
  });
});

describe('an unfound secret door (review of PR 972, finding 5)', () => {
  it.fails('walks through a door, but never through a secret door not found yet', () => {
    // Purpose: hard rule 5 — the walked path must not give away an unfound secret door. A wall down column line 3
    // with one door in it: open (or found), the party walks straight through; unfound, it is a wall like the rest and
    // there is no way round, so no path.
    const walls = [...wallAlong([3, 0], [3, 1]), ...wallAlong([3, 2], [3, 3])];
    const doors = [{ line: [[3, 1], [3, 2]] as [number, number][], squares: [[2, 1], [3, 1]] as Square[], closed: true, secret: true }];
    const { walkGrid } = gridPathModule as unknown as { walkGrid: (level: unknown, unfound: ReadonlySet<number>) => ReturnType<typeof openGrid> };
    const shape = { width: 6, height: 3, walls, doors };
    const throughFound = shortestPath(walkGrid(shape, new Set()), [1, 1], [5, 1]);
    expect(squaresOf(throughFound)).toHaveLength(4);
    const throughUnfound = shortestPath(walkGrid(shape, new Set([0])), [1, 1], [5, 1]);
    expect(throughUnfound).toEqual({ kind: 'none', why: 'shut' });
  });
});
