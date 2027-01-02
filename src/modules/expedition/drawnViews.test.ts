// What each side sees of a level that the app draws (#1864; docs/specs/crosshatch-maps.md, CM4), and what the pack's routes
// add to its squares. The drawing's own rules are levelDrawing.test.ts's. Every level is invented.
import { describe, expect, it } from 'vitest';
import type { GridMoveRow } from './bigMap.ts';
import { drawnSquares, hiddenSteps, routesOnLevel } from './drawnLevels.ts';
import { besideUnseen, exploredRuns, gmDrawing, playersDrawing, squareRuns, type LevelToDraw } from './drawnViews.ts';
import type { LevelPlace } from './levelFile.ts';
import type { LevelGridRow } from './levelGrids.ts';
import { readLevelMap } from './levelMap.ts';
import { packGrid } from './packGrid.ts';
import type { RevealRow } from './playersMap.ts';

const places = new Map<string, LevelPlace>(
  [
    { id: 'cellar', parentId: null, vtt: true },
    { id: 'lamp-room', parentId: 'cellar', vtt: false },
    { id: 'cell', parentId: 'cellar', vtt: false },
    { id: 'loft', parentId: null, vtt: true },
  ].map((place) => [place.id, place]),
);
const route = (packEntryId: string, data: Record<string, unknown>) => ({ packEntryId, data });
const SECRET = route('secret', { type: 'secret', hidden: true, from: 'lamp-room', to: 'cell', door: { x: 4, y: 1.5 } });
const STAIR = route('stair', { type: 'stairs', from: 'loft', to: 'cellar', fromSquare: { x: 8, y: 8 }, toSquare: { x: 1, y: 4 } });
const SHAFT = route('shaft', { type: 'secret', hidden: true, from: 'cellar', to: 'loft', fromSquare: { x: 5, y: 3 }, toSquare: { x: 2, y: 2 } });

/** The lamp room, and the cell behind its secret door; steps south of each. */
const VTT = {
  columns: 7,
  rows: 5,
  rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }, { key: '2', squares: [[4, 0, 7, 3]] }],
  doors: [{ x: 4, y: 1.5 }],
  stairs: [{ squares: [1, 4, 2, 5], down: 'south' }, { squares: [5, 3, 6, 4], down: 'south' }],
};
const level = (routes = [SECRET, STAIR, SHAFT]): LevelToDraw => {
  const squares = drawnSquares(readLevelMap({ vtt: VTT }), routesOnLevel('cellar', places, routes))!;
  const made = packGrid(squares.map, squares.routes)!;
  return { grid: { id: 'grid', ...made } as unknown as LevelGridRow, squares, unfound: new Set(made.doors.flatMap((door, i) => (door.secret ? [i] : []))) };
};
const moved = (explored: [number, number][], group = 1) => ({ grid_id: 'grid', group_number: group, explored, undone: false }) as unknown as GridMoveRow;
const LAMP_ROOM: [number, number][] = Array.from({ length: 16 }, (_, i) => [i % 4, Math.floor(i / 4)]);

describe('what the pack’s routes add to a level’s squares', () => {
  // Purpose: a hidden way inside the level marks its door; a way off the level keeps its own square there, never the other
  // level's; a plain way inside the level adds nothing.
  it('reads the hidden doors inside the level, and the squares of the ways off it', () => {
    const plain = route('door', { type: 'door', from: 'lamp-room', to: 'cell', door: { x: 4, y: 2.5 } });
    expect(routesOnLevel('cellar', places, [SECRET, STAIR, SHAFT, plain])).toEqual({
      hiddenDoors: [{ x: 4, y: 1.5 }],
      waySquares: [{ x: 1, y: 4, hidden: false, route: 'stair' }, { x: 5, y: 3, hidden: true, route: 'shaft' }],
    });
  });

  // Purpose: squares that lack something are no drawing: the level stays without a map.
  it('gives no squares where they are not complete', () => {
    expect(drawnSquares(readLevelMap({ vtt: { ...VTT, doors: undefined } }), { hiddenDoors: [], waySquares: [] })).toBeNull();
    expect(drawnSquares(null, { hiddenDoors: [], waySquares: [] })).toBeNull();
  });

  // Purpose: only the steps of a hidden way are that way's own (the doors round them open with it).
  it('names the steps that a hidden way uses', () => {
    expect(hiddenSteps(level().squares)).toEqual([{ route: 'shaft', squares: expect.objectContaining({ x0: 5, y0: 3, x1: 6, y1: 4 }) }]);
  });
});

