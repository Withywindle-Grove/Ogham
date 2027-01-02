// Adding a level's map file (dungeon-maps DM1, DM3; frame 82-7; DM-D #956): what the app says it read, and what
// place.addGrid keeps. Every map here is invented ("The Gull Tower", gull-ground.uvtt).
import { describe, expect, it } from 'vitest';
import { BLURRY_UNDER, FILE_BLURRY, FILE_NO_FIT, fileLeftOut, levelFileGrid, levelFileLines, pictureSize, secretDoorsOn, wallPieces } from './levelFile.ts';
import type { VttRead } from './vttReader.ts';

const base64Of = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le16 = (n: number) => [n & 255, (n >>> 8) & 255];

/** The opening bytes of a PNG of a given size (its signature and IHDR): enough for the size. */
const pngOf = (width: number, height: number) => base64Of([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be32(width), ...be32(height), 8, 6, 0, 0, 0]);
/** A JPEG's opening: SOI, an APP0 of 16 bytes, then SOF0 with the size. */
const jpegOf = (width: number, height: number) =>
  base64Of([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Array(14).fill(0), 0xff, 0xc0, 0, 17, 8, (height >> 8) & 255, height & 255, (width >> 8) & 255, width & 255, 3, 0, 0, 0]);
const gifOf = (width: number, height: number) => base64Of([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...le16(width), ...le16(height), 0, 0, 0]);
/** A WebP with a VP8X head: its canvas size less one, in three bytes each. */
const webpOf = (width: number, height: number) => {
  const w = width - 1;
  const h = height - 1;
  return base64Of([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0, 0, 0, 0, w & 255, (w >> 8) & 255, (w >> 16) & 255, h & 255, (h >> 8) & 255, (h >> 16) & 255]);
};

describe("a map file's picture size", () => {
  // Purpose: the summary's "A picture, 2400 by 1600" and the grid's scale come from the picture's own size, read from
  // its first bytes, for each of the four kinds a browser shows; anything else reads as unknown.
  it('reads a PNG, a JPEG, a GIF and a WebP; unknown bytes give none', () => {
    expect(pictureSize({ type: 'image/png', base64: pngOf(2400, 1600) })).toEqual({ width: 2400, height: 1600 });
    expect(pictureSize({ type: 'image/jpeg', base64: jpegOf(1680, 1120) })).toEqual({ width: 1680, height: 1120 });
    expect(pictureSize({ type: 'image/gif', base64: gifOf(300, 200) })).toEqual({ width: 300, height: 200 });
    expect(pictureSize({ type: 'image/webp', base64: webpOf(5000, 3000) })).toEqual({ width: 5000, height: 3000 });
    // A lossless WebP: 300 by 200, its sizes less one packed in 14 bits each after the signature byte.
    const lossless = base64Of([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 0, 0, 0, 0, 0x2f, 0x2b, 0xc1, 49, 0, 0, 0, 0]);
    expect(pictureSize({ type: 'image/webp', base64: lossless })).toEqual({ width: 300, height: 200 });
    expect(pictureSize({ type: 'image/png', base64: base64Of([1, 2, 3]) })).toBeNull();
  });
});

describe("a map file's walls, in pieces of one square (DM-C's note: a long wall never shows past what is explored)", () => {
  // Purpose: a wall along a grid line is cut where it crosses each grid line, and each piece names the squares on both
  // sides of it, so the players' read sends only the pieces beside what they have explored.
  it('cuts a wall along a grid line into one-square pieces, each with the squares on both sides', () => {
    const pieces = wallPieces([{ from: { x: 1, y: 2 }, to: { x: 4, y: 2 } }], 10, 10);
    expect(pieces).toEqual([
      { line: [[1, 2], [2, 2]], squares: [[1, 1], [1, 2]] },
      { line: [[2, 2], [3, 2]], squares: [[2, 1], [2, 2]] },
      { line: [[3, 2], [4, 2]], squares: [[3, 1], [3, 2]] },
    ]);
  });

  // Purpose: a slanted wall is cut at every grid line it crosses, each piece inside one square.
  it('cuts a slanted wall at the grid lines it crosses', () => {
    const pieces = wallPieces([{ from: { x: 0.5, y: 0.5 }, to: { x: 2.5, y: 1.5 } }], 10, 10);
    expect(pieces.map((p) => p.squares)).toEqual([[[0, 0]], [[1, 0]], [[1, 1]], [[2, 1]]]);
    expect(pieces[0]!.line).toEqual([[0.5, 0.5], [1, 0.75]]);
  });

  // Purpose: the grid's edge keeps only the squares inside it; a piece wholly outside the grid is left out.
  it('keeps the squares inside the grid and drops a piece outside it', () => {
    expect(wallPieces([{ from: { x: 0, y: 0 }, to: { x: 1, y: 0 } }], 4, 4)).toEqual([{ line: [[0, 0], [1, 0]], squares: [[0, 0]] }]);
    expect(wallPieces([{ from: { x: 6, y: 6 }, to: { x: 7, y: 6 } }], 4, 4)).toEqual([]);
  });

  // Purpose: a wall of no length gives no piece.
  it('drops a wall of no length', () => {
    expect(wallPieces([{ from: { x: 2, y: 2 }, to: { x: 2, y: 2 } }], 4, 4)).toEqual([]);
  });
});

