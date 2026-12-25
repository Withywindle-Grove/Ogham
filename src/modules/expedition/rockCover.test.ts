// The map's own rock copied over what "the whole level" leaves out (#1816; hard rule 5), on small invented pictures. In
// plain words:
//   * every square left out is covered, and the rock's squares beside it, and never a square of known floor;
//   * the rock comes only from open rock: not from a room, a door's square, a print in the rock, or beside what is hidden;
//   * a square beside a known room gets rock that has a room on the same side, so that room's wall stays whole;
//   * a map whose rock can't be told from the squares sent copies nothing (all of it stays dark);
//   * the same map gives the same cover, so nothing changes from one copy to the next.
// How it looks is checked in a real browser: tests/layout/playersCopyRock.spec.ts.
import { describe, expect, it } from 'vitest';
import type { Square } from './dungeonMaps.ts';
import { rockCover, type SmallPicture } from './rockCover.ts';

const EACH = 10;
const [W, H] = [20, 12];
type Box = readonly [number, number, number, number];
const HALL: Box = [2, 6, 7, 10];
const CLOSET: Box = [2, 3, 7, 6];
const STORE: Box = [12, 3, 17, 7];
const has = ([x0, y0, x1, y1]: Box, [x, y]: Square) => x >= x0 && x < x1 && y >= y0 && y < y1;
const ALL: Square[] = Array.from({ length: W * H }, (_, i) => [i % W, Math.floor(i / W)] as const);
const squares = (box: Box) => ALL.filter((s) => has(box, s));
const KNOWN = ALL.filter((s) => !has(CLOSET, s));

/** The four walls of a room. */
const walls = ([x0, y0, x1, y1]: Box) =>
  [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x0, y1], [x1, y1]], [[x0, y0], [x0, y1]]].map((line) => ({ line: line as [number, number][] }));
/** The store's door onto the rock. */
const DOOR = { line: [[14, 7], [15, 7]] as [number, number][], squares: [[14, 6], [14, 7]] as Square[] };
const GRID = { width: W, height: H, walls: [HALL, CLOSET, STORE].flatMap(walls), doors: [{ line: [[4, 6], [5, 6]] as [number, number][] }, DOOR] };

/** A picture: every square one light, as `light` gives it. */
function picture(light: (s: Square) => number): SmallPicture {
  const data = new Uint8ClampedArray(W * EACH * H * EACH * 4);
  for (let y = 0; y < H * EACH; y += 1) for (let x = 0; x < W * EACH; x += 1) data.fill(light([Math.floor(x / EACH), Math.floor(y / EACH)]), (y * W * EACH + x) * 4, (y * W * EACH + x) * 4 + 4);
  return { each: EACH, data };
}
/** White paper everywhere: only the walls tell floor from rock. */
const PAPER = picture(() => 250);
const cover = (small = PAPER, known = KNOWN, grid = GRID) => rockCover(grid, known, [HALL, CLOSET, STORE].flatMap(squares), small);
const key = (s: Square) => s.join();

describe('the rock copied over a hidden room', () => {
  it('covers every square left out and the rock beside it, and no square of a known room', () => {
    // Purpose: nothing of the closet is left, its outline and the hatching round it included, and the hall and the store
    // are not touched.
    const to = new Set(cover()!.map((p) => key(p.to)));
    const round: Box = [CLOSET[0] - 1, CLOSET[1] - 1, CLOSET[2] + 1, CLOSET[3] + 1];
    expect([...to].sort()).toEqual(squares(round).filter((s) => !has(HALL, s)).map(key).sort());
  });

  it('takes rock only: from no room, no door and nothing beside the hidden room', () => {
    // Purpose: a copied floor, door or piece of the closet's outline would be a mark of its own.
    for (const { from } of cover()!) {
      expect([HALL, CLOSET, STORE].some((room) => has(room, from))).toBe(false);
      expect(DOOR.squares.map(key)).not.toContain(key(from));
      expect(has([CLOSET[0] - 1, CLOSET[1] - 1, CLOSET[2] + 1, CLOSET[3] + 1], from)).toBe(false);
    }
  });

  it('gives a square beside a known room rock with a room on the same side', () => {
    // Purpose: above the hall's wall comes rock that lies above a room, so the outer half of the wall is still there.
    const above = cover()!.filter((p) => p.to[1] === 5 && p.to[0] > 2 && p.to[0] < 6);
    expect(above).toHaveLength(3);
    for (const { from, quarter } of above) {
      expect(quarter).toBeUndefined();
      expect([HALL, STORE].some((room) => has(room, [from[0], from[1] + 1]))).toBe(true);
    }
  });

  it('copies no print that stands alone in the rock', () => {
    // Purpose: a title or a scale printed in the rock would show a second time.
    const printed: Box = [9, 0, 12, 2];
    const pieces = cover(picture((s) => (has(printed, s) ? 90 : 250)))!;
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.some((p) => has(printed, p.from))).toBe(false);
  });

  it('does not take a corridor the file gives no wall for as rock, where the picture draws its edge', () => {
    // Purpose: the file's walls may have gaps; the line printed along the corridor's side still parts it from the rock.
    const corridor: Box = [8, 8, 18, 9];
    const small = picture(() => 250);
    for (const y of [8, 9]) for (let x = 8 * EACH; x < 18 * EACH; x += 1) for (const off of [-1, 0]) small.data.fill(0, ((y * EACH + off) * W * EACH + x) * 4, ((y * EACH + off) * W * EACH + x) * 4 + 3);
    for (const x of [8, 18]) for (let y = 8 * EACH; y < 9 * EACH; y += 1) for (const off of [-1, 0]) small.data.fill(0, (y * W * EACH + x * EACH + off) * 4, (y * W * EACH + x * EACH + off) * 4 + 3);
    const pieces = cover(small)!;
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.some((p) => has(corridor, p.from))).toBe(false);
  });

  it('covers in quarters, then short of the wall, where the map has no such rock', () => {
    // Purpose: with the store gone and the hall's other sides at the grid's edge, no rock lies above a room anywhere:
    // the cover still leaves no square out, and stops short of the hall's wall instead of painting over it.
    const known = ALL.filter((s) => !has(CLOSET, s) && !has(STORE, s));
    const pieces = rockCover({ ...GRID, walls: [HALL, CLOSET, STORE].flatMap(walls) }, known.filter((s) => s[1] < 10), [HALL, CLOSET, STORE].flatMap(squares), PAPER)!;
    const beside = pieces.filter((p) => p.quarter && p.to[1] === 5 && p.to[0] > 2 && p.to[0] < 6 && p.quarter.to[1] === 1);
    expect(beside).toHaveLength(3 * 2);
  });

  it('copies nothing where no open rock was sent, so all that is left out stays dark', () => {
    // Purpose: on a map whose walls close every room in, the rock is dark as well, and a hidden room looks like it.
    expect(cover(PAPER, squares(HALL))).toBeNull();
  });

  it('gives the same cover each time, and none when nothing is left out', () => {
    // Purpose: a copy made again is the same picture, so a change in it tells players nothing.
    expect(cover()).toEqual(cover());
    expect(cover(PAPER, ALL)).toEqual([]);
  });
});
