// The words at the foot of the dungeon map (spec scene-build, SB20 and SB22; pts-11, pts-31; #1792). Invented figures.
// In plain words, the players' map:
//   * with no plan the foot says how far the group may go;
//   * a plan within the feet says its own, and one past them splits by a comma: this turn, next turn;
//   * a plan that a wall or a door ended before the feet are used says so, and one the feet ended does not;
//   * a turn with no distance walks the whole plan, and says nothing of feet left.
// The GM's map (tsr-55, #2454): the feet left in every state, down to 0; beside them the next turn's feet, else what the
// line stops at; with no figure, why.
import { describe, expect, it } from 'vitest';
import { feetLeft, footWords, squaresWithin } from './bigMapWords.ts';
import { TURN_DISTANCE_WORDS, type TurnDistance } from './turnDistance.ts';

const foot = (squares: number, more: Partial<Parameters<typeof footWords>[0]> = {}) => footWords({ squares, squareFeet: 10, left: 60, unit: 'ft', ...more });

describe("the foot of the players' map", () => {
  // Purpose: with no line drawn it says how far the group may go, less what it walked this turn.
  it('says how far the group may go with no plan', () => {
    expect(foot(0)).toBe('No move yet, up to 60 ft this turn');
    expect(foot(0, { left: 0 })).toBe('No move yet, up to 0 ft this turn');
    expect(foot(0, { left: null })).toBe('No move yet');
  });

  // Purpose: the feet are split by a comma where the plan goes on past this turn.
  it('splits a plan between this turn and the next', () => {
    expect(foot(4)).toBe('40 ft this turn');
    expect(foot(6)).toBe('60 ft this turn');
    expect(foot(8)).toBe('60 ft this turn, 20 ft next turn');
    expect(foot(3, { left: 0 })).toBe('0 ft this turn, 30 ft next turn');
    expect(foot(130, { left: null })).toBe('1300 ft this turn');
  });

  // Purpose: feet that are no whole number of squares take only the whole squares.
  it('counts whole squares only', () => {
    expect(squaresWithin(65, 10)).toBe(6);
    expect(squaresWithin(null, 10)).toBe(Infinity);
    expect(squaresWithin(60, 0)).toBe(0);
    expect(foot(7, { left: 65 })).toBe('60 ft this turn, 10 ft next turn');
  });

  // Purpose (rules tried in order): what ended the line is told only while feet are left; past this turn's feet, or with
  // them all used, the feet are what the GM needs.
  it('says what ended the line only while feet are left', () => {
    expect(foot(4, { stop: 'wall' })).toBe('Stops at a wall after 40 ft, 20 ft left');
    expect(foot(4, { stop: 'door' })).toBe('Stops at a door after 40 ft, 20 ft left');
    expect(foot(6, { stop: 'wall' })).toBe('60 ft this turn');
    expect(foot(8, { stop: 'wall' })).toBe('60 ft this turn, 20 ft next turn');
    expect(foot(4, { stop: 'wall', left: null })).toBe('40 ft this turn');
    expect(foot(0, { stop: 'wall' })).toBe('No move yet, up to 60 ft this turn');
  });
});

describe("the foot of the GM's map (tsr-55, #2454)", () => {
  const turn = (distance: number): TurnDistance => ({ kind: 'figure', distance, unit: 'ft', slowest: { id: 'bryn', name: 'Bryn', speed: distance }, familiar: false });
  const left = (squares: number, more: Partial<Parameters<typeof feetLeft>[0]> = {}) => feetLeft({ squares, squareFeet: 10, spent: 0, distance: turn(60), ...more });

  // Purpose: "x of y ft left" stands before a move and counts down with the line, less what was walked; it stops at 0, and
  // 999 shows whole (82-12).
  it('counts down the feet left, before a move and while a line is drawn', () => {
    expect(left(0)).toEqual({ figure: '60 of 60 ft left', beside: null });
    expect(left(4)).toEqual({ figure: '20 of 60 ft left', beside: null });
    expect(left(6)).toEqual({ figure: '0 of 60 ft left', beside: null });
    expect(left(2, { spent: 30 })).toEqual({ figure: '10 of 60 ft left', beside: null });
    expect(left(0, { spent: 80 })).toEqual({ figure: '0 of 60 ft left', beside: null });
    expect(left(0, { distance: turn(999) })).toEqual({ figure: '999 of 999 ft left', beside: null });
    expect(left(0, { distance: turn(0) })).toEqual({ figure: '0 of 0 ft left', beside: null });
  });

  // Purpose: past the turn, what the next turn takes stands beside the figure; only whole squares are walked, so feet that
  // are no whole square stay left.
  it('says beside the figure what the next turn takes', () => {
    expect(left(8)).toEqual({ figure: '0 of 60 ft left', beside: '20 ft next turn' });
    expect(left(3, { spent: 60 })).toEqual({ figure: '0 of 60 ft left', beside: '30 ft next turn' });
    expect(left(7, { distance: turn(65) })).toEqual({ figure: '5 of 65 ft left', beside: '10 ft next turn' });
  });

  // Purpose (rules tried in order): what ended the line stands beside the figure, also where it used the last feet; a line
  // that goes on past the turn says the next turn instead; with no line there is nothing to stop.
  it('says beside the figure what the line stops at, unless it goes on next turn', () => {
    expect(left(4, { stop: 'wall' })).toEqual({ figure: '20 of 60 ft left', beside: 'Stops at a wall' });
    expect(left(4, { stop: 'door' })).toEqual({ figure: '20 of 60 ft left', beside: 'Stops at a door' });
    expect(left(6, { stop: 'wall' })).toEqual({ figure: '0 of 60 ft left', beside: 'Stops at a wall' });
    expect(left(8, { stop: 'wall' })).toEqual({ figure: '0 of 60 ft left', beside: '20 ft next turn' });
    expect(left(0, { stop: 'wall' })).toEqual({ figure: '60 of 60 ft left', beside: null });
  });

  // Purpose: with no speed the foot says why and what to do, a rate in the pack's own words stands as written, and neither
  // counts feet; a mode with no distance a turn says nothing.
  it('says why where there is no figure', () => {
    expect(left(4, { distance: { kind: 'none', words: TURN_DISTANCE_WORDS.noSpeed } })).toEqual({ figure: 'No speed for anyone in the group. Set a speed on a character.', beside: null });
    expect(left(9, { distance: { kind: 'none', words: 'as far as the torch throws its light' }, stop: 'door' })).toEqual({ figure: 'as far as the torch throws its light', beside: 'Stops at a door' });
    expect(left(4, { distance: null })).toEqual({ figure: null, beside: null });
  });
});
