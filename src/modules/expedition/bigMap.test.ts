// The big map's own rules (dungeon-maps DM4, DM5, DM9; #957 and #958, the screen halves), pure. Invented squares.
// In plain words:
//   * each group's marker is its newest live move; an undone move leaves the marker where it was;
//   * explored squares are the union of the live moves on that level, for a group or for all;
//   * the GM's dim covers every square neither explored nor revealed, as runs along each row; a whole level revealed
//     dims nothing;
//   * a secret door stays unfound until a shown way names it;
//   * a stop inside a room's outline is that room; outside, a corridor;
//   * the foot line's words within, past and with no distance; the turn tile's "<left> of <distance> ft left";
//   * a step on a 40 by 30 level (its path, its fog and the dim) runs within a tap's budget.
import { describe, expect, it } from 'vitest';
import type { GridWall, Square } from './dungeonMaps.ts';
import { dimRuns, exploredOn, footLine, leftFigure, markersOf, readGridRow, revealedOf, roomAt, roomMiddle, unfoundSecrets, type GridMoveRow } from './bigMap.ts';
import { fogCleared, sightGrid } from './gridFog.ts';
import { openGrid, shortestPath } from './gridPath.ts';

const move = (p: Partial<GridMoveRow> & { at: Square }): GridMoveRow => ({
  id: `m-${p.at.join('-')}`,
  group_number: 1,
  grid_id: 'g1',
  kind: 'step',
  feet: 5,
  clock_seconds: 0,
  explored: [p.at],
  undone: false,
  ...p,
});

describe('markers and explored squares', () => {
  // Purpose: the marker stands where the group's newest live move left it; an undone move doesn't count.
  it('reads each group’s marker from its newest live move', () => {
    const moves = [move({ at: [1, 1] }), move({ at: [2, 1] }), move({ at: [3, 1], undone: true }), move({ at: [5, 5], group_number: 2, grid_id: 'g2' })];
    expect(markersOf(moves)).toEqual([
      { group: 1, gridId: 'g1', at: [2, 1] },
      { group: 2, gridId: 'g2', at: [5, 5] },
    ]);
  });

  // Purpose: explored squares are each live move's on the level, once each; by group or all groups.
  it('gathers explored squares by level and group', () => {
    const moves = [move({ at: [1, 1], explored: [[1, 1], [1, 2]] }), move({ at: [2, 2], explored: [[1, 2], [2, 2]], group_number: 2 }), move({ at: [9, 9], undone: true })];
    expect(exploredOn(moves, 'g1')).toEqual([[1, 1], [1, 2], [2, 2]]);
    expect(exploredOn(moves, 'g1', 1)).toEqual([[1, 1], [1, 2]]);
    expect(exploredOn(moves, 'g2')).toEqual([]);
  });
});

describe('the dim (DM5, story 33)', () => {
  // Purpose: the GM's dim covers what players don't see, row by row; explored and revealed squares are clear.
  it('dims every square neither explored nor revealed', () => {
    expect(dimRuns(4, 2, [[1, 0]], { whole: false, squares: [[3, 1]] })).toEqual([
      { x: 0, y: 0, length: 1 },
      { x: 2, y: 0, length: 2 },
      { x: 0, y: 1, length: 3 },
    ]);
  });

  // Purpose: a level revealed whole dims nothing; a reveal row with no squares is the whole level.
  it('dims nothing on a level revealed whole', () => {
    const revealed = revealedOf([{ squares: null }, { squares: [[1, 1]], hidden: true }]);
    expect(revealed.whole).toBe(true);
    expect(dimRuns(4, 2, [], revealed)).toEqual([]);
    expect(revealedOf([{ squares: [[1, 1]] }, { squares: null, undone: true }])).toEqual({ whole: false, squares: [[1, 1]] });
  });
});

