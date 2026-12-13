// The GM's move toast's second line (SL2b, #1055; page 81 of december, frame 81-4 T, approved 2026-12-09). Invented ways
// and checks. The tests, purpose first:
//   - A named way, its time and what follows: "Wading, 1 turn. Then a roll on Encounters." (a full stop for the frame's
//     middle dot, words rule 11, as the caller's toast, 81-3 A).
//   - Each part only when it applies: no way word for a way with no name, no "Then" where the move puts no check.
//   - An obstacle's extra turns count in the time: summed where the way's unit is the turn, else said beside it.
//   - Messy data: 0 and 999 turns read as numbers, with the plural.
import { describe, expect, it } from 'vitest';
import { moveToastLine } from './sceneMove.tsx';

const turns = (value: number) => ({ value, unit: 'turn' });

describe('the move’s toast’s second line', () => {
  it('reads the way, its time and what follows, as frame 81-4 T draws it, with no middle dot', () => {
    const line = moveToastLine({ way: { by: 'wade', name: 'Wading' }, time: turns(1), extraTurns: 0, then: 'a roll on Encounters.' });
    expect(line).toBe('Wading, 1 turn. Then a roll on Encounters.');
    expect(line).not.toContain('·');
  });

  it('leaves out each part that does not apply', () => {
    expect(moveToastLine({ way: null, time: turns(2), extraTurns: 0, then: 'Lurkers, 1 in 6.' })).toBe('2 turns. Then Lurkers, 1 in 6.');
    expect(moveToastLine({ way: { by: 'row', name: 'Rowing' }, time: turns(1), extraTurns: 0, then: null })).toBe('Rowing, 1 turn.');
    expect(moveToastLine({ way: { by: 'row', name: '' }, time: turns(1), extraTurns: 0 })).toBe('1 turn.');
  });

  it('counts an obstacle’s extra turns in the time', () => {
    expect(moveToastLine({ way: null, time: turns(2), extraTurns: 2, then: null })).toBe('4 turns.');
    expect(moveToastLine({ way: { by: 'walk', name: 'Walking' }, time: { value: 3, unit: 'hours' }, extraTurns: 1, then: null })).toBe('Walking, 3 hours and 1 turn.');
  });

  it('reads 0 and 999 turns with their plurals', () => {
    expect(moveToastLine({ way: { by: 'climb', name: 'Climbing' }, time: turns(999), extraTurns: 0, then: null })).toBe('Climbing, 999 turns.');
    expect(moveToastLine({ way: null, time: turns(0), extraTurns: 0, then: null })).toBe('0 turns.');
  });
});
