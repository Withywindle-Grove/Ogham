// The skyline of a town with no picture (town TWN6, #2253; M105 and M109). In plain words: a name and a size always give
// the same picture; another name gives another one; any name can be drawn; a pack's word for a size finds its step. How it
// looks is checked by eye, on the layout suite's pictures (tests/layout/skyline.spec.ts).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Skyline } from './Skyline.tsx';
import { skylineShapes, skylineSizeOf, type SkylineSize } from './skyline.ts';

const SIZES: (SkylineSize | null)[] = ['hamlet', 'village', 'town', 'city', null];
const markup = (name: string, size: SkylineSize | null) => renderToStaticMarkup(<Skyline name={name} size={size} />);

describe('the skyline of a town with no picture', () => {
  // Purpose: every device, on any day, draws the same picture of a town, so nothing needs to be stored.
  it.each(SIZES)('is the same each time for the same name and size (%s), whatever the day or the dice', (size) => {
    const first = markup('Mossford', size);
    vi.useFakeTimers({ now: new Date('2031-05-05') });
    const dice = vi.spyOn(Math, 'random');
    try {
      expect(markup('Mossford', size)).toBe(first);
      expect(dice).not.toHaveBeenCalled();
    } finally {
      dice.mockRestore();
      vi.useRealTimers();
    }
  });

  // Purpose: a later change of the code does not redraw a town that a group knows. The sun, the tower's tip and the count
  // of shapes are those of the approved drawing of this town (M105).
  it('keeps the approved picture of Mossford', () => {
    const shapes = skylineShapes('Mossford', 'town');
    expect({ count: shapes.length, sun: shapes[0]!.d, flag: shapes.find((s) => s.paint === 'flag')!.d, last: shapes.at(-1)!.d }).toEqual({
      count: 279,
      sun: 'M724.6 235a92 92 0 1 1 184 0a92 92 0 1 1 -184 0z',
      flag: 'M554.4 99l24 7l-24 7z',
      last: 'M1108.4 608.8a43 69.4 0 1 1 86 0a43 69.4 0 1 1 -86 0zM1149.4 643.5h4v41.6h-4z',
    });
  });

  // Purpose: two towns do not look the same, and neither does one town at two sizes; two signs outside the common
  // letters (each two units long in the code) count as two signs.
  it('is another picture for another name, and for another size', () => {
    const names = ['Mossford', 'Mossfort', 'mossford', 'Ø', 'Þ', '🜁', '🜂', ''];
    expect(new Set(names.map((name) => markup(name, 'town'))).size).toBe(names.length);
    const four = SIZES.filter((size) => size !== null);
    expect(new Set(four.map((size) => markup('Mossford', size))).size).toBe(four.length);
  });

  // Purpose: a name of any length and any letters gives a whole picture, with no broken number in it.
  it.each([['one letter', 'O'], ['40 letters', 'Upper Saltmarsh by the Old Heron Crossing'.slice(0, 40)], ['letters outside a to z', 'Þórsá-Łąka ’湖'], ['no name', '']])('draws a town with %s', (_, name) => {
    for (const size of SIZES) {
      const shapes = skylineShapes(name, size);
      expect(shapes.length).toBeGreaterThan(150);
      expect(shapes.filter(({ d }) => /NaN|undefined|Infinity|e[-+]/.test(d))).toEqual([]);
    }
  });

  // Purpose: a larger size has more houses; only the smallest has no tower; a town with no size is drawn as a village.
  it('grows with the size', () => {
    const walls = (size: SkylineSize | null) => skylineShapes('Eelstow', size).filter(({ paint }) => paint.startsWith('wall-')).length;
    const counts = (['hamlet', 'village', 'town', 'city'] as const).map(walls);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(new Set(counts).size).toBe(4);
    const tower = SIZES.map((size) => skylineShapes('Eelstow', size).some(({ paint }) => paint === 'flag'));
    expect(tower).toEqual([false, true, true, true, true]);
    expect(markup('Eelstow', null)).toBe(markup('Eelstow', 'village'));
  });

  // Purpose: it is decoration: a screen reader passes it by.
  it('is hidden from a screen reader', () => {
    expect(markup('Eelstow', 'city')).toMatch(/^<svg[^>]* aria-hidden="true"/);
  });

  // Purpose: a pack's word for a size finds its step by its last word, however it is written; a word that the app does not
  // know, or none, is no size.
  it.each([
    ['Hamlet', 'hamlet'],
    [' VILLAGE ', 'village'],
    ['Small town', 'town'],
    ['market  town', 'town'],
    ['City', 'city'],
    ['Town square', null],
    ['Harbour', null],
    ['constructor', null],
    ['', null],
    [null, null],
    [undefined, null],
  ])('reads the size %j as %j', (word, size) => {
    expect(skylineSizeOf(word)).toBe(size);
  });
});
