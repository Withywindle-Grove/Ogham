// Feet spent and left this turn on the grid (dungeon-maps DM4, Seam 1; #957). Invented figures only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { pathFeet, turnFeet, type GridMoveFeet } from './gridFeet.ts';

const step = (feet: number, rest: Partial<GridMoveFeet> = {}): GridMoveFeet => ({ group_number: 1, kind: 'step', feet, clock_seconds: 600, undone: false, ...rest });

describe('feet on the grid', () => {
  it('counts a path as its squares times a square’s feet', () => {
    // Purpose: a drag's feet are what the database will log for it (squares × a square's feet).
    expect(pathFeet(4, 5)).toBe(20);
    expect(pathFeet(0, 5)).toBe(0);
    expect(pathFeet(3, 10)).toBe(30);
  });

  it('sums the group’s live steps this turn and leaves the rest of the turn’s distance', () => {
    // Purpose: spent is the group's steps at the clock's seconds now; left is the turn's distance less spent.
    expect(turnFeet([step(20), step(15)], 1, 600, 120)).toEqual({ spent: 35, left: 85, over: 0 });
  });

  it('leaves out an undone step, a placing, another group’s step and an earlier turn’s step', () => {
    // Purpose: only what this group walked this turn counts; Next turn (the clock moving on) starts spent at 0.
    const moves = [step(20), step(30, { undone: true }), step(0, { kind: 'place' }), step(40, { group_number: 2 }), step(50, { clock_seconds: 0 })];
    expect(turnFeet(moves, 1, 600, 120)).toEqual({ spent: 20, left: 100, over: 0 });
    expect(turnFeet(moves, 1, 1200, 120)).toEqual({ spent: 0, left: 120, over: 0 });
    expect(turnFeet(moves, 2, 600, 120)).toEqual({ spent: 40, left: 80, over: 0 });
  });

  it('counts the feet past the turn’s distance and never blocks', () => {
    // Purpose: past the distance, left is 0 and over says by how much (the warning's figure); nothing refuses the move.
    expect(turnFeet([step(100), step(40)], 1, 600, 120)).toEqual({ spent: 140, left: 0, over: 20 });
    expect(turnFeet([step(120)], 1, 600, 120)).toEqual({ spent: 120, left: 0, over: 0 });
  });

  it('gives no figure for left when the turn has no distance', () => {
    // Purpose: with no speed (or a formula in words) the turn has no distance: spent still counts, left is none.
    expect(turnFeet([step(25)], 1, 600, null)).toEqual({ spent: 25, left: null, over: 0 });
  });

  it('reads the database’s numbers given as text', () => {
    // Purpose: clock_seconds is a bigint and may arrive as text; it still matches the clock now.
    const fromDb = { ...step(10), clock_seconds: '600' as unknown as number };
    expect(turnFeet([fromDb], 1, 600, 50)).toEqual({ spent: 10, left: 40, over: 0 });
  });
});