/** The invented Gull Tower ground floor as the reader gives it. */
const gullGround = (over: Partial<Extract<VttRead, { kind: 'map' }>> = {}): Extract<VttRead, { kind: 'map' }> => ({
  kind: 'map',
  picture: { type: 'image/png', base64: pngOf(2400, 1600) },
  grid: { columns: 24, rows: 16, pixelsPerSquare: 100 },
  walls: [
    { from: { x: 0, y: 0 }, to: { x: 24, y: 0 } },
    { from: { x: 4, y: 2 }, to: { x: 4, y: 8 } },
  ],
  doors: [
    { at: { x: 4, y: 5.5 }, from: { x: 4, y: 5 }, to: { x: 4, y: 6 }, closed: true },
    { at: { x: 9.5, y: 8 }, from: { x: 9, y: 8 }, to: { x: 10, y: 8 }, closed: false },
  ],
  lights: [],
  squareFeet: 5,
  ...over,
});

describe('what the file holds (frame 82-7)', () => {
  // Purpose: the pop-up says what the app read in 82-7's words: the grid with its feet, the walls, the doors with the
  // pack's secret ones, the picture's size.
  it('says the grid, the walls, the doors and the secret ones, and the picture', () => {
    expect(levelFileLines(gullGround(), [{ x: 4, y: 5.5 }])).toEqual([
      'A grid of 24 by 16 squares, 5 ft each',
      'Walls that block sight: 2',
      'Doors: 2, of them 1 secret (the pack’s list)',
      'A picture, 2400 by 1600',
    ]);
  });

  // Purpose: with no square size from the pack the grid's line says none (tsr-34, #2429); no doors and no walls read as
  // "none"; no secret door leaves out "of them"; a picture whose size can't be read is sized by its grid.
  it('says no feet when the pack gives none, and reads empty lists as none', () => {
    const read = gullGround({ walls: [], doors: [], squareFeet: null, picture: { type: 'image/png', base64: 'AAAA' } });
    expect(levelFileLines(read, [])).toEqual([
      'A grid of 24 by 16 squares',
      'Walls that block sight: none',
      'Doors: none',
      'A picture, 2400 by 1600',
    ]);
    expect(levelFileLines(gullGround(), [])[2]).toBe('Doors: 2');
  });
});

describe('a file that is left out, because the app draws the level better (CM6, #1866)', () => {
  const PACK = { columns: 24, rows: 16 };
  const of = (columns: number, rows: number, pixelsPerSquare: number, origin = { x: 0, y: 0 }) => gullGround({ grid: { columns, rows, pixelsPerSquare }, origin } as Partial<Extract<VttRead, { kind: 'map' }>>);

  // Purpose: the limit is 30 points a square (Francis, 2 Jan 2027): 30 is sharp, a little less is blurry.
  it('calls a picture blurry under 30 points a square', () => {
    expect(fileLeftOut(of(24, 16, 30), PACK)).toBeNull();
    expect(fileLeftOut(of(24, 16, 33.4), PACK)).toBeNull();
    expect(fileLeftOut(of(24, 16, 29.9), PACK)).toBe(FILE_BLURRY);
  });

  // Purpose: the points of the file itself count, not those of the smaller copy that the app keeps: a large, sharp map of
  // many squares is never called blurry.
  it('doesn’t call a large map blurry because its kept copy is smaller', () => {
    const large = { ...of(120, 80, 70), picture: { type: 'image/png', base64: pngOf(8400, 5600) } };
    const kept = levelFileGrid(large, [], 2400);
    expect('pixels' in kept && kept.pixels).toBeLessThan(BLURRY_UNDER);
    expect(fileLeftOut(large, { columns: 120, rows: 80 })).toBeNull();
  });

  // Purpose: the pack's squares must sit on the file's: another size, or a grid away from the picture's corner, doesn't fit;
  // and that is said first, because a sharper picture of the same map would not help.
  it('says that the grid doesn’t fit, before blurry', () => {
    for (const read of [of(23, 16, 100), of(24, 17, 100), of(16, 24, 100), of(24, 16, 100, { x: 1, y: 0 }), of(24, 16, 100, { x: 0, y: 0.5 }), of(20, 16, 12)]) expect(fileLeftOut(read, PACK)).toBe(FILE_NO_FIT);
  });

  // Purpose: where the app doesn't draw the level, no file is left out.
  it('leaves nothing out on a level that the app doesn’t draw', () => {
    expect(fileLeftOut(of(20, 16, 12), null)).toBeNull();
  });
});

