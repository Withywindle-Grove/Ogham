// The fog on a level's grid (dungeon-maps DM5, Seam 1; #958). Invented grids only (hard rule 2): "The Gull Tower"'s
// cellar, its walls drawn as lines on the grid's own lines, as place.addGrid keeps them.
import { describe, expect, it } from 'vitest';
import type { Square } from './dungeonMaps.ts';
import { fogCleared, radiusFeet, sightGrid, sightRadius, type SightShape } from './gridFog.ts';
import { shortestPath, openGrid } from './gridPath.ts';

type Line = [number, number][];
const piece = (...line: Line) => ({ line });
const level = (width: number, height: number, walls: SightShape['walls'] = [], doors: SightShape['doors'] = []) => sightGrid({ width, height, walls, doors });
const has = (squares: readonly Square[], [x, y]: Square) => squares.some(([a, b]) => a === x && b === y);
const sorted = (squares: readonly Square[]) => [...squares].sort((a, b) => a[1] - b[1] || a[0] - b[0]);

/** A wall down the grid's line x = 6, from the top to the bottom, but for a gap from y = 4 to y = 6 (a doorway). */
const wallWithGap = [piece([6, 0], [6, 4]), piece([6, 6], [6, 10])];
const doorway = (closed: boolean) => [{ line: [[6, 4], [6, 6]] as Line, closed }];

describe('the fog a move clears', () => {
  it("clears only the path's own squares with no light", () => {
    // Purpose: a party with no light and no dark sight sees only the squares it walks.
    const cleared = fogCleared({ sight: level(10, 10), rooms: [], path: [[1, 1], [2, 1], [3, 1]], radius: null, explored: [] });
    expect(sorted(cleared)).toEqual([[1, 1], [2, 1], [3, 1]]);
  });

  it('clears every square within the radius, a slanted square counting one', () => {
    // Purpose: with a light of two squares on open ground, the party sees the five by five squares around it, no further.
    const cleared = fogCleared({ sight: level(20, 10), rooms: [], path: [[5, 5]], radius: 2, explored: [] });
    expect(cleared).toHaveLength(25);
    expect(has(cleared, [7, 7])).toBe(true);
    expect(has(cleared, [8, 5])).toBe(false);
  });

  it('stops sight at a wall', () => {
    // Purpose: a wall blocks sight, so the squares behind it stay dark however far the light reaches.
    const sight = level(12, 10, [piece([6, 0], [6, 10])]);
    const cleared = fogCleared({ sight, rooms: [], path: [[4, 5]], radius: 5, explored: [] });
    expect(cleared.some(([x]) => x >= 6)).toBe(false);
    expect(has(cleared, [5, 5])).toBe(true);
  });

  it('stops sight at a closed door', () => {
    // Purpose: a closed door blocks sight as a wall does.
    const sight = level(12, 10, wallWithGap, doorway(true));
    const cleared = fogCleared({ sight, rooms: [], path: [[4, 5]], radius: 5, explored: [] });
    expect(cleared.some(([x]) => x >= 6)).toBe(false);
  });

  it('sees through an open door', () => {
    // Purpose: an open door lets sight through, so the corridor beyond it clears.
    const sight = level(12, 10, wallWithGap, doorway(false));
    const cleared = fogCleared({ sight, rooms: [], path: [[4, 5]], radius: 5, explored: [] });
    expect(has(cleared, [7, 5])).toBe(true);
    expect(has(cleared, [8, 4])).toBe(true);
  });

  it('clears a room whole when the path enters it, whatever the light', () => {
    // Purpose: on entering a room the party sees all of it, even with no light and a room larger than any light.
    const rooms = [{ squares: [{ x0: 10, y0: 0, x1: 30, y1: 10 }] }];
    const cleared = fogCleared({ sight: level(30, 10), rooms, path: [[9, 5], [10, 5]], radius: null, explored: [] });
    expect(cleared).toHaveLength(1 + 200);
    expect(has(cleared, [29, 0])).toBe(true);
  });

  it('leaves a room dark when the path only passes beside it', () => {
    // Purpose: a room clears on entering, not on walking past its outline.
    const rooms = [{ squares: [{ x0: 10, y0: 0, x1: 20, y1: 10 }] }];
    const cleared = fogCleared({ sight: level(20, 12), rooms, path: [[9, 10], [10, 10], [11, 10]], radius: null, explored: [] });
    expect(sorted(cleared)).toEqual([[9, 10], [10, 10], [11, 10]]);
  });

  it('returns only squares not explored before', () => {
    // Purpose: explored stays explored, so a move sends only what it newly clears, and a move over known ground clears nothing.
    const first = fogCleared({ sight: level(20, 10), rooms: [], path: [[5, 5]], radius: 2, explored: [] });
    const again = fogCleared({ sight: level(20, 10), rooms: [], path: [[5, 5], [6, 5]], radius: 2, explored: first });
    expect(sorted(again)).toEqual([[8, 3], [8, 4], [8, 5], [8, 6], [8, 7]]);
    expect(fogCleared({ sight: level(20, 10), rooms: [], path: [[5, 5]], radius: 2, explored: first })).toEqual([]);
  });

  it('leaves out squares off the grid', () => {
    // Purpose: a path square or a light past the grid's edge never gives a square the database would refuse.
    const cleared = fogCleared({ sight: level(4, 4), rooms: [], path: [[0, 0], [9, 9]], radius: 3, explored: [] });
    expect(cleared).toHaveLength(16);
    expect(cleared.every(([x, y]) => x >= 0 && y >= 0 && x < 4 && y < 4)).toBe(true);
  });

  it("clears a 40 by 30 level with many walls, a long path and a large light within a tap's budget", () => {
    // Purpose: the fog runs on every move, so it must stay inside a tap's 100 ms (docs/testing.md, the speed budgets).
    const walls: { line: Line }[] = [];
    // Rows of walls every three squares, each with a gap at alternate ends: a long winding corridor.
    for (let y = 3; y < 30; y += 3)
      for (let x = 0; x < 40; x += 1) if ((y / 3) % 2 === 1 ? x < 38 : x > 1) walls.push(piece([x, y], [x + 1, y]));
    // Short walls across the corridors, every five squares, to block sight often.
    for (let x = 5; x < 40; x += 5) for (let y = 0; y < 30; y += 3) walls.push(piece([x, y], [x, y + 2]));
    const doors = [{ line: [[20, 0], [20, 1]] as Line, closed: true }];
    const path = shortestPath(openGrid({ width: 40, height: 30, walls }), [0, 0], [0, 29]);
    expect(path.kind).toBe('path');
    const squares: Square[] = [[0, 0], ...(path.kind === 'path' ? path.squares : [])];
    expect(squares.length).toBeGreaterThan(300);
    const start = performance.now();
    const cleared = fogCleared({ sight: sightGrid({ width: 40, height: 30, walls, doors }), rooms: [{ squares: [{ x0: 30, y0: 0, x1: 40, y1: 3 }] }], path: squares, radius: 24, explored: [] });
    const ms = performance.now() - start;
    console.info(`fog: ${walls.length} wall pieces, path ${squares.length} squares, radius 24: ${ms.toFixed(1)} ms`);
    expect(cleared.length).toBeGreaterThan(squares.length);
    expect(ms).toBeLessThan(100);
  });
});

