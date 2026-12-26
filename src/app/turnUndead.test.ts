// Turn the undead's words (turnWords.ts, drawn by turnUndead.tsx; loop 9a, RC-9 #987; 84-I1). Seam A, pure.
// Invented columns only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { TurnTarget } from '../modules/characters/turning.ts';
import { targetsWords } from './turnWords.ts';

const TARGETS: TurnTarget[] = [
  { column: '1 HD', auto: 'S' },
  { column: '2 HD', roll: 5 },
  { column: '3 HD', roll: 9 },
  { column: '4 HD', roll: 13 },
];

describe('Turn the undead, its words (seam A)', () => {
  // Purpose: the targets line lists each column's number to reach with "+", and an automatic result as the pack writes
  // it, joined by commas (never a middle dot: words rule 11).
  it('the targets line', () => {
    expect(targetsWords({ targets: TARGETS })).toBe('1 HD: S, 2 HD: 5+, 3 HD: 9+, 4 HD: 13+');
    expect(targetsWords({ targets: null })).toBe('');
  });
});
