// The VTT reader (dungeon-maps DM1, dxa-1, P-10): a VTT file's text (.uvtt, .dd2vtt, .df2vtt, one JSON format) read into
// its picture, grid, walls, doors and lights in squares, or a plain-words error. Every map here is invented ("The Gull
// Tower"); the picture is a one-pixel stand-in.
import { describe, expect, it } from 'vitest';
import { readVtt, type VttRead } from './vttReader.ts';

/** A one-pixel PNG and a one-pixel JPEG's opening bytes, as base64: stand-ins for a map's picture. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

/** The invented ground floor of "The Gull Tower": 24 by 16 squares, its origin one square in, two walls, a closed
 *  door and an open one, a lantern. Coordinates are as a map tool writes them, from the file's own top-left. */
const gullGround = {
  format: 0.3,
  resolution: { map_origin: { x: 1, y: 2 }, map_size: { x: 24, y: 16 }, pixels_per_grid: 70 },
  line_of_sight: [
    [{ x: 1, y: 2 }, { x: 25, y: 2 }, { x: 25, y: 18 }],
    [{ x: 5.5, y: 4 }, { x: 5.5, y: 10 }],
  ],
  objects_line_of_sight: [],
  portals: [
    { position: { x: 5.5, y: 7 }, bounds: [{ x: 5.5, y: 6.5 }, { x: 5.5, y: 7.5 }], rotation: 1.5708, closed: true, freestanding: false },
    { position: { x: 9, y: 8.5 }, bounds: [{ x: 8.5, y: 8.5 }, { x: 9.5, y: 8.5 }], rotation: 0, closed: false, freestanding: false },
  ],
  environment: { baked_lighting: true, ambient_light: 'ffffffff' },
  lights: [{ position: { x: 3, y: 5 }, range: 4, intensity: 1, color: 'ffffaa77', shadows: true }],
  image: PNG,
};

const text = (file: unknown) => JSON.stringify(file);
const LIMIT = 1024 * 1024;
const read = (file: unknown, options: { squareFeet?: number; maxBytes?: number } = {}): VttRead =>
  readVtt(text(file), { maxBytes: LIMIT, ...options });

/** The read's map, or a failed test naming what came back instead. */
function map(result: VttRead) {
  if (result.kind !== 'map') throw new Error(`expected a map, got ${JSON.stringify(result)}`);
  return result;
}

describe('a VTT file with a grid', () => {
  // Purpose: the grid is read in squares (24 by 16), with the picture's pixels per square, and the picture keeps its type.
  it('reads the grid in squares and the picture with its type', () => {
    const m = map(read(gullGround));
    expect(m.grid).toEqual({ columns: 24, rows: 16, pixelsPerSquare: 70 });
    expect(m.picture).toEqual({ type: 'image/png', base64: PNG });
  });

  // Purpose: walls come back as straight pieces in squares from the grid's own top-left corner, a line of three points
  // giving two pieces.
  it('reads the walls as pieces in squares from the grid’s corner', () => {
    expect(map(read(gullGround)).walls).toEqual([
      { from: { x: 0, y: 0 }, to: { x: 24, y: 0 } },
      { from: { x: 24, y: 0 }, to: { x: 24, y: 16 } },
      { from: { x: 4.5, y: 2 }, to: { x: 4.5, y: 8 } },
    ]);
  });

  // Purpose: doors come back in squares with their ends and whether each is closed.
  it('reads the doors in squares, closed or open', () => {
    expect(map(read(gullGround)).doors).toEqual([
      { at: { x: 4.5, y: 5 }, from: { x: 4.5, y: 4.5 }, to: { x: 4.5, y: 5.5 }, closed: true },
      { at: { x: 8, y: 6.5 }, from: { x: 7.5, y: 6.5 }, to: { x: 8.5, y: 6.5 }, closed: false },
    ]);
  });

  // Purpose: a light comes back where it stands, in squares, with its reach in squares.
  it('reads the lights in squares', () => {
    expect(map(read(gullGround)).lights).toEqual([{ at: { x: 2, y: 3 }, reach: 4 }]);
  });

  // Purpose: things that block sight inside the map (a pillar, a statue) count as walls too.
  it('counts things that block sight as walls', () => {
    const withPillar = { ...gullGround, line_of_sight: [], objects_line_of_sight: [[{ x: 11, y: 12 }, { x: 12, y: 12 }]] };
    expect(map(read(withPillar)).walls).toEqual([{ from: { x: 10, y: 10 }, to: { x: 11, y: 10 } }]);
  });

  // Purpose: a file with no walls, doors or lights still reads, with each list empty.
  it('reads a grid with no walls, doors or lights', () => {
    const bare = { resolution: gullGround.resolution, image: PNG };
    const m = map(read(bare));
    expect([m.walls, m.doors, m.lights]).toEqual([[], [], []]);
  });

  // Purpose: a JPEG picture keeps its type, and a picture written as a data link is read as its plain base64.
  it('reads a JPEG, and a picture given as a data link', () => {
    expect(map(read({ ...gullGround, image: JPEG })).picture.type).toBe('image/jpeg');
    expect(map(read({ ...gullGround, image: `data:image/png;base64,${PNG}` })).picture).toEqual({ type: 'image/png', base64: PNG });
  });
});

