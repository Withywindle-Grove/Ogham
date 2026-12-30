// The line a finger draws from a marker on the dungeon map (spec scene-build, SB20; pts-11, pts-12; reading 4; #1792), on an
// invented level of 8 by 6 squares. In plain words:
//   * the line is the finger's own way, not the shortest one, and it has every square however fast the finger goes;
//   * it ends at the first wall, or the first door that is not open, and says which; the finger going on, or back, changes
//     nothing then;
//   * an open door lets it through, and a door the party has not found is wall;
//   * going back one square takes the last one off;
//   * a finger that rounds a wall's end draws round it; one that leaves the level draws nothing there;
//   * letting go takes the square under the finger.
import { describe, expect, it } from 'vitest';
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { levelNow, type DoorsKept } from './doorsStanding.ts';
import type { DoorState } from './dungeonTurn.ts';
import { PATH_MOST_SQUARES } from './gridPath.ts';
import { KEPT_SOURCES } from './levelPictures.ts';
import { drawOn, letGo, lineFrom, type DrawnLine } from './planLine.ts';

/** A wall down column line 4 from the top to row 3, its door in row 1; below row 4 the way is open. */
const wall = (y: number): GridWall => ({ line: [[4, y], [4, y + 1]], squares: [[3, y], [4, y]] });
const DOOR: GridDoor = { line: [[4, 1], [4, 2]], squares: [[3, 1], [4, 1]], closed: true, secret: false };

function level(state: DoorState = 'locked', { unfound = false, width = 8, height = 6 } = {}) {
  const kept: DoorsKept = { ways: new Map(), plain: new Map([['g:0', state]]), letThrough: new Set(), under: new Map() };
  const grid = { id: 'g', placeId: 'p', assetId: 'a', width, height, feet: 10, pixels: 50, walls: [wall(0), wall(2), wall(3)], doors: [DOOR], viewAssetId: null };
  return levelNow({ entryId: 'e', name: 'The crypt', placeId: null, grid, rooms: [], ties: [], unfound: new Set(unfound ? [0] : []), walled: new Set(unfound ? [0] : []), pictures: KEPT_SOURCES }, new Map(), kept)!;
}

/** A square's middle. */
const mid = ([x, y]: Square) => ({ x: x + 0.5, y: y + 0.5 });
/** The line of a finger that goes from the marker straight to each square's middle in turn. */
function drawn(on: ReturnType<typeof level>, marker: Square, ...through: Square[]): DrawnLine {
  let [line, from] = [lineFrom(marker), mid(marker)];
  for (const square of through) {
    line = drawOn(line, from, mid(square), on);
    from = mid(square);
  }
  return line;
}

describe("the finger's own line", () => {
  // Purpose: it goes the way the finger went, though a shorter one is open.
  it('follows the finger, not the shortest way', () => {
    expect(drawn(level(), [0, 4], [0, 5], [2, 5], [2, 4]).squares).toEqual([[0, 4], [0, 5], [1, 5], [2, 5], [2, 4]]);
  });

  // Purpose: a fast finger gives few points; the squares between them are in the line all the same.
  it('has every square of a fast finger', () => {
    const line = drawn(level(), [0, 5], [7, 5]);
    expect(line.squares.map(([x]) => x)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(line.ended).toBe(false);
  });

  // Purpose: the finger back on the square before takes the last one off, so a slip is mended without lifting it.
  it('takes the last square off when the finger goes back', () => {
    expect(drawn(level(), [0, 5], [2, 5], [1, 5]).squares).toEqual([[0, 5], [1, 5]]);
    expect(drawn(level(), [0, 5], [1, 5], [0, 5]).squares).toEqual([[0, 5]]);
  });

  // Purpose: the finger off the level draws nothing there, and the line goes on where it comes back.
  it('draws nothing off the level', () => {
    const off = drawOn(lineFrom([0, 5]), mid([0, 5]), { x: 0.5, y: 9 }, level());
    expect(off).toEqual(lineFrom([0, 5]));
  });

  // Purpose: a finger near a square's edge does not have the square yet; letting go there takes it.
  it('takes the square under the finger when it lets go', () => {
    const near = drawOn(lineFrom([0, 5]), mid([0, 5]), { x: 1.05, y: 5.5 }, level());
    expect(near.squares).toEqual([[0, 5]]);
    expect(letGo(near, { x: 1.05, y: 5.5 }, level()).squares).toEqual([[0, 5], [1, 5]]);
  });

  // Purpose: the database takes no plan past its most squares, so the line ends there.
  it('ends at the most squares a plan has', () => {
    const long = level('locked', { width: PATH_MOST_SQUARES + 20 });
    const line = drawn(long, [0, 5], [PATH_MOST_SQUARES + 10, 5]);
    expect(line.squares).toHaveLength(PATH_MOST_SQUARES + 1);
    expect([line.ended, line.stop]).toEqual([true, null]);
  });

  // Purpose (review of #1794): a step round a wall's end adds two squares at once; with room for one alone the line ends
  // before it, as the database refuses a path one square too long.
  it('ends before a step round a corner that is too long', () => {
    const before = (squares: number): DrawnLine => ({ squares: Array.from({ length: squares }, (): Square => [3, 3]), stop: null, ended: false });
    const round = (line: DrawnLine) => drawOn(line, mid([3, 3]), mid([4, 4]), level());
    expect(round(before(PATH_MOST_SQUARES - 1))).toMatchObject({ squares: { length: PATH_MOST_SQUARES + 1 }, stop: null, ended: true });
    expect(round(before(PATH_MOST_SQUARES))).toMatchObject({ squares: { length: PATH_MOST_SQUARES }, stop: null, ended: true });
  });
});

describe('what ends the line', () => {
  // Purpose: a wall ends it for good: neither the finger past the wall nor one that comes back changes it.
  it('ends at a wall, for good', () => {
    const line = drawn(level(), [1, 0], [6, 0]);
    expect(line).toEqual({ squares: [[1, 0], [2, 0], [3, 0]], stop: 'wall', ended: true });
    expect(drawOn(line, mid([6, 0]), mid([1, 0]), level())).toBe(line);
    expect(letGo(line, mid([6, 0]), level())).toBe(line);
  });

  // Purpose: only an open or a broken door lets it through; each other state ends it, and is told as a door.
  it('ends at a door that is not open or broken', () => {
    for (const state of ['locked', 'stuck', 'blocked'] as const) expect(drawn(level(state), [1, 1], [6, 1]), state).toEqual({ squares: [[1, 1], [2, 1], [3, 1]], stop: 'door', ended: true });
    for (const state of ['open', 'broken'] as const) expect(drawn(level(state), [1, 1], [6, 1]).squares, state).toHaveLength(6);
  });

  // Purpose: a door the party has not found is wall, whatever its state, and is told as one.
  it('takes a door not found for wall', () => {
    expect(drawn(level('open', { unfound: true }), [1, 1], [6, 1])).toMatchObject({ stop: 'wall', ended: true });
  });

  // Purpose: past a wall's end the grid shuts the slanted step; the finger went round, so the line does too.
  it("goes round a wall's end with the finger", () => {
    const line = drawOn(drawn(level(), [3, 3]), mid([3, 3]), mid([4, 4]), level());
    expect(line).toEqual({ squares: [[3, 3], [3, 4], [4, 4]], stop: null, ended: false });
  });
});
