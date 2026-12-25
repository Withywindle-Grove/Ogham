// What a group has in sight on a dungeon level, sent with a move or a door's change (SB21, SB23; #1791), on an invented
// passage one square high. In plain words:
//   * a door goes by a plain way before a hidden one, and never by a hidden way that only may be behind it;
//   * only an open door lets the marker and the light through, and one the party has not found is wall even when open;
//   * a group has in sight the doors its light reaches, not through a shut door, and every door of a room it enters;
//   * a room walked through counts, once, in the order entered; one with no number doesn't.
import { describe, expect, it } from 'vitest';
import { doorsInSight, doorsNow, roomsEntered, wayOfDoor } from './doorSights.ts';
import type { GridDoor, Square } from './dungeonMaps.ts';
import type { LevelRoom } from './levelMap.ts';

/** A door on the grid line left of column `x`, between the squares on its two sides. */
const door = (x: number): GridDoor => ({ line: [[x, 0], [x, 1]], squares: [[x - 1, 0], [x, 0]], closed: true });
const DOORS = [door(3), door(6)];
const room = (key: string, ...columns: [number, number][]): LevelRoom => ({ key, squares: columns.map(([x0, x1]) => ({ x0, y0: 0, x1, y1: 1 })) });
const along = (...columns: number[]): Square[] => columns.map((x) => [x, 0]);
const sees = (open: number[], path: Square[], radius: number | null, rooms: LevelRoom[] = [], unfound: number[] = []) =>
  doorsInSight({ level: { width: 10, height: 1, walls: [], doors: doorsNow(DOORS, new Set(open), new Set(unfound)) }, rooms, path, radius });

describe('the way a door goes by', () => {
  it('is a plain way before a hidden one, else the first, else none', () => {
    // Purpose: a door that a plain and a hidden way both name keeps one state, the plain way's.
    const ties = [{ door: 0, route: 'crawl', hidden: true }, { door: 0, route: 'arch', hidden: false }, { door: 1, route: 'crawl', hidden: true }, { door: 1, route: 'flue', hidden: true }];
    expect(wayOfDoor(ties, 0)).toBe('arch');
    expect(wayOfDoor(ties, 1)).toBe('crawl');
    expect(wayOfDoor(ties, 2)).toBeNull();
  });

  it('is never a hidden way that only may be behind it', () => {
    // Purpose (#1955): such a way's state would be that of every door no way names, and one of them set by the GM would
    // set them all. The door keeps a state of its own.
    const ties = [{ door: 0, route: 'crawl', hidden: true, guess: true as const }, { door: 1, route: 'crawl', hidden: true, guess: true as const }, { door: 1, route: 'flue', hidden: true }];
    expect(wayOfDoor(ties, 0)).toBeNull();
    expect(wayOfDoor(ties, 1)).toBe('flue');
  });
});

describe('the doors as they stand', () => {
  it('lets the marker and the light through an open door only', () => {
    // Purpose: whatever the file says of a door, its state in play decides.
    expect(doorsNow([{ ...door(3), closed: false }, door(6)], new Set([1]), new Set()).map((d) => d.closed)).toEqual([true, false]);
  });

  it('keeps a door the party has not found as wall, even an open one', () => {
    // Purpose: a hidden door standing open must not show itself by the light that falls through it.
    expect(doorsNow(DOORS, new Set([0, 1]), new Set([0])).map((d) => d.closed)).toEqual([true, false]);
    expect(sees([0, 1], along(0), 9, [], [0])).toEqual([0]);
  });
});

describe('the doors in sight', () => {
  it('are those the light reaches, not past a shut door', () => {
    // Purpose: players are told of a door only where their group could see it.
    expect(sees([], along(0), 9)).toEqual([0]);
    expect(sees([0], along(0), 9)).toEqual([0, 1]);
    expect(sees([0], along(0), 4)).toEqual([0]);
    expect(sees([0], along(0), 1)).toEqual([]);
  });

  it("are, with no light, those beside the group's own squares", () => {
    // Purpose: a group in the dark still has the door it stands at, and those it passed on the way.
    expect(sees([], along(1), null)).toEqual([]);
    expect(sees([], along(2), null)).toEqual([0]);
    expect(sees([0], along(2, 3, 4, 5), null)).toEqual([0, 1]);
  });

  it('are every door of a room it enters', () => {
    // Purpose: a room is seen whole on entering, so its far door is too.
    expect(sees([0], along(2, 3), null)).toEqual([0]);
    expect(sees([0], along(2, 3), null, [room('2', [3, 6])])).toEqual([0, 1]);
  });
});

describe('the rooms entered', () => {
  const ROOMS = [room('2', [3, 6]), room('1', [1, 3]), room('', [6, 8]), room('3', [8, 9], [9, 10])];

  it('are each room on the path once, in the order entered, with the square under its number', () => {
    // Purpose: a room walked through counts (pts-26), the way back adds nothing, and a room with no number is left out.
    expect(roomsEntered(ROOMS, along(0, 1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2))).toEqual([
      { number: '1', at: [2, 0] },
      { number: '2', at: [4, 0] },
      { number: '3', at: [8, 0] },
    ]);
  });

  it('count a room by any of its parts', () => {
    // Purpose: a room of two rectangles is entered by its second one too, and its number stands in the first.
    expect(roomsEntered(ROOMS, along(9))).toEqual([{ number: '3', at: [8, 0] }]);
    expect(roomsEntered(ROOMS, along(0))).toEqual([]);
  });
});
