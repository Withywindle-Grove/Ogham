// The lines of a town's key and the circles on its map (#2250). Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { CIRCLE_TAP, circleAt, circleSpots, linesFor, withFigures, type TownFigure } from './townMap.ts';
import type { TownName } from './townNames.ts';

const name = (key: string, mapNumber: string | null, more: Partial<TownName> = {}): TownName => ({ key: `place:${key}`, name: key, mapNumber, inKey: true, listed: true, shop: false, service: false, common: false, ...more });
const FRAME = { width: 600, height: 400 };
const WHOLE = { scale: 1, x: 0, y: 0 };
const at = (key: string, ...ids: string[]): TownFigure[] => ids.map((id) => ({ id, at: key }));
const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < CIRCLE_TAP && Math.abs(a.y - b.y) < CIRCLE_TAP;

describe('the lines a player reads', () => {
  // Purpose: the key holds the names of the key alone, Places every place, in the map's order; a common shop is no place.
  it('orders by number, then by name, and keeps the key apart from the places', () => {
    const lines = linesFor([name('ford', null, { inKey: false }), name('ten', '10'), name('two', '2', { inKey: false }), name('four-a', '4a'), name('eel-trader', null, { common: true })]);
    expect(lines.key.map((l) => l.name)).toEqual(['four-a', 'ten']);
    expect(lines.places.map((l) => l.name)).toEqual(['two', 'four-a', 'ten', 'ford']);
  });

  // Purpose: with the key's eye shut and nothing named there is no line at all.
  it('is empty where nothing is named', () => {
    expect(linesFor([])).toEqual({ key: [], places: [] });
  });
});

describe('the GM’s lines', () => {
  // Purpose: a character in a room that the key has not is still on it, once, in its place in the order.
  it('has one more line for a place where somebody stands and that has none', () => {
    const lines = [{ key: 'place:inn', number: '3', name: 'Inn' }, { key: 'place:mill', number: '9', name: 'Mill' }];
    const loft = { key: 'place:loft', number: '5', name: 'Loft' };
    expect(withFigures(lines, [loft, null, loft, lines[0]!]).map((l) => l.name)).toEqual(['Inn', 'Loft', 'Mill']);
    expect(withFigures(lines, [null])).toEqual(lines);
  });
});

describe('the circles on the map', () => {
  // Purpose: they stand at the right of the number, in rows of four, and no two overlap.
  it('puts eight at one place in two rows of four', () => {
    const spots = circleSpots(at('inn', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'), [{ key: 'inn', x: 40, y: 50 }], WHOLE, FRAME, FRAME);
    const points = [...spots.values()];
    expect(points).toHaveLength(8);
    expect(new Set(points.map((p) => p.y)).size).toBe(2);
    expect(Math.min(...points.map((p) => p.x))).toBeGreaterThan(240);
    points.forEach((p, i) => points.slice(i + 1).forEach((q) => expect(overlaps(p, q)).toBe(false)));
  });

  // Purpose: a number at any corner keeps its circles whole inside the frame.
  it('stays inside the frame at each corner', () => {
    for (const [x, y] of [[0, 0], [100, 0], [0, 100], [100, 100]] as const) {
      const spots = circleSpots(at('inn', 'a', 'b', 'c'), [{ key: 'inn', x, y }], WHOLE, FRAME, FRAME);
      expect(spots.size).toBe(3);
      for (const p of spots.values()) {
        expect(p.x).toBeGreaterThanOrEqual(CIRCLE_TAP / 2);
        expect(p.x).toBeLessThanOrEqual(FRAME.width - CIRCLE_TAP / 2);
        expect(p.y).toBeGreaterThanOrEqual(CIRCLE_TAP / 2);
        expect(p.y).toBeLessThanOrEqual(FRAME.height - CIRCLE_TAP / 2);
      }
    }
  });

  // Purpose: the circles of two near places take different sides, and a number at the right sends its neighbour's circle under.
  it('keeps clear of other circles, and of other numbers', () => {
    const near = [{ key: 'inn', x: 50, y: 50 }, { key: 'mill', x: 50, y: 60 }];
    const spots = circleSpots([...at('inn', 'a'), ...at('mill', 'b')], near, WHOLE, FRAME, FRAME);
    expect(overlaps(spots.get('a')!, spots.get('b')!)).toBe(false);
    const beside = circleSpots(at('inn', 'a'), [{ key: 'inn', x: 50, y: 50 }, { key: 'mill', x: 58, y: 50 }], WHOLE, FRAME, FRAME);
    expect(beside.get('a')).toMatchObject({ x: 300 });
    expect(beside.get('a')!.y).toBeGreaterThan(200 + CIRCLE_TAP / 2);
  });

  // Purpose: nobody is drawn for a place with no pin, for the town's own page, for a number out of the frame, or with no picture yet.
  it('draws no circle where there is no number to stand at', () => {
    const pins = [{ key: 'inn', x: 40, y: 50 }];
    expect(circleSpots([{ id: 'a', at: null }, { id: 'b', at: 'mill' }], pins, WHOLE, FRAME, FRAME).size).toBe(0);
    expect(circleSpots(at('inn', 'a'), pins, { scale: 3, x: -1100, y: 0 }, FRAME, FRAME).size).toBe(0);
    expect(circleSpots(at('inn', 'a'), pins, WHOLE, { width: 0, height: 0 }, FRAME).size).toBe(0);
  });

  // Purpose: a tap means the nearest circle whose 44 px hold it, and none a pixel outside.
  it('reads a tap', () => {
    const spots = new Map([['a', { x: 100, y: 100 }], ['b', { x: 130, y: 100 }]]);
    expect(circleAt(spots, { x: 112, y: 100 })).toBe('a');
    expect(circleAt(spots, { x: 118, y: 100 })).toBe('b');
    expect(circleAt(spots, { x: 77, y: 100 })).toBeNull();
    expect(circleAt(new Map(), { x: 1, y: 1 })).toBeNull();
  });
});
