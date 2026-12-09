// The step numbers printed after a change of method (review of encounter-loop-b, findings 1, 2 and 5): every reader
// that prints a step number counts from the last change of method (`stepsFromOf`, EB7), and names the step on which a
// due time is reached. Invented names and numbers.
import { describe, expect, it } from 'vitest';
import { dueStep, timeUnits } from './clock.ts';
import { sharedLine, sharedWithLine } from './placeKnowledge.ts';
import { turnClockOf } from './play.ts';
import { nextRestDue } from './restFlow.ts';

const MINUTE = 60;
const TURN = 10 * MINUTE;
const WATCH = 240 * MINUTE;

describe('a due time’s step (finding 1)', () => {
  // Purpose: the method changed 70 minutes in, so watch 1 runs from 70 to 310 minutes; a check due at 240 minutes is
  // reached at the start of watch 2 (310), so it is printed "watch 2". On a step's edge the number is as before.
  it.fails('names the step a due time is reached on', () => {
    expect(dueStep(240 * MINUTE, 70 * MINUTE, WATCH)).toBe(2);
    expect(dueStep(0, 0, WATCH)).toBe(1);
    expect(dueStep(WATCH, 0, WATCH)).toBe(2);
    expect(dueStep(70 * MINUTE + WATCH, 70 * MINUTE, WATCH)).toBe(2);
  });
});

describe('a shared section’s turn (finding 2)', () => {
  const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
  const turn = { value: 1, unit: 'turn' };

  // Purpose: after Wilderness and back to the dungeon the band reads "turn 1", so a section shared two turns after the
  // change reads "Shared, turn 3.", never a count from the expedition's start; one shared before the change reads
  // "Shared." alone; with no change of method the count is from the start, as before.
  it.fails('counts from the last change of method, as the band does', () => {
    const back = 49 * TURN;
    const changed = turnClockOf({ startedAt: 0, stepsFrom: back }, turn, units);
    expect(sharedLine(back + 2 * TURN, changed)).toBe('Shared, turn 3.');
    expect(sharedWithLine(back + 2 * TURN, changed)).toBe('Shared with the party, turn 3.');
    expect(sharedLine(5 * TURN, changed)).toBe('Shared.');
    expect(sharedLine(5 * TURN, turnClockOf({ startedAt: 0 }, turn, units))).toBe('Shared, turn 6.');
  });
});

describe('the next rest’s step on a crossing (finding 5)', () => {
  // Purpose: a move that crosses into another method's Area restarts the band's count where the party arrives, in the
  // new method's step: a rest due 3 turns after the move's start, on a move of 2 turns that arrives at 1,200 seconds
  // into a turn-paced Area, reads "turn 2" (reached at 1,800); with no crossing it is counted in the band's own step, as
  // before (a rest due one watch in: "watch 2").
  it.fails('counts from where the party arrives, in the new method’s step', () => {
    const now = { from: 0, seconds: WATCH, unit: 'watch' };
    const crossing = { from: 2 * TURN, seconds: TURN, unit: 'turn' };
    expect(nextRestDue({ at: 3 * TURN, ...now, crossing })).toEqual({ at: 3 * TURN, unit: 'turn', number: 2 });
    expect(nextRestDue({ at: WATCH, ...now, crossing: null })).toEqual({ at: WATCH, unit: 'watch', number: 2 });
  });
});
