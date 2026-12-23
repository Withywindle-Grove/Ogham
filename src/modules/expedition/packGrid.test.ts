// A level's walls and doors from the pack's squares (crosshatch-maps CM4; #1860), on small invented levels: where the
// party can walk, which door is secret, and that what is unclear stays shut.
import { describe, expect, it } from 'vitest';
import type { Square } from './dungeonMaps.ts';
import { canStep, walkGrid } from './gridPath.ts';
import { readLevelMap } from './levelMap.ts';
import type { RoutesOnLevel } from './levelSquares.ts';
import { packGrid } from './packGrid.ts';

/** Two rooms side by side (columns 0 to 2 and 3 to 5, rows 0 to 2) over a corridor along row 3; one door to each. */
const LEVEL = {
  columns: 8, rows: 6,
  rooms: [{ key: '1', squares: [[0, 0, 3, 3]] }, { key: '2', squares: [[3, 0, 6, 3]] }],
  corridors: [[0, 3, 6, 4]] as number[][],
  doors: [{ x: 1.5, y: 3 }, { x: 4.5, y: 3 }] as { x: number; y: number; opening?: boolean }[],
};
const made = (fields: object = {}, routes: Partial<RoutesOnLevel> = {}) =>
  packGrid(readLevelMap({ vtt: { ...LEVEL, ...fields } })!, { hiddenDoors: [], waySquares: [], ...routes });
/** Whether a party steps from one square to the next, before any secret door is found. */
function steps(grid: ReturnType<typeof made>, from: Square, to: Square) {
  const walk = walkGrid(grid!, new Set(grid!.doors.flatMap((door, i) => (door.secret ? [i] : []))));
  return canStep(walk, from, to);
}
const doorAt = (grid: ReturnType<typeof made>, x: number, y: number) => grid!.doors.find(({ line: [a, b] }) => (a![0] + b![0]) / 2 === x && (a![1] + b![1]) / 2 === y);

describe('the grid from the pack’s squares', () => {
  // Purpose: a wall between two rooms, between a room and a corridor, and before the rock and the grid's edge; a door
  // lets the party through; corridor squares side by side are open, in one rectangle or two.
  it('walls off each room but at its doors', () => {
    const grid = made({ corridors: [[0, 3, 3, 4], [3, 3, 6, 4]] });
    expect(grid).toMatchObject({ width: 8, height: 6, feet: 5 });
    expect(steps(grid, [2, 1], [3, 1])).toBe(false);
    expect(steps(grid, [0, 2], [0, 3])).toBe(false);
    expect(steps(grid, [1, 2], [1, 3])).toBe(true);
    expect(steps(grid, [2, 3], [3, 3])).toBe(true);
    expect(steps(grid, [5, 1], [6, 1])).toBe(false);
    expect(doorAt(grid, 1.5, 3)).toEqual({ line: [[1, 3], [2, 3]], squares: [[1, 2], [1, 3]], closed: true });
  });

  // Purpose: each wall is one edge long and names the squares it stands between, those off the grid left out, as the
  // database takes them.
  it('writes each wall as the database keeps it', () => {
    const { walls } = made()!;
    expect(walls).toContainEqual({ line: [[3, 1], [3, 2]], squares: [[2, 1], [3, 1]] });
    expect(walls).toContainEqual({ line: [[0, 1], [0, 2]], squares: [[0, 1]] });
    expect(walls.every(({ line, squares }) => Math.hypot(line[1]![0] - line[0]![0], line[1]![1] - line[0]![1]) === 1 && squares.length > 0)).toBe(true);
  });

  // Purpose: an opening is a gap: no wall and no door.
  it('leaves a gap at an opening', () => {
    const grid = made({ doors: [LEVEL.doors[0], { x: 4.5, y: 3, opening: true }] });
    expect(steps(grid, [4, 2], [4, 3])).toBe(true);
    expect(grid!.doors).toHaveLength(1);
  });

  // Purpose: a door between two squares of one corridor stands there.
  it('puts a door inside a corridor', () => {
    expect(doorAt(made({ doors: [...LEVEL.doors, { x: 3, y: 3.5 }] }), 3, 3.5)).toBeDefined();
  });

  // Purpose: squares that are not complete give no grid: here room 2 has no way in.
  it('gives none for squares that are not complete', () => {
    expect(made({ doors: [LEVEL.doors[0]] })).toBeNull();
    expect(made({ doors: undefined })).toBeNull();
  });
});

describe('a hidden way’s door', () => {
  const DOOR = { x: 3, y: 1.5 };
  // Purpose: listed as a door, listed as an opening, written twice, or not listed, it is one secret door, and no party
  // walks through before it is found.
  it.each([
    ['listed', [DOOR]],
    ['an opening', [{ ...DOOR, opening: true }]],
    ['written twice', [DOOR, { ...DOOR, opening: true }, DOOR]],
    ['not listed', []],
  ])('is secret: %s', (_, more) => {
    const grid = made({ doors: [...LEVEL.doors, ...more] }, { hiddenDoors: [DOOR] });
    expect(doorAt(grid, 3, 1.5)).toMatchObject({ closed: true, secret: true });
    expect(grid!.doors).toHaveLength(3);
    expect(steps(grid, [2, 1], [3, 1])).toBe(false);
  });

  // Purpose: a hidden way's door that names no one edge changes nothing: the wall stays.
  it('keeps the wall where the door names no edge', () => {
    expect(made({}, { hiddenDoors: [{ x: 3, y: 1 }] })).toEqual(made());
  });
});

