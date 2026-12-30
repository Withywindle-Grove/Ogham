// The size a pack's picture of a level is cut to (#2044; cutPicture.ts). The cut itself needs a real canvas:
// tests/layout/labelledMap.spec.ts.
import { describe, expect, it } from 'vitest';
import { cutSize } from './cutPicture.ts';
import { MAP_SIZE } from './image.ts';

const WHOLE = { left: 0, top: 0, right: 100, bottom: 100 };
const PART = { left: 5, top: 10, right: 95, bottom: 85 };

describe('the size of a cut', () => {
  // Purpose: the cut has whole pixels a square, so that the squares, the marker and the doors lie on the picture.
  it.each([
    ['the part’s own pixels', { width: 2667, height: 2133 }, PART, { width: 24, height: 16 }, { width: 2400, height: 1600, pixels: 100 }],
    ['the pixels asked for', { width: 1500, height: 800 }, { ...WHOLE, right: 80 }, { width: 24, height: 16, pixels: 70 }, { width: 1680, height: 1120, pixels: 70 }],
    ['the part alone, with no squares', { width: 1000, height: 600 }, PART, null, { width: 900, height: 450, pixels: 1 }],
    ['a tiny picture', { width: 5, height: 5 }, WHOLE, { width: 24, height: 16 }, { width: 24, height: 16, pixels: 1 }],
  ])('%s', (_, image, part, to, wanted) => {
    expect(cutSize(image, part, to)).toEqual(wanted);
  });

  // Purpose: a very large scan stays within the app's largest map.
  it('stays within the largest map', () => {
    const { width, height, pixels } = cutSize({ width: 12000, height: 9000 }, WHOLE, { width: 40, height: 30 });
    expect(Math.max(width, height)).toBeLessThanOrEqual(MAP_SIZE);
    expect([width / pixels, height / pixels]).toEqual([40, 30]);
  });
});
