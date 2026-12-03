// A figure that depends on the situation (spec setting-format, A-D6; ⚑ A-5 ruled 2026-12-01). Pursuit in parts is kept
// as written (situationalShown.test.tsx); its reader comes with its screen (⚑ A-2, ruled A).
// Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { firstFigure, isSituational, situationalWords } from './situational.ts';

/** A Bog lurker's morale: 7, 10 in its lair and 12 at night (A-5's shape). */
const MORALE = { value: 7, when: [{ value: 10, when: 'in its lair' }, { value: 12, when: 'at night' }] };

describe('a stat block figure that depends on the situation', () => {
  // Purpose: a reader that wants a number gets the everyday value, the first one the pack wrote.
  it('firstFigure gives the first value', () => {
    expect(firstFigure(MORALE)).toBe(7);
  });

  // Purpose: every place that shows the field gets the values and conditions in the pack's order, as written.
  it('situationalWords gives the values and conditions in order', () => {
    expect(situationalWords(MORALE)).toBe('7, 10 in its lair, 12 at night');
  });

  // Purpose: a plain number gives itself in both, so a field written as today reads as today.
  it('a plain number gives itself in both', () => {
    expect(firstFigure(8)).toBe(8);
    expect(situationalWords(8)).toBe('8');
    expect(firstFigure(0)).toBe(0);
    expect(situationalWords(0)).toBe('0');
  });

  // Purpose: words give themselves as words, and the whole number they start with to a reader that wants one (packs
  // write most figures as words today: "8", "60 ft"); a die's count is never taken for a figure.
  it('words give themselves, and the number they start with', () => {
    expect(situationalWords('60 ft')).toBe('60 ft');
    expect(firstFigure('8')).toBe(8);
    expect(firstFigure('60 ft')).toBe(60);
    expect(firstFigure('999')).toBe(999);
    expect(firstFigure('-1')).toBe(-1);
    expect(firstFigure('2d8')).toBeNull();
    expect(firstFigure('1/2')).toBeNull();
    expect(firstFigure('none')).toBeNull();
    expect(firstFigure('')).toBeNull();
  });

  // Purpose: a die written in capitals ("2D8") is a die as "2d8" is, so its count is never taken for a figure (review of
  // spec setting-format, finding 2).
  it('a die in capitals is never a figure', () => {
    expect(firstFigure('2D8')).toBeNull();
    expect(firstFigure('3D6 ft')).toBeNull();
  });

  // Purpose: a first value written as words is read the same way ("60 ft, 120 ft flying").
  it('a situational field whose values are words', () => {
    const speed = { value: '60 ft', when: [{ value: '120 ft', when: 'flying' }] };
    expect(firstFigure(speed)).toBe(60);
    expect(situationalWords(speed)).toBe('60 ft, 120 ft flying');
  });

  // Purpose: a field whose first value holds no number gives no number (the checker names it), and its words still show.
  it('no number in the first value gives null, and the words still show', () => {
    const odd = { value: 'varies', when: [{ value: 10, when: 'in its lair' }] };
    expect(firstFigure(odd)).toBeNull();
    expect(situationalWords(odd)).toBe('varies, 10 in its lair');
  });

  // Purpose: a situation written oddly (no condition, not an object, an object inside) never shows as an object.
  it('odd situations never give an object', () => {
    const odd = { value: 7, when: [{ value: 9 }, 'at dusk', { when: 'asleep' }, { value: { x: 1 }, when: 'cornered' }, {}] };
    const words = situationalWords(odd);
    expect(words).toBe('7, 9, asleep, cornered');
    expect(words).not.toContain('[object Object]');
  });

  // Purpose: anything that is not a number, words or the situational shape gives null words, so the place keeps its own way.
  it('other shapes give null', () => {
    expect(situationalWords(['a', 'b'])).toBeNull();
    expect(situationalWords({ D: 10 })).toBeNull();
    expect(situationalWords(undefined)).toBeNull();
    expect(firstFigure({ D: 10 })).toBeNull();
    expect(isSituational({ value: 7 })).toBe(false);
    expect(isSituational(MORALE)).toBe(true);
  });
});
