// One case table for a burden level with no name of its own (the #764 review, V7; cs-36): the app's `isUnnamed`
// (src/modules/inventory/burdenWords.ts) and the pack checker's `unnamedLevel` (scripts/pack-burden-words.mjs) must agree on every case.
import { describe, expect, it } from 'vitest';
import { unnamedLevel } from './pack-burden-words.mjs';
import { isUnnamed } from '../src/modules/inventory/burdenWords.ts';

/** [label, limit, unnamed?]: invented labels. */
const CASES = [
  [undefined, 400, true],
  ['', 400, true],
  ['   ', 400, true],
  ['Up to 400 coins', 400, true],
  ['1,600 coins', 1600, true],
  ['1600', 1600, true],
  ['Laden', 400, false],
  ['Past 400', 800, false],
  ['4000 or so', 400, false],
  ['Fleet', 0, false],
];

describe('a burden level with no name: one case table for the app and the checker', () => {
  // Purpose: for every case, the app and the checker both say whether a level is unnamed, and say the same.
  it.each(CASES)('label %j with limit %i: unnamed is %s in both', (label, max, unnamed) => {
    expect(isUnnamed({ label: label, max })).toBe(unnamed);
    expect(unnamedLevel({ label, max }, 'max')).toBe(unnamed);
  });
});