describe('the edge of the floor', () => {
  // Purpose: a door to the outside is there to see, and nobody walks through it into the rock; an opening there is a wall.
  it('lets nobody walk into the rock', () => {
    const grid = made({ doors: [...LEVEL.doors, { x: 6, y: 0.5 }, { x: 6, y: 1.5, opening: true }, { x: 7.5, y: 5 }] });
    expect(doorAt(grid, 6, 0.5)).toBeDefined();
    expect(steps(grid, [5, 0], [6, 0])).toBe(false);
    expect(steps(grid, [5, 1], [6, 1])).toBe(false);
    expect(grid!.doors).toHaveLength(3);
  });

  // Purpose: a part that reaches past the grid is cut at its edge, so the database takes every square.
  it('cuts a part at the grid’s edge', () => {
    const grid = made({ corridors: [[0, 3, 12, 4]] })!;
    expect(grid.walls.flatMap((wall) => wall.squares).every(([x, y]) => x < 8 && y < 6)).toBe(true);
    expect(steps(grid, [6, 3], [7, 3])).toBe(true);
  });
});

describe('steps that stand against the floor', () => {
  // Purpose: steps are open to the one part they stand against, along their own squares, and to no rock.
  it('are open to the part they stand against', () => {
    const stairs = [{ squares: [6, 1, 8, 2], down: 'east' }];
    const grid = made({ stairs }, { waySquares: [{ x: 7, y: 1, hidden: false }] });
    // A stair that no way uses is rock: the checker names it.
    expect(steps(made({ stairs }), [5, 1], [6, 1])).toBe(false);
    expect(steps(grid, [5, 1], [6, 1])).toBe(true);
    expect(steps(grid, [6, 1], [7, 1])).toBe(true);
    expect(steps(grid, [6, 1], [6, 2])).toBe(false);
  });

  // Purpose: a way's square with no stair written is one step, open the same way.
  it('take a way’s one square', () => {
    expect(steps(made({}, { waySquares: [{ x: 6, y: 1, hidden: false }] }), [5, 1], [6, 1])).toBe(true);
  });

  // Purpose: the steps of a hidden way are behind a secret door on each edge where they would be open, also where the
  // list has a door or an opening there; steps that an open way uses too are not hidden.
  it('are behind a secret door when their way is hidden', () => {
    const hidden = { x: 6, y: 1, hidden: true };
    for (const more of [[], [{ x: 6, y: 1.5 }], [{ x: 6, y: 1.5, opening: true }]]) {
      const grid = made({ doors: [...LEVEL.doors, ...more] }, { waySquares: [hidden] });
      expect(doorAt(grid, 6, 1.5)).toMatchObject({ secret: true });
      expect(steps(grid, [5, 1], [6, 1])).toBe(false);
    }
    expect(steps(made({}, { waySquares: [hidden, { ...hidden, hidden: false }] }), [5, 1], [6, 1])).toBe(true);
  });

  // Purpose: steps that touch one corridor on both sides of a secret door across it would lead round that door, so they
  // are shut; with a plain door there, or an opening that says where they lead, they are not.
  it('never lead round a secret door', () => {
    const across = { x: 3, y: 3.5 };
    const way = { waySquares: [{ x: 2, y: 4, hidden: false }] };
    const level = { doors: [...LEVEL.doors, across], stairs: [{ squares: [2, 4, 4, 5], down: 'south' }] };
    const shut = made(level, { ...way, hiddenDoors: [across] });
    expect([steps(shut, [2, 3], [2, 4]), steps(shut, [3, 3], [3, 4])]).toEqual([false, false]);
    expect(steps(made(level, way), [2, 3], [2, 4])).toBe(true);
    const said = made({ ...level, doors: [...level.doors, { x: 2.5, y: 4, opening: true }] }, { ...way, hiddenDoors: [across] });
    expect([steps(said, [2, 3], [2, 4]), steps(said, [3, 3], [3, 4])]).toEqual([true, false]);
  });

  // Purpose: two flights with a door between them, one on each side of a secret door, would lead round it together: they
  // don't, whichever stands first.
  it('never lead round a secret door over two flights', () => {
    const across = { x: 3, y: 3.5 };
    const grid = made({ doors: [...LEVEL.doors, across, { x: 3, y: 4.5 }] }, { waySquares: [{ x: 2, y: 4, hidden: false }, { x: 3, y: 4, hidden: false }], hiddenDoors: [across] });
    expect(steps(grid, [2, 4], [3, 4])).toBe(true);
    expect([steps(grid, [2, 3], [2, 4]), steps(grid, [3, 3], [3, 4])].filter(Boolean)).toHaveLength(1);
  });

  // Purpose: steps between a room and a corridor would lead round the wall between them, and round a secret door in it:
  // they are open to neither, until a door or an opening says where they lead.
  it('never lead round a wall between two parts', () => {
    const corner = { corridors: [...LEVEL.corridors, [6, 3, 7, 4]] };
    const way = { waySquares: [{ x: 6, y: 2, hidden: false }] };
    const shut = made(corner, way);
    expect(steps(shut, [5, 2], [6, 2])).toBe(false);
    expect(steps(shut, [6, 3], [6, 2])).toBe(false);
    const said = made({ ...corner, doors: [...LEVEL.doors, { x: 6, y: 2.5, opening: true }] }, way);
    expect(steps(said, [5, 2], [6, 2])).toBe(true);
    expect(steps(said, [6, 3], [6, 2])).toBe(false);
  });
});
