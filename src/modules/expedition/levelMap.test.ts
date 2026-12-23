// A dungeon level's map as the pack writes it (dungeon-maps DM2; dxa-1, dxa-3, dxa-4, dxa-10, dxa-11): the level's
// `vtt` block (its VTT file, the square's feet, the grid's size, its rooms' outlines, its windows kept as written), a
// secret route's `door` and a way between levels' `fromSquare` and `toSquare`. Every pack, place and number here is
// invented ("The Gull Tower").
import { describe, expect, it } from 'vitest';
import { readRoute } from '../library/routes.ts';
import { doorOfRoute, inRoom, readLevelMap } from './levelMap.ts';
import type { Door } from './vttReader.ts';

const gullGround = {
  id: 'gt-ground', name: 'Ground floor', type: 'floor', parentId: 'gt', mapId: 'gt-map-ground',
  vtt: {
    file: 'maps/gull-ground.uvtt',
    squareFeet: 5,
    columns: 24,
    rows: 16,
    rooms: [
      { key: '1', squares: [[2, 2, 7, 10]] },
      { key: '2', squares: [[8, 2, 12, 10], [12, 4, 14, 6]] },
    ],
    windows: [{ room: '1', from: { x: 1, y: 4 }, to: { x: 1, y: 4.5 } }],
  },
};

/** What a level that writes nothing to draw it from reads as (crosshatch-maps CM1). */
const nothingToDraw = { corridors: [], doors: null, stairs: [], features: [], draw: false };

describe("a level's map in the pack (DM2)", () => {
  // Purpose: the level's VTT file, its square's feet, its grid's size and each room's outline come back as written, so
  // the GM is told which file to add and the big map knows its rooms.
  it('reads the file, the square size, the grid and the rooms', () => {
    expect(readLevelMap(gullGround)).toEqual({
      file: 'maps/gull-ground.uvtt',
      squareFeet: 5,
      columns: 24,
      rows: 16,
      rooms: [
        { key: '1', squares: [{ x0: 2, y0: 2, x1: 7, y1: 10 }] },
        { key: '2', squares: [{ x0: 8, y0: 2, x1: 12, y1: 10 }, { x0: 12, y0: 4, x1: 14, y1: 6 }] },
      ],
      ...nothingToDraw,
    });
  });

  // Purpose: a place with no `vtt` block is not a level; nor is one whose block names no file and lacks the grid's
  // size or a room.
  it('reads no level map without a block, or without a file and squares', () => {
    expect(readLevelMap({ id: 'gt-yard', name: 'Yard' })).toBeNull();
    expect(readLevelMap({ id: 'gt-yard', vtt: { squareFeet: 5 } })).toBeNull();
    const squares = { ...gullGround.vtt, file: '' };
    expect(readLevelMap({ id: 'gt-yard', vtt: { ...squares, columns: undefined } })).toBeNull();
    expect(readLevelMap({ id: 'gt-yard', vtt: { ...squares, rows: 0 } })).toBeNull();
    expect(readLevelMap({ id: 'gt-yard', vtt: { ...squares, rooms: [{ key: '1', squares: [] }] } })).toBeNull();
    expect(readLevelMap({ id: 'gt-yard', vtt: 'gull.uvtt' })).toBeNull();
  });

  // Purpose: a square size or a grid size that isn't a whole number of 1 or more reads as none (the reader's 5 ft and
  // the file's own grid then stand), and a room with no key or a broken square list keeps only what reads.
  it('leaves out what it cannot read, never guessing', () => {
    const read = readLevelMap({
      vtt: {
        file: ' maps/gull-loft.uvtt ', squareFeet: 'five', columns: 0, rows: 2.5,
        rooms: [{ squares: [[0, 0, 1, 1]] }, { key: 3, squares: [[1, 1, 2, 2], [4, 4, 3, 5], 'x', [1, 2]] }, 'room'],
      },
    });
    expect(read).toEqual({
      file: 'maps/gull-loft.uvtt', squareFeet: null, columns: null, rows: null,
      rooms: [{ key: '3', squares: [{ x0: 1, y0: 1, x1: 2, y1: 2 }] }],
      ...nothingToDraw,
    });
  });

  // Purpose: a square is in a room when it lies inside one of the room's rectangles (the far edges not included), so
  // the marker stopping there names the room (DM4).
  it('finds the room a square is in', () => {
    const map = readLevelMap(gullGround);
    expect(map && inRoom(map, { x: 2, y: 2 })).toBe('1');
    expect(map && inRoom(map, { x: 13, y: 5 })).toBe('2');
    expect(map && inRoom(map, { x: 7, y: 5 })).toBeNull();
    expect(map && inRoom(map, { x: 14, y: 5 })).toBeNull();
  });
});