describe('what place.addGrid keeps (DM3)', () => {
  // Purpose: the grid keeps the file's size and feet, the walls in pieces, the doors with their squares, closed or
  // not, and the pack's secret one marked.
  it('keeps the grid, the wall pieces and the doors, the secret one marked', () => {
    const grid = levelFileGrid(gullGround(), [{ x: 4, y: 5.5 }], 2400);
    if (!('width' in grid)) throw new Error(grid.words);
    expect(grid).toMatchObject({ width: 24, height: 16, feet: 5, pixels: 100 });
    expect(grid.walls).toHaveLength(24 + 6);
    expect(grid.doors).toEqual([
      { line: [[4, 5], [4, 6]], squares: [[3, 5], [4, 5]], closed: true, secret: true },
      { line: [[9, 8], [10, 8]], squares: [[9, 7], [9, 8]], closed: false },
    ]);
  });

  // Purpose: a picture larger than the map limit is made smaller as a pack's picture is, and the grid's pixels a
  // square are scaled with it (a whole number, rule 8).
  it('scales the pixels a square with the smaller picture', () => {
    const big = gullGround({ picture: { type: 'image/png', base64: pngOf(4800, 3200) }, grid: { columns: 24, rows: 16, pixelsPerSquare: 200 } });
    const grid = levelFileGrid(big, [], 2400);
    expect('pixels' in grid && grid.pixels).toBe(100);
    const odd = gullGround({ picture: { type: 'image/png', base64: pngOf(3500, 2000) }, grid: { columns: 25, rows: 14, pixelsPerSquare: 140 } });
    const scaled = levelFileGrid(odd, [], 2400);
    expect('pixels' in scaled && scaled.pixels).toBe(96);
  });

  // Purpose: a grid the campaign can't keep (over 500 squares a side, or too many walls) is refused in plain words,
  // nothing saved.
  it('refuses a grid too large in plain words', () => {
    const wide = levelFileGrid(gullGround({ grid: { columns: 600, rows: 16, pixelsPerSquare: 4 } }), [], 2400);
    expect(wide).toEqual({ words: 'That map file’s grid is larger than 500 squares each way. Nothing was added.' });
  });

  // Purpose (review of PR 972, finding 4b; hard rule 5): a file whose grid does not start at the picture's corner is
  // refused in plain words, as the players' copy is masked from the corner; a grid at the corner is kept.
  it('refuses a grid that does not start at the picture’s corner', () => {
    const at = (x: number, y: number) => gullGround({ origin: { x, y } } as Partial<Extract<VttRead, { kind: 'map' }>>);
    expect(levelFileGrid(at(1, 0), [], 2400)).toEqual({ words: 'That map file’s grid doesn’t start at the picture’s corner, so the players’ copy can’t follow it. Nothing was added.' });
    expect('pixels' in levelFileGrid(at(0, 0), [], 2400)).toBe(true);
  });
});

describe("the pack's secret doors on a level (DM2)", () => {
  // Purpose (hard rule 5; #1961, A2): a secret way in from outside has its door on the level it ends on. One from another
  // level writes its point on that level's squares, so the point says nothing here.
  it('finds a secret way that only ends on this level when it starts on none, not one from another level', () => {
    const locations = [
      { id: 'moor', parentId: null, vtt: false },
      { id: 'gt-ground', parentId: 'gt', vtt: true },
      { id: 'gt-2', parentId: 'gt-ground', vtt: false },
      { id: 'gt-cellar', parentId: 'gt', vtt: true },
    ];
    const routes = [
      { id: 'a', data: { from: 'moor', to: 'gt-2', type: 'secret', door: { x: 12, y: 5.5 } } },
      { id: 'b', data: { from: 'gt-cellar', to: 'gt-2', type: 'secret', door: { x: 3, y: 4 } } },
    ];
    expect(secretDoorsOn('gt-ground', locations, routes)).toEqual([{ x: 12, y: 5.5 }]);
    expect(secretDoorsOn('gt-cellar', locations, routes)).toEqual([{ x: 3, y: 4 }]);
  });

  // Purpose: the secret ways whose `from` is on this level (itself, or a place inside it) give their door's place; a
  // way that is not secret, or on another level, or with no door, gives none.
  it('finds the secret ways on this level by their from', () => {
    const locations = [
      { id: 'gt-ground', parentId: 'gt', vtt: true },
      { id: 'gt-2', parentId: 'gt-ground', vtt: false },
      { id: 'gt-closet', parentId: 'gt-ground', vtt: false },
      { id: 'gt-cellar', parentId: 'gt', vtt: true },
      { id: 'gt-c1', parentId: 'gt-cellar', vtt: false },
    ];
    const routes = [
      { id: 'a', data: { from: 'gt-2', to: 'gt-closet', type: 'secret', door: { x: 12, y: 5.5 } } },
      { id: 'b', data: { from: 'gt-2', to: 'gt-closet', hidden: true, door: { x: 3, y: 4 } } },
      { id: 'c', data: { from: 'gt-2', to: 'gt-closet', door: { x: 7, y: 7 } } },
      { id: 'd', data: { from: 'gt-c1', to: 'gt-c1', type: 'secret', door: { x: 1, y: 1 } } },
      { id: 'e', data: { from: 'gt-2', to: 'gt-closet', type: 'secret' } },
    ];
    expect(secretDoorsOn('gt-ground', locations, routes)).toEqual([{ x: 12, y: 5.5 }, { x: 3, y: 4 }]);
  });
});
