// Turn the undead's words (turnWords.ts, drawn by turnUndead.tsx; loop 9a, RC-9 #987; 84-B1, 84-I1). Seam A, pure.
// Invented columns only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { TurnTarget } from '../modules/characters/turning.ts';
import { reachWords, targetsWords } from './turnWords.ts';

const TARGETS: TurnTarget[] = [
  { column: '1 HD', auto: 'S' },
  { column: '2 HD', roll: 5 },
  { column: '3 HD', roll: 9 },
  { column: '4 HD', roll: 13 },
];

describe('Turn the undead, its words (seam A)', () => {
  // Purpose: the tile's value names the Hit Dice reached as numbers ("1 to 4 Hit Dice by a roll"), one column alone
  // once, and a pack's columns in other words as written.
  it('the tile’s value: the Hit Dice reached by a roll', () => {
    expect(reachWords({ targets: TARGETS, reach: { from: '1 HD', to: '4 HD' } })).toBe('1 to 4 Hit Dice by a roll');
    expect(reachWords({ targets: [{ column: '2', roll: 5 }], reach: { from: '2', to: '2' } })).toBe('2 Hit Dice by a roll');
    expect(reachWords({ targets: [{ column: 'Shades', roll: 5 }, { column: 'Wights', roll: 9 }], reach: { from: 'Shades', to: 'Wights' } })).toBe('Shades to Wights by a roll');
  });

  // Purpose: with no matrix the tile says only "By a roll"; with a matrix but no target at the turner's level, "None at
  // your level".
  it('the tile’s value with no matrix, and with nothing at the level', () => {
    expect(reachWords({ targets: null, reach: null })).toBe('By a roll');
    expect(reachWords({ targets: [], reach: null })).toBe('None at your level');
  });

  // Purpose: the targets line lists each column's number to reach with "+", and an automatic result as the pack writes
  // it, joined by commas (never a middle dot: words rule 11).
  it('the targets line', () => {
    expect(targetsWords({ targets: TARGETS })).toBe('1 HD: S, 2 HD: 5+, 3 HD: 9+, 4 HD: 13+');
    expect(targetsWords({ targets: null })).toBe('');
  });
});