describe('the squares the app draws a level from (crosshatch-maps CM1)', () => {
  const room = { key: '1', squares: [[1, 8, 6, 13]] };
  const drawn = (vtt: Record<string, unknown>) => readLevelMap({ vtt: { columns: 24, rows: 16, rooms: [room], ...vtt } });

  // Purpose: a level with no map file reads whole: its corridors, doors, stairs, features, its rooms' shapes and the
  // pack's mark, as written. An empty list of doors is a list; none written is not.
  it('reads a level with no file', () => {
    expect(drawn({
      squareFeet: 5,
      rooms: [room, { key: '4', squares: [[17, 9, 23, 12]], shape: 'cave' }, { key: '6', squares: [[7, 12, 11, 16]], shape: 'round' }],
      corridors: [[6, 10, 17, 11]],
      doors: [{ x: 6, y: 10.5 }, { x: 8.5, y: 12, opening: true }],
      stairs: [{ squares: [1, 13, 2, 15], down: 'south' }],
      features: [{ kind: 'pillar', at: [10, 2.5], seen: true }, { kind: 'pit', squares: [19, 2.5, 21, 4] }],
      draw: true,
    })).toEqual({
      file: null, squareFeet: 5, columns: 24, rows: 16,
      rooms: [
        { key: '1', squares: [{ x0: 1, y0: 8, x1: 6, y1: 13 }] },
        { key: '4', squares: [{ x0: 17, y0: 9, x1: 23, y1: 12 }], shape: 'cave' },
        { key: '6', squares: [{ x0: 7, y0: 12, x1: 11, y1: 16 }], shape: 'round' },
      ],
      corridors: [{ x0: 6, y0: 10, x1: 17, y1: 11 }],
      doors: [{ x: 6, y: 10.5, opening: false }, { x: 8.5, y: 12, opening: true }],
      stairs: [{ squares: { x0: 1, y0: 13, x1: 2, y1: 15 }, down: 'south' }],
      features: [{ kind: 'pillar', seen: true, at: { x: 10, y: 2.5 } }, { kind: 'pit', seen: false, squares: { x0: 19, y0: 2.5, x1: 21, y1: 4 } }],
      draw: true,
    });
    expect(drawn({ doors: [] })?.doors).toEqual([]);
    expect(drawn({})?.doors).toBeNull();
  });

  // Purpose: a door off the grid's lines, on a crossing of two lines, off the middle of a square's edge, before the
  // grid's start or not a point is left out.
  it('leaves out a door that is not the middle of one edge', () => {
    expect(drawn({ doors: [{ x: 6.5, y: 10.5 }, { x: 6, y: 10 }, { x: 6, y: 10.25 }, { x: -1, y: 2.5 }, { x: '6', y: 10.5 }, [6, 10.5], null] })?.doors).toEqual([]);
  });

  // Purpose: a corridor off whole squares, a stair with no known side, and a feature of an unknown kind, off the halves,
  // or with no place or two, are each left out; nothing is guessed from what is left of them.
  it('leaves out a corridor, a stair and a feature it cannot read', () => {
    const read = drawn({
      corridors: [[1, 1, 2.5, 2], [4, 4, 4, 6], 'east'],
      stairs: [{ squares: [1, 13, 2, 15] }, { squares: [1, 13, 2, 15], down: 'South' }, { squares: [1, 13.5, 2, 15], down: 'south' }, null],
      features: [
        { kind: 'altar', at: [2, 9] }, { kind: 'constructor', at: [2, 9] }, { kind: 'well', at: [2.3, 9] }, { kind: 'well', at: [2, 9, 1] }, { kind: 'well', at: null },
        { kind: 'well' }, { kind: 'well', at: [2, 9], squares: [2, 9, 3, 10] }, { kind: 'water', squares: [3, 9, 2, 10] }, 'pit',
      ],
    });
    expect(read).toMatchObject({ corridors: [], stairs: [], features: [] });
  });

  // Purpose: a pit is the GM's alone, a door is a door and a level keeps its picture unless the pack says `true`; any
  // other value is no yes.
  it('takes only true for a yes', () => {
    const read = drawn({ draw: 'yes', doors: [{ x: 6, y: 10.5, opening: 'yes' }], features: [{ kind: 'pit', at: [2, 9], seen: 1 }] });
    expect(read).toMatchObject({ draw: false, doors: [{ opening: false }], features: [{ seen: false }] });
  });

  // Purpose: a room with an unknown shape, or a round room of two rectangles, keeps its squares and loses its shape.
  it('keeps the squares of a room whose shape it cannot draw', () => {
    const read = drawn({ rooms: [{ ...room, shape: 'star' }, { key: '6', squares: [[7, 12, 11, 15], [7, 15, 10, 16]], shape: 'round' }] });
    expect(read?.rooms.map((r) => [r.key, r.squares.length, 'shape' in r])).toEqual([['1', 1, false], ['6', 2, false]]);
  });
});