describe('how far the party sees', () => {
  it("reads a light's radius in feet", () => {
    // Purpose: the pack writes a radius as words ("30 ft"); the fog needs the number.
    expect(radiusFeet('30 ft')).toBe(30);
    expect(radiusFeet('15 feet')).toBe(15);
    expect(radiusFeet("20'")).toBe(20);
    expect(radiusFeet('10')).toBe(10);
  });

  it('counts a radius in words as no radius', () => {
    // Purpose: a radius the app can't read as feet ("as far as the hand") never guesses a reach.
    expect(radiusFeet('as far as the hand')).toBeNull();
    expect(radiusFeet('about 30 ft')).toBeNull();
    expect(radiusFeet(null)).toBeNull();
  });

  it('takes the brightest lit light, in whole squares of the level', () => {
    // Purpose: the party sees as far as its brightest light, its feet over a square's feet, rounded down.
    expect(sightRadius(['30 ft', '15 ft', null, 'a glow'], 5)).toBe(6);
    expect(sightRadius(['30 ft'], 10)).toBe(3);
    expect(sightRadius(['12 ft'], 5)).toBe(2);
  });

  it('gives no radius with no lit light, or one shorter than a square', () => {
    // Purpose: no light means only the path's own squares, as does a light that does not reach the next square.
    expect(sightRadius([], 5)).toBeNull();
    expect(sightRadius(['a glow'], 5)).toBeNull();
    expect(sightRadius(['3 ft'], 5)).toBeNull();
  });
});