describe('the two drawings', () => {
  // Purpose: the GM gets the whole level, both stairs with it.
  it('gives the GM all of it', () => {
    expect(gmDrawing(level(), new Set())!.stairs).toHaveLength(2);
  });

  // Purpose (hard rule 5): the players' drawing is the one of a level that never had the secret room, whatever is hidden
  // there: nothing in it tells that more is kept from them.
  it('gives the players what they would get if the hidden part had never been written', () => {
    const hidden = playersDrawing(level(), new Set(), [moved(LAMP_ROOM)], [], 1);
    const bare = drawnSquares(readLevelMap({ vtt: { ...VTT, rooms: VTT.rooms.slice(0, 1), doors: [], stairs: VTT.stairs.slice(0, 1) } }), routesOnLevel('cellar', places, [STAIR]))!;
    const without: LevelToDraw = { grid: { id: 'grid', ...packGrid(bare.map, bare.routes)! } as unknown as LevelGridRow, squares: bare, unfound: new Set() };
    expect(hidden).toEqual(playersDrawing(without, new Set(), [moved(LAMP_ROOM)], [], 1));
  });

  // Purpose: a group's drawing holds what that group explored and what was revealed to it, and not another group's part.
  it('goes by the group, and by what was revealed', () => {
    const cell: RevealRow = { id: 'r', gridId: 'grid', group: null, label: 'Cell', squares: [[6, 0]], whole: false } as unknown as RevealRow;
    const second = [moved(LAMP_ROOM, 2)];
    const floors = (moves: GridMoveRow[], reveals: RevealRow[]) => JSON.stringify(playersDrawing(level(), new Set(), moves, reveals, 1));
    expect(floors(second, [])).toBe(floors([], []));
    expect(floors(second, [cell])).not.toBe(floors([], []));
  });

  // Purpose: a hidden way that the GM showed is a way as any other: its steps come to the players with the squares they know.
  it('draws the steps of a hidden way once it is shown', () => {
    const all: [number, number][] = [...LAMP_ROOM, ...Array.from({ length: 9 }, (_, i): [number, number] => [4 + (i % 3), Math.floor(i / 3)]), [5, 3]];
    const steps = (shown: string[]) => playersDrawing(level(), new Set(shown), [moved(all)], [], 1)!.stairs.filter((stair) => stair.squares.x0 === 5).length;
    expect([steps([]), steps(['shaft'])]).toEqual([0, 1]);
  });
});

describe('the floor that the party explored', () => {
  // Purpose: squares in any order, some twice, are few runs along the rows, and every group's are in it with the revealed ones.
  it('puts squares into runs, each once', () => {
    expect(squareRuns([[2, 1], [0, 0], [1, 0], [1, 0], [3, 0], [3, 1]])).toEqual([[0, 0, 2], [3, 0, 1], [2, 1, 2]]);
    expect(exploredRuns([moved([[0, 0]]), moved([[1, 0]], 2)], [[2, 0]], 'grid')).toEqual([[0, 0, 3]]);
  });

  // Purpose: an open door's gap is white only between two explored squares; beside one that is not, it has the grey floor's colour.
  it('tells a door beside floor not explored', () => {
    const unseen = besideUnseen([[0, 0], [1, 0]]);
    expect(unseen({ squares: [[0, 0], [1, 0]] })).toBe(false);
    expect(unseen({ squares: [[1, 0], [2, 0]] })).toBe(true);
  });
});