describe("a secret door's tie to the file's door (DM2)", () => {
  const doors: Door[] = [
    { at: { x: 7, y: 6 }, from: { x: 7, y: 5.5 }, to: { x: 7, y: 6.5 }, closed: true },
    { at: { x: 12, y: 5 }, from: { x: 12, y: 4.5 }, to: { x: 12, y: 5.5 }, closed: true },
  ];

  // Purpose: a secret route's `door` (the door's middle, in squares from the grid's top-left) reads back, and names the
  // file's door standing there, within half a square.
  it('reads the door and finds it in the file', () => {
    const route = readRoute('gt-route-closet', { from: 'gt-2', to: 'gt-closet', type: 'secret', hidden: true, door: { x: 12.2, y: 5 } });
    expect(route?.door).toEqual({ x: 12.2, y: 5 });
    expect(route?.door && doorOfRoute(route.door, doors)).toBe(1);
  });

  // Purpose: a door position with no door of the file near it ties to none; a route without a door reads as before.
  it('ties to no door when none stands there, and reads none when not written', () => {
    expect(doorOfRoute({ x: 3, y: 3 }, doors)).toBeNull();
    expect(readRoute('gt-route-hall', { from: 'gt-1', to: 'gt-2' })).not.toHaveProperty('door');
    expect(readRoute('gt-route-hall', { from: 'gt-1', to: 'gt-2', door: { x: 'a', y: 1 } })).not.toHaveProperty('door');
  });
});

describe('a way between levels and its squares (DM2)', () => {
  // Purpose: a way's square on its `from` level and on its `to` level read back as whole squares, so "Take the stairs?"
  // (DM7) can move the marker to the other end.
  it('reads both squares', () => {
    const route = readRoute('gt-stairs-up', { from: 'gt-ground', to: 'gt-loft', type: 'stairs', fromSquare: { x: 4, y: 10 }, toSquare: { x: 4, y: 2 } });
    expect(route).toMatchObject({ fromSquare: { x: 4, y: 10 }, toSquare: { x: 4, y: 2 } });
  });

  // Purpose: a square that isn't two whole numbers of 0 or more reads as none.
  it('reads no square that is not whole', () => {
    const route = readRoute('gt-stairs-up', { from: 'gt-ground', to: 'gt-loft', fromSquare: { x: 4.5, y: 10 }, toSquare: { x: -1, y: 2 } });
    expect(route).not.toHaveProperty('fromSquare');
    expect(route).not.toHaveProperty('toSquare');
  });
});