describe('secret doors and rooms', () => {
  const doors = [
    { line: [[5, 3], [5, 4]] as [number, number][], squares: [], closed: true, secret: true },
    { line: [[2, 0], [3, 0]] as [number, number][], squares: [], closed: true },
  ];
  // Purpose: a secret door stays unfound until a shown way's door point names it (within half a square).
  it('keeps a secret door unfound until its way is shown', () => {
    expect([...unfoundSecrets(doors, [])]).toEqual([0]);
    expect([...unfoundSecrets(doors, [{ x: 5, y: 3.5 }])]).toEqual([]);
    expect([...unfoundSecrets(doors, [{ x: 2.5, y: 0 }])]).toEqual([0]);
  });

  // Purpose: a stop inside a room's outline is that room; outside it is a corridor; the number stands mid-room.
  it('finds the room a square is in', () => {
    const rooms = [{ key: '1', squares: [{ x0: 0, y0: 0, x1: 4, y1: 4 }], entryId: 'gt-1' }];
    expect(roomAt(rooms, [3, 3])?.entryId).toBe('gt-1');
    expect(roomAt(rooms, [4, 3])).toBeNull();
    expect(roomMiddle(rooms[0]!)).toEqual({ x: 2, y: 2 });
  });

  // Purpose: a stored grid row reads back as the GM's grid; a door without `secret` is not secret.
  it('reads a stored grid row', () => {
    const grid = readGridRow({ id: 'g1', place_id: 'p1', asset_id: 'a1', width: 10, height: 6, feet: 5, pixels: 100, walls: [{ line: [[5, 0], [5, 1]], squares: [[4, 0]] }], doors: [{ line: [[1, 1], [2, 1]], squares: [], closed: false }] });
    expect(grid).toMatchObject({ id: 'g1', width: 10, feet: 5, doors: [{ closed: false }] });
    expect(grid?.doors[0]?.secret).toBeUndefined();
    expect(readGridRow(null)).toBeNull();
  });
});

describe('the foot line (DM4; 82-2, 82-2 W)', () => {
  // Purpose: within the distance it counts spent and left; past it, it warns with the way on; with none, feet alone.
  it('says the feet within, past and with no distance', () => {
    expect(footLine({ spent: 40, left: 60, over: 0 }, 100, 'ft')).toEqual({ words: 'Moved 40 ft, 60 of 100 ft left this turn', past: false });
    expect(footLine({ spent: 120, left: 0, over: 20 }, 100, 'ft')).toEqual({ words: 'Moved 120 ft, 20 ft past this turn. Tap Next turn when the party stops.', past: true });
    expect(footLine({ spent: 100, left: 0, over: 0 }, 100, 'ft')).toEqual({ words: 'Moved 100 ft, 0 of 100 ft left this turn', past: false });
    expect(footLine({ spent: 15, left: null, over: 0 }, null, 'ft')).toEqual({ words: 'Moved 15 ft this turn', past: false });
  });

  // Purpose: the turn tile's figure counts down and stops at 0; 999 shows whole (82-12).
  it('words the turn tile’s figure', () => {
    expect(leftFigure(40, 100, 'ft')).toBe('60 of 100 ft left');
    expect(leftFigure(140, 100, 'ft')).toBe('0 of 100 ft left');
    expect(leftFigure(0, 999, 'ft')).toBe('999 of 999 ft left');
  });
});

describe('speed (docs/testing.md, speed rules)', () => {
  // Purpose: a step on a 40 by 30 level with many walls (its path, its fog with a light, and the GM's dim) stays
  // within a tap's budget.
  it('steps on a 40 by 30 level within a tap’s budget', () => {
    const walls: GridWall[] = [];
    // A comb of walls: every fourth column line, open at alternate ends, so the path snakes the whole level.
    for (let c = 4; c < 40; c += 4)
      for (let y = 0; y < 30; y += 1) if ((c / 4) % 2 ? y < 28 : y > 1) walls.push({ line: [[c, y], [c, y + 1]], squares: [] });
    const level = { width: 40, height: 30, walls, doors: [] };
    const started = performance.now();
    const open = openGrid(level);
    const path = shortestPath(open, [0, 0], [39, 29]);
    expect(path.kind).toBe('path');
    const squares = path.kind === 'path' ? path.squares : [];
    const cleared = fogCleared({ sight: sightGrid(level), rooms: [], path: [[0, 0], ...squares], radius: 6, explored: [] });
    const runs = dimRuns(40, 30, cleared, { whole: false, squares: [] });
    const took = performance.now() - started;
    expect(runs.length).toBeGreaterThan(0);
    console.info(`big map step on 40 by 30 (${walls.length} wall pieces, ${squares.length} squares): ${took.toFixed(1)} ms`);
    expect(took).toBeLessThan(100);
  });
});
