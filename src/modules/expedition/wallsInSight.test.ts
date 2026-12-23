// Which parts of a map file's walls players get (crosshatch-maps CM2, step 1; #1860; hard rule 5): what is in sight of a
// known square's middle, to the point. A hidden room behind the wall changes none of it, wherever its walls start and
// wherever the file cuts the wall around the secret door.
import { describe, expect, it } from 'vitest';
import type { Square } from './dungeonMaps.ts';
import { levelDrawing } from './levelDrawing.ts';
import { readLevelMap } from './levelMap.ts';
import { wallsInSight, type WallPiece } from './wallsInSight.ts';

type Line = [number, number][];
const squaresOf = ([x0, y0, x1, y1]: readonly number[]): Square[] =>
  Array.from({ length: (x1! - x0!) * (y1! - y0!) }, (_, i): Square => [x0! + (i % (x1! - x0!)), y0! + Math.floor(i / (x1! - x0!))]);

describe('a hidden room behind a map file’s wall leaves no trace (hard rule 5)', () => {
  // Purpose: the players' drawing with the secret door and the room behind it is, to the last number, the drawing of the
  // file with one whole wall there, in each case where one point of a wall once spoke for the whole piece.
  it.each<{ what: string; room: [number, number, number, number]; shared: Line[]; wall: [Line, Line, Line]; hidden: Line; drawn: number[] }>([
    {
      what: 'a pillar before the secret door hides a part of the wall',
      room: [1, 1, 7, 4],
      shared: [[[1, 3.9], [1, 1], [7, 1], [7, 3.9]], [[3.6, 3.55], [3.8, 3.55], [3.8, 3.75], [3.6, 3.75], [3.6, 3.55]]],
      wall: [[[1, 3.9], [3.6, 3.9]], [[3.6, 3.9], [4.3, 3.9]], [[4.3, 3.9], [7, 3.9]]],
      hidden: [[2.4, 3.9], [2.4, 7], [5, 7], [5, 3.9]],
      drawn: [1, 3.9, 7, 3.9],
    },
    {
      what: 'a hidden wall leaves the room’s corner at a small angle',
      room: [2, 2, 5, 7],
      shared: [[[4.51, 2], [2, 2], [2, 6.98], [4.51, 6.98]]],
      wall: [[[4.51, 2], [4.51, 5.5]], [[4.51, 5.5], [4.51, 6.3]], [[4.51, 6.3], [4.51, 6.98]]],
      hidden: [[4.51, 4.5], [5.51, 5.1], [4.66, 8.48], [4.51, 6.98]],
      drawn: [4.51, 2, 4.51, 6.98],
    },
    {
      what: 'a hidden wall runs a hair behind the known one and past the room’s corner',
      room: [1, 1, 7, 4],
      shared: [[[1, 3.8], [1, 1], [6.6, 1], [6.6, 3.8]]],
      wall: [[[1, 3.8], [3, 3.8]], [[3, 3.8], [4, 3.8]], [[4, 3.8], [6.6, 3.8]]],
      hidden: [[2.4, 3.8], [2.4, 7], [9, 7], [9, 3.804], [4.2, 3.804]],
      drawn: [1, 3.8, 6.6, 3.8],
    },
    {
      what: 'a hidden wall runs on the known one’s line and past the room’s corner',
      room: [1, 1, 7, 4],
      shared: [[[1, 3.8], [1, 1], [6.6, 1], [6.6, 3.8]]],
      wall: [[[1, 3.8], [3, 3.8]], [[3, 3.8], [4, 3.8]], [[4, 3.8], [6.6, 3.8]]],
      hidden: [[2.4, 3.8], [2.4, 7], [9, 7], [9, 3.8], [5, 3.8]],
      drawn: [1, 3.8, 6.6, 3.8],
    },
    {
      what: 'a hidden wall ends in the middle of a slanted wall, rounded a hair to the room’s side',
      room: [6, 7, 10, 10],
      shared: [[[9.6274, 7.168], [9.6876, 9.8173], [6.4884, 9.8899], [6.4283, 7.2406]]],
      wall: [[[9.6274, 7.168], [8.0278, 7.2043]], [[8.0278, 7.2043], [6.8282, 7.2315]], [[6.8282, 7.2315], [6.4283, 7.2406]]],
      hidden: [[8.5277, 7.193], [6.9759, 4.9276], [7.219, 6.8226], [6.6282, 7.2361]],
      drawn: [6.43, 7.24, 9.63, 7.17],
    },
  ])('$what', ({ room, shared, wall, hidden, drawn }) => {
    const map = readLevelMap({ vtt: { columns: 12, rows: 12, rooms: [{ key: '1', squares: [room] }] } })!;
    const known = squaresOf(room);
    const lines = (all: Line[]) => all.map((line) => ({ line }));
    const size = { width: 12, height: 12 };
    const plain = { ...size, walls: lines([...shared, [wall[0][0]!, wall[2][1]!]]), doors: [] };
    const secret = { ...size, walls: lines([...shared, wall[0], wall[2], hidden]), doors: lines([wall[1]]) };
    const drawing = levelDrawing({ grid: secret, map, ways: [] }, { kind: 'players', known, unfound: new Set([0]) });
    expect(drawing).toEqual(levelDrawing({ grid: plain, map, ways: [] }, { kind: 'players', known, unfound: new Set() }));
    // The wall itself is in it, end to end.
    expect(drawing.walls).toContainEqual(drawn);
  });
});

describe('the parts of a wall in sight', () => {
  // A wall across square 1,0 at 0.9, with a short wall before it that hides its part from 1.3 to 1.7 from the middle.
  const wall: WallPiece = { line: [1, 0.9, 2, 0.9], squares: [[1, 0]] };
  const before: WallPiece = { line: [1.4, 0.7, 1.6, 0.7], squares: [[1, 0]] };
  const knows = (...squares: Square[]) => ([x, y]: Square) => squares.some((square) => square[0] === x && square[1] === y);
  const across = (squares: Square[]) => wallsInSight([wall, before], knows(...squares), 0.005).filter(({ line }) => line[1] === 0.9).map(({ line }) => line.map((n) => Number(n.toFixed(6))));

  // Purpose: the part behind another wall is cut out where the line of sight says, not the whole piece.
  it('leaves out what another wall hides', () => {
    expect(across([[1, 0]])).toEqual([[1, 0.9, 1.3, 0.9], [1.7, 0.9, 2, 0.9]]);
  });

  // Purpose: known squares beside it look past the wall in front, from both sides; unknown ones see nothing.
  it('adds what the known squares beside it see', () => {
    expect(across([[0, 0], [1, 0], [2, 0]])).toEqual([[1, 0.9, 2, 0.9]]);
    expect(across([[0, 0], [2, 0]])).toEqual([]);
  });
});
