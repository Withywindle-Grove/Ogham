// The one writer of a percentage (sitting C of the player feedback, C1, 2026-11-29). Purposes, each a plain sentence:
//   P1. A percentage is the number and the sign with no space between: "35%", "+10%", "−20%", "0%".
//   P2. No words in the app's code write a number, a space, then the percent sign ("+10 %"); a style's width is not
//       words and is left alone.
import { describe, expect, it } from 'vitest';
import { percent } from './percent.ts';

// The app's code read from disk, as squareChits.test.ts reads the stylesheets: every .ts and .tsx file, tests left out.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const sources = Object.keys(import.meta.glob('/src/**/*.{ts,tsx}'))
  .filter((p) => !/\.test\.tsx?$/.test(p))
  .map((p) => [p, fs.readFileSync(`.${p}`, 'utf8')] as const);

describe('percent (C1)', () => {
  // Purpose P1.
  it('writes the number and the sign with no space between', () => {
    expect(percent(35)).toBe('35%');
    expect(percent('+10')).toBe('+10%');
    expect(percent('−20')).toBe('−20%');
    expect(percent(0)).toBe('0%');
    expect(percent(' 87 ')).toBe('87%');
  });
});

describe('no percentage written with a space (C1)', () => {
  // Purpose P2: a figure (a digit, an interpolation's closing brace, or a string's quote) then a space then "%", outside a
  // comment line.
  it('finds none in the app’s code or the gallery', () => {
    const spaced = /(\d|\}|['"`]) %(?=['"`\s,.)]|$)/;
    expect(sources.length).toBeGreaterThan(100);
    const found = sources.flatMap(([file, text]) =>
      text
        .split('\n')
        .map((line, n) => ({ line, n }))
        .filter(({ line }) => !/^\s*(\/\/|\*|\/\*)/.test(line) && spaced.test(line))
        .map(({ line, n }) => `${file}:${n + 1}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });
});
