// The turn's distance (DT1 of docs/specs/dungeon-turn.md; 82-1, 82-12): how far a group goes in one turn of a dungeon
// mode, from its slowest member through the pack's perStep formula, or its familiar formula. Invented people and rates.
import { describe, expect, it } from 'vitest';
import type { PerStepMovement } from './modes.ts';
import { turnDistance, TURN_DISTANCE_WORDS } from './turnDistance.ts';

const creep: PerStepMovement = { formula: 'speed', familiarFormula: 'speed * 3', unit: 'ft' };
const wren = { id: 'wren', name: 'Wren', speed: 40 };
const moss = { id: 'moss', name: 'Moss', speed: 30 };
const pell = { id: 'pell', name: 'Pell', speed: null };

describe('the turn distance from the slowest member (DT1)', () => {
  // Purpose: the group moves at its slowest member's pace, through the pack's formula, in the pack's unit.
  it('reads the slowest member through the formula', () => {
    expect(turnDistance(creep, [wren, moss], false)).toEqual({ kind: 'figure', distance: 30, unit: 'ft', slowest: moss, familiar: false });
  });

  // Purpose: a member whose speed is unknown neither slows the group nor stops the figure.
  it('leaves out a member with no speed', () => {
    expect(turnDistance(creep, [pell, wren], false)).toEqual({ kind: 'figure', distance: 40, unit: 'ft', slowest: wren, familiar: false });
  });

  // Purpose: a formula that divides gives a whole number, rounded down (hard rule 8), in the pack's own unit.
  it('rounds a fraction down, in the pack unit', () => {
    expect(turnDistance({ formula: 'speed / 3', familiarFormula: null, unit: 'yd' }, [wren], false)).toEqual({ kind: 'figure', distance: 13, unit: 'yd', slowest: wren, familiar: false });
  });

  // Purpose: a large rate is shown as the pack gives it, never cut (82-12, "999 ft").
  it('shows 999 ft as given', () => {
    expect(turnDistance(creep, [{ id: 'gale', name: 'Gale', speed: 999 }], false)).toMatchObject({ kind: 'figure', distance: 999, unit: 'ft' });
  });

  // Purpose: a speed of 0 is a real figure, 0 ft, not a missing one; a formula that goes below 0 reads 0.
  it('reads 0 ft for a speed of 0, never below', () => {
    expect(turnDistance(creep, [{ id: 'stuck', name: 'Stuck', speed: 0 }, wren], false)).toMatchObject({ kind: 'figure', distance: 0 });
    expect(turnDistance({ formula: 'speed - 50', familiarFormula: null, unit: 'ft' }, [wren], false)).toMatchObject({ kind: 'figure', distance: 0 });
  });
});

describe('a turn marked familiar ground (DT1)', () => {
  // Purpose: with the turn marked familiar, the pack's faster familiar formula gives the distance.
  it('uses the familiar formula', () => {
    expect(turnDistance(creep, [wren, moss], true)).toEqual({ kind: 'figure', distance: 90, unit: 'ft', slowest: moss, familiar: true });
  });

  // Purpose: a pack with no familiar formula keeps its ordinary rate, and says the mark changed nothing.
  it('keeps the ordinary formula when the pack gives no familiar one', () => {
    expect(turnDistance({ formula: 'speed', familiarFormula: null, unit: 'ft' }, [wren], true)).toEqual({ kind: 'figure', distance: 40, unit: 'ft', slowest: wren, familiar: false });
  });
});

describe('no figure, and the words to show (DT1)', () => {
  // Purpose: with no member's speed known, the tile says what is missing instead of a number.
  it('says no one has a speed', () => {
    expect(turnDistance(creep, [pell], false)).toEqual({ kind: 'none', words: TURN_DISTANCE_WORDS.noSpeed });
    expect(turnDistance(creep, [], false)).toEqual({ kind: 'none', words: TURN_DISTANCE_WORDS.noSpeed });
    expect(TURN_DISTANCE_WORDS.noSpeed).toBe('No speed for anyone in the group');
  });

  // Purpose: a pack that writes its rate in words in place of a formula has those words shown as written.
  it('shows a formula written in words as it is', () => {
    expect(turnDistance({ formula: 'as far as the lantern reaches', familiarFormula: null, unit: 'ft' }, [wren], false)).toEqual({ kind: 'none', words: 'as far as the lantern reaches' });
    expect(turnDistance({ formula: 'speed', familiarFormula: 'twice as far, if they know it', unit: 'ft' }, [wren], true)).toEqual({ kind: 'none', words: 'twice as far, if they know it' });
  });

  // Purpose: a mode with no perStep movement has no turn distance; the tile shows the line only for a mode with one.
  it('reads nothing for a mode with no perStep movement', () => {
    expect(turnDistance(null, [wren], false)).toBeNull();
  });
});
