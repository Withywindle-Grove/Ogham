// The words at the foot of the GM's dungeon map and on the turn's tile (spec scene-build, SB20 and SB22; pts-11, pts-31;
// 97-G60 to G62, G100; #1792). Invented figures. In plain words:
//   * with no plan the foot says how far the group may go;
//   * a plan within the feet says its own, and one past them splits by a comma: this turn, next turn;
//   * a plan that a wall or a door ended before the feet are used says so, and one the feet ended does not;
//   * a turn with no distance walks the whole plan, and says nothing of feet left;
//   * the tile's figure counts down to 0.
import { describe, expect, it } from 'vitest';
import { footWords, leftFigure, squaresWithin } from './bigMapWords.ts';

const foot = (squares: number, more: Partial<Parameters<typeof footWords>[0]> = {}) => footWords({ squares, squareFeet: 10, left: 60, unit: 'ft', ...more });

describe('the foot of the map', () => {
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

describe("the turn tile's figure", () => {
  // Purpose: it counts down and stops at 0; 999 shows whole (82-12).
  it('counts down to 0', () => {
    expect(leftFigure(40, 100, 'ft')).toBe('60 of 100 ft left');
    expect(leftFigure(140, 100, 'ft')).toBe('0 of 100 ft left');
    expect(leftFigure(0, 999, 'ft')).toBe('999 of 999 ft left');
  });
});
