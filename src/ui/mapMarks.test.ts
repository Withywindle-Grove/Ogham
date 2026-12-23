// Where the marks on the GM's dungeon map stand (spec scene-build, SB20 "On a phone" and "On every device"; #1792), on
// invented rooms, in the frame's pixels. In plain words:
//   * words on the map are never under 14 px, however small the squares;
//   * a room's number stands in its middle; a mark there moves it beside, in the same room; with no clear spot it stands
//     where it is least covered, never away;
//   * two lines over the same squares stand apart, at corners too;
//   * the stair's group stands under the stair, above it where the zoom buttons or the frame leave no room, inside the
//     frame, and its arrow points at the stair.
import { describe, expect, it } from 'vitest';
import { beside, calloutSpot, discSize, numberSpot, wordSize, type Mark } from './mapMarks.ts';

/** Squares of 20 px. */
const screen = (p: { x: number; y: number }) => ({ x: p.x * 20, y: p.y * 20 });
const room = { squares: [{ x0: 0, y0: 0, x1: 6, y1: 6 }] };
const R = 13;
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the words on the map', () => {
  // Purpose: 14 px at least at any zoom, larger with the squares, and never a poster.
  it('are never under 14 px', () => {
    expect([2, 14, 30, 200].map(wordSize)).toEqual([14, 14, 18.6, 22]);
    expect(discSize(14)).toBeGreaterThan(7);
  });
});

describe("a room's number", () => {
  // Purpose: nothing in the way: the middle of the room's first part.
  it('stands in the middle', () => {
    expect(numberSpot(room, [], R, screen)).toEqual({ x: 60, y: 60 });
    expect(numberSpot({ squares: [] }, [], R, screen)).toBeNull();
  });

  // Purpose: a marker or a line over the middle moves it to a clear spot in the same room.
  it('stands beside a mark that would cover it, in the room', () => {
    const marks: Mark[] = [{ at: { x: 60, y: 60 }, r: 14 }, { from: { x: 0, y: 60 }, to: { x: 120, y: 60 }, r: 4 }];
    const spot = numberSpot(room, marks, R, screen)!;
    expect(far(spot, { x: 60, y: 60 })).toBeGreaterThanOrEqual(14 + R);
    expect(Math.abs(spot.y - 60)).toBeGreaterThanOrEqual(4 + R);
    for (const at of [spot.x, spot.y]) {
      expect(at).toBeGreaterThanOrEqual(R);
      expect(at).toBeLessThanOrEqual(120 - R);
    }
  });

  // Purpose: a room with no clear spot still shows its number, where the mark covers it least.
  it('stands where it is least covered when nothing is clear', () => {
    const tight = { squares: [{ x0: 0, y0: 0, x1: 2, y1: 4 }] };
    const spot = numberSpot(tight, [{ at: { x: 20, y: 30 }, r: 60 }], R, screen)!;
    expect(spot.y).toBeGreaterThan(40);
    expect(spot.y).toBeLessThanOrEqual(80 - R);
  });
});

describe('two lines over the same squares', () => {
  // Purpose: the line stands the given width to its side, along a stretch and at a corner.
  it('stand apart', () => {
    expect(beside([{ x: 0, y: 0 }, { x: 50, y: 0 }], 5)).toEqual([{ x: 0, y: 5 }, { x: 50, y: 5 }]);
    const [, corner] = beside([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }], 5);
    expect(corner!.x).toBeCloseTo(45);
    expect(corner!.y).toBeCloseTo(5);
    expect(beside([{ x: 3, y: 3 }], 5)).toEqual([{ x: 3, y: 3 }]);
  });
});

describe("the stair's group", () => {
  const base = { half: 10, size: { width: 200, height: 48 }, frame: { width: 400, height: 300 }, zoom: { width: 150, height: 48 } };

  // Purpose: under the stair where there is room, its arrow on the stair.
  it('stands under the stair', () => {
    expect(calloutSpot({ ...base, stair: { x: 150, y: 100 } })).toEqual({ x: 50, y: 118, side: 'under', arrow: 100 });
  });

  // Purpose (rules tried in order): under would cover the zoom buttons at the right, and not at the left of them.
  it('stands over the stair where under it are the zoom buttons', () => {
    expect(calloutSpot({ ...base, stair: { x: 330, y: 200 } })).toMatchObject({ side: 'over', y: 134 });
    expect(calloutSpot({ ...base, stair: { x: 100, y: 200 } })).toMatchObject({ side: 'under', y: 218 });
  });

  // Purpose: at the frame's edge it stays inside, and the arrow still points at the stair.
  it('stays inside the frame', () => {
    const spot = calloutSpot({ ...base, stair: { x: 385, y: 60 } });
    expect(spot.x + 200).toBeLessThanOrEqual(392);
    expect(spot.arrow).toBe(180);
    // No room under it or over it: inside all the same.
    const low = calloutSpot({ ...base, frame: { width: 400, height: 100 }, zoom: { width: 0, height: 0 }, stair: { x: 100, y: 45 } });
    expect(low.y).toBeGreaterThanOrEqual(8);
    expect(low.y + 48).toBeLessThanOrEqual(100);
  });
});