describe('the size of a square', () => {
  // Purpose: the pack's square size wins, with no note.
  it('takes the pack’s feet per square', () => {
    const m = map(read(gullGround, { squareFeet: 10 }));
    expect(m.squareFeet).toBe(10);
    expect(m.squareFeetNote).toBeUndefined();
  });

  // Purpose: with no size from the pack a square counts as 5 ft, and a line says so.
  it('counts 5 ft a square when the pack gives none, and says so', () => {
    const m = map(read(gullGround));
    expect(m.squareFeet).toBe(5);
    expect(m.squareFeetNote).toBe('The pack gives no square size, so each square counts as 5 ft.');
  });
});

describe('a picture with no grid', () => {
  // Purpose: a file holding only a picture is read as a picture, to be used as today's map.
  it('reads a file with no grid as a picture only', () => {
    expect(read({ image: PNG })).toEqual({ kind: 'picture', picture: { type: 'image/png', base64: PNG } });
  });

  // Purpose: a grid with no squares (a map tool's picture export) is a picture only, not a grid of nothing.
  it('reads a grid of no squares as a picture only', () => {
    const flat = { resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: 0, y: 0 }, pixels_per_grid: 0 }, image: PNG };
    expect(read(flat).kind).toBe('picture');
  });
});

describe('a file that cannot be read', () => {
  const NOT_A_MAP = "That isn't a map file. Choose a .uvtt, .dd2vtt or .df2vtt file. Nothing was added.";

  // Purpose: text that isn't JSON, or JSON that isn't a map file, says so in plain words.
  it.each([
    ['text that is not JSON', 'Gull Tower, ground floor'],
    ['a list', '[1, 2, 3]'],
    ['a number', '42'],
    ['nothing at all', ''],
  ])('refuses %s', (_name, words) => {
    expect(readVtt(words, { maxBytes: LIMIT })).toEqual({ kind: 'error', words: NOT_A_MAP });
  });

  // Purpose: a map file with no picture says it holds none.
  it('refuses a file with no picture', () => {
    expect(read({ ...gullGround, image: undefined })).toEqual({ kind: 'error', words: 'That map file holds no picture. Nothing was added.' });
  });

  // Purpose: a picture of a kind the app can't show (or not a picture at all) says so.
  it('refuses a picture it cannot show', () => {
    expect(read({ ...gullGround, image: 'bm90IGEgcGljdHVyZQ==' })).toEqual({
      kind: 'error',
      words: "Couldn't read the picture in that map file. Nothing was added.",
    });
  });

  // Purpose: a grid, wall, door or light written wrongly is refused whole, naming the part, so nothing half-read is used.
  it.each([
    ['grid', { ...gullGround, resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: 24.5, y: 16 }, pixels_per_grid: 70 } }],
    ['grid', { ...gullGround, resolution: { map_size: { x: 24, y: 16 }, pixels_per_grid: -70 } }],
    ['walls', { ...gullGround, line_of_sight: [[{ x: 1, y: 'two' }, { x: 3, y: 4 }]] }],
    ['walls', { ...gullGround, line_of_sight: 'all of them' }],
    ['doors', { ...gullGround, portals: [{ position: { x: 1, y: 1 }, closed: true }] }],
    ['lights', { ...gullGround, lights: [{ position: { x: 1, y: 1 }, range: 'far' }] }],
  ])('refuses a file whose %s cannot be read', (part, file) => {
    expect(read(file)).toEqual({ kind: 'error', words: `The ${part} in that map file can't be read. Nothing was added.` });
  });
});

describe('the picture limit', () => {
  // Purpose: a file over the app's picture limit is refused before it is read, with the limit in words.
  it('refuses a file over the limit, naming the limit', () => {
    const big = { ...gullGround, image: 'iVBORw0KGgo' + 'A'.repeat(2 * 1024 * 1024) };
    expect(readVtt(text(big), { maxBytes: 25 * 1024 * 1024 }).kind).toBe('map');
    expect(readVtt(text(big), { maxBytes: 2 * 1024 * 1024 })).toEqual({
      kind: 'error',
      words: 'That map file is too large. Choose one under 2 MB. Nothing was added.',
    });
  });

  // Purpose: a file of exactly the limit is still read.
  it('reads a file of exactly the limit', () => {
    const words = text(gullGround);
    expect(readVtt(words, { maxBytes: words.length }).kind).toBe('map');
  });
});
