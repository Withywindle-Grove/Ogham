// The picture of a level that the app draws (crosshatch-maps CM2, step 2; #1861; page 98), on the invented cellar of the
// gallery. In plain words: what players don't know changes nothing in their picture; a new room moves no patch of hatch;
// a small map has larger patches with fewer strokes. How it looks is checked by eye, on the layout suite's pictures.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CELLAR, CELLAR_ROOM_2, CELLAR_START, CELLAR_WHOLE, CELLAR_WITHOUT_5 } from '../gallery/crosshatchLevels.ts';
import { hatchGrain, hatchPaths, SMALL_SQUARE } from '../modules/expedition/crosshatchField.ts';
import { crosshatchShapes } from '../modules/expedition/crosshatchShapes.ts';
import { UNIT } from '../modules/expedition/crosshatchUnits.ts';
import type { LevelDrawing } from '../modules/expedition/levelDrawing.ts';
import { CrosshatchMap } from './CrosshatchMap.tsx';

const picture = (drawing: LevelDrawing, square = 30) =>
  renderToStaticMarkup(<CrosshatchMap drawing={drawing} viewer={{ kind: 'players' }} box={[-1, -1, 25, 17]} square={square} label="The Gull Tower, its cellar" />);

/** Each stroke of the hatch, by where it starts and ends, with its first point in squares. */
function strokes(drawing: LevelDrawing, square = 30) {
  const shapes = crosshatchShapes(drawing);
  const all = hatchPaths(shapes.floorSquares, shapes.plainSquares, shapes.ends, hatchGrain(square)).flatMap(({ d }) => d.split('M').slice(1));
  return new Map(all.map((d): [string, [number, number]] => [d, d.split('Q')[0]!.split(' ').map((n) => Number(n) / UNIT) as [number, number]]));
}
const near = ([x, y]: readonly [number, number], [x0, y0, x1, y1]: readonly number[], far: number) => Math.hypot(Math.max(x0! - x, 0, x - x1!), Math.max(y0! - y, 0, y - y1!)) <= far;

describe('the picture of a level the app draws', () => {
  // Purpose (hard rule 5): the players' whole picture, to the last mark, is that of the same cellar written with no
  // secret way and no room 5; at a tablet's size and a phone's.
  it.each([30, 13])('is that of a level without the secret room, at %i pixels a square', (square) => {
    expect(picture(CELLAR.players(CELLAR_WHOLE), square)).toBe(picture(CELLAR_WITHOUT_5.players(CELLAR_WHOLE), square));
  });

  // Purpose: walls of a map file that stand aslant keep their corners: two that meet are drawn as two lines, not as one
  // from the first's start to the second's end.
  it('keeps the corner where two slanted walls meet', () => {
    const { inner } = crosshatchShapes({ ...CELLAR.players([]), walls: [[1, 1, 2, 3], [2, 3, 5, 4]] });
    expect(inner).toBe(`M${UNIT} ${UNIT}L${2 * UNIT} ${3 * UNIT}M${2 * UNIT} ${3 * UNIT}L${5 * UNIT} ${4 * UNIT}`);
  });

  // Purpose (hard rule 5): the rock where the hidden room lies is bare for players as it is hatched for the GM, and the
  // wall over the secret door runs on.
  it('shows nothing of a secret way or the room behind it', () => {
    const [whole, gm] = [strokes(CELLAR.players(CELLAR_WHOLE)), strokes(CELLAR.gm())];
    // Room 5 is squares 1 to 5 by 3 to 6. Rock near room 1's wall is hatched there; further on it is bare, for players.
    const by = (all: typeof whole) => [...all.values()].filter((at) => near(at, [1, 3, 5, 6], 0) || near(at, [0, 2, 6, 5], 0)).length;
    expect(by(whole)).toBe(0);
    expect(by(gm)).toBeGreaterThan(20);
    // The wall over the secret door runs on: no gap, no dots.
    const shapes = crosshatchShapes(CELLAR.players(CELLAR_WHOLE));
    expect(shapes.ends).toEqual([]);
    expect(shapes.outer).toContain(`M${UNIT} ${8 * UNIT}L${6 * UNIT} ${8 * UNIT}`);
  });

  // Purpose: when a new room comes in, a stroke that goes lies under the new floor, and one that comes lies beside it or
  // where dots stood; every other stroke is where it was.
  it('moves no patch of hatch when a room is added', () => {
    const [before, after] = [strokes(CELLAR.players(CELLAR_START)), strokes(CELLAR.players(CELLAR_ROOM_2))];
    const added = [[11, 6, 12, 10], [9, 1, 15, 6]];
    const gone = [...before].filter(([stroke]) => !after.has(stroke)).map(([, at]) => at);
    const come = [...after].filter(([stroke]) => !before.has(stroke)).map(([, at]) => at);
    expect(gone.filter((at) => !added.some((room) => near(at, room, 1)))).toEqual([]);
    expect(come.filter((at) => !added.some((room) => near(at, room, 2.5)))).toEqual([]);
    expect(before.size - gone.length).toBeGreaterThan(200);
    expect(come.length).toBeGreaterThan(200);
  });

  // Purpose: the same drawing gives the same picture each time, on every device: nothing in it is left to chance.
  it('is the same each time', () => {
    expect(picture(CELLAR.players(CELLAR_START))).toBe(picture(CELLAR.players(CELLAR_START)));
  });

  // Purpose: under 22 pixels a square the hatch has fewer strokes, further apart, so that it doesn't turn grey on a phone.
  it('has larger patches on a small map', () => {
    const drawing = CELLAR.gm();
    expect(hatchGrain(SMALL_SQUARE - 1).strokes).toBe(3);
    // Just under it, no patch is smaller than on a large map, and the band about a square deep still.
    expect(hatchGrain(SMALL_SQUARE - 1).cell).toBeGreaterThanOrEqual(hatchGrain(SMALL_SQUARE).cell);
    expect(hatchGrain(SMALL_SQUARE - 1).reach).toBeGreaterThanOrEqual(1);
    expect(strokes(drawing, 13).size).toBeLessThan(strokes(drawing, SMALL_SQUARE).size / 2);
    expect(hatchGrain(60)).toEqual(hatchGrain(SMALL_SQUARE));
  });

  // Purpose: a party that knows nothing of the level yet gets bare ground, not an error.
  it('draws bare ground when nothing is known', () => {
    expect(strokes(CELLAR.players([])).size).toBe(0);
    expect(picture(CELLAR.players([]))).toContain('aria-label="The Gull Tower, its cellar"');
  });
});
