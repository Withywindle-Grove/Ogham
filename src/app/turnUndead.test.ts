// Turn the undead's words and roll (turnWords.ts, drawn by turnUndead.tsx; loop 9a, RC-9 #987; spec magic-tab-read-and-cast, The bento's
// Turn the undead tile and The screens' Turn; 84-B1, 84-I1). Seam A, pure. Invented columns only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { TurnTarget } from '../modules/characters/turning.ts';
import { metBy, reachWords, rollOn, targetsWords, turnToastText } from './turnWords.ts';

const TARGETS: TurnTarget[] = [
  { column: '1 HD', auto: 'S' },
  { column: '2 HD', roll: 5 },
  { column: '3 HD', roll: 9 },
  { column: '4 HD', roll: 13 },
];

describe('Turn the undead, its words and its roll (seam A)', () => {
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

  // Purpose: the toast names the roll and every target it meets, an automatic one with the pack's word, joined with
  // "and"; at exactly the number it meets it; a roll under every number still turns the automatic ones.
  it('the toast: the roll and the targets it meets', () => {
    expect(turnToastText(11, { targets: TARGETS })).toBe('Rolled 11: turns 1 HD (S), 2 HD and 3 HD');
    expect(turnToastText(13, { targets: TARGETS })).toBe('Rolled 13: turns 1 HD (S), 2 HD, 3 HD and 4 HD');
    expect(turnToastText(2, { targets: TARGETS })).toBe('Rolled 2: turns 1 HD (S)');
    expect(metBy(9, { targets: TARGETS }).map((t) => t.column)).toEqual(['1 HD', '2 HD', '3 HD']);
  });

  // Purpose: a roll that meets nothing says so; with no matrix the toast is the roll alone, for the GM to read.
  it('the toast: nothing met, and no matrix', () => {
    expect(turnToastText(4, { targets: [{ column: '2 HD', roll: 5 }] })).toBe('Rolled 4: turns nothing');
    expect(turnToastText(17, { targets: null })).toBe('Rolled 17');
  });

  // Purpose: one roll gives 1 to the die's sides, never 0 and never past the last side.
  it('a roll is 1 to the die’s sides', () => {
    expect(rollOn(20, () => 0)).toBe(1);
    expect(rollOn(20, () => 0.5)).toBe(11);
    expect(rollOn(20, () => 0.999999)).toBe(20);
  });
});
