// The gate reader (the level-up loop, LU9, #831; Seam 1; lu-13 to lu-15, lu-29). Invented packs only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { readGate, type LevelGate } from '../library/levelUpRules.ts';
import { levelGateOf, type LevelGateInput } from './levelGate.ts';

const WEEK = 7 * 86400;
const time = readGate({ kind: 'time', note: 'Wardens rise only between journeys.', source: 'p. 40' }) as LevelGate;
const place = readGate({ kind: 'place', note: 'XP is given out back in safety.', source: 'p. 31' }) as LevelGate;
const training = readGate({ kind: 'requirement', id: 'training', name: 'Training', note: 'No warden rises untrained.', source: 'p. 44', weeks: { set: 2 }, alone: { weeksTimes: 2, costTimes: 1 } }) as LevelGate;
const trainingIfOn = readGate({ kind: 'requirement', id: 'training', name: 'Training', option: 'hard-training', weeks: { set: 1 } }) as LevelGate;

const base: LevelGateInput = {
  level: 3,
  xp: 6457,
  xpLevels: [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 4000 }, { level: 4, xp: 6400 }],
  gates: [],
  choices: {},
  phase: 'adventure',
  trainings: [],
  given: [],
};

describe('levelGateOf', () => {
  it('says nothing while the XP is short of the next level and no level was given', () => {
    expect(levelGateOf({ ...base, xp: 6399 })).toBeNull();
  });

  it('says nothing at the top of the XP table, or with no table', () => {
    expect(levelGateOf({ ...base, level: 4 })).toBeNull();
    expect(levelGateOf({ ...base, xpLevels: null })).toBeNull();
  });

  it('is ready with the XP alone where the setting has no gate', () => {
    const read = levelGateOf(base)!;
    expect(read).toMatchObject({ level: 4, ready: true, given: null, xpFor: 6400 });
    expect(read.needs.map((n) => [n.kind, n.met])).toEqual([['xp', true]]);
  });

  it('leaves the place gate out: it holds the award, not the level (lu-14)', () => {
    expect(levelGateOf({ ...base, gates: [place] })!.needs.map((n) => n.kind)).toEqual(['xp']);
  });

  it('holds a level for downtime with a time gate, and lets it through in downtime', () => {
    const away = levelGateOf({ ...base, gates: [time] })!;
    expect(away.ready).toBe(false);
    expect(away.needs.map((n) => [n.kind, n.met])).toEqual([['xp', true], ['time', false]]);
    expect(away.needs[1]!.gate).toMatchObject({ note: 'Wardens rise only between journeys.', source: 'p. 40' });
    expect(levelGateOf({ ...base, gates: [time], phase: 'downtime' })!.ready).toBe(true);
  });

  it('holds a level for training until a training for that level is done', () => {
    const asked = { level: 4, state: 'asked' as const, weeks: 2, startedClock: null, undone: false };
    expect(levelGateOf({ ...base, gates: [training], trainings: [asked] })!.needs.map((n) => [n.kind, n.met])).toEqual([['xp', true], ['requirement', false]]);
    expect(levelGateOf({ ...base, gates: [training], trainings: [{ ...asked, state: 'done' }] })!.ready).toBe(true);
    // A training for another level, or one undone, doesn't count.
    expect(levelGateOf({ ...base, gates: [training], trainings: [{ ...asked, level: 3, state: 'done' }] })!.ready).toBe(false);
    expect(levelGateOf({ ...base, gates: [training], trainings: [{ ...asked, state: 'done', undone: true }] })!.ready).toBe(false);
  });

  it('counts an allowed training as done once its weeks have run on the campaign clock', () => {
    const running = { level: 4, state: 'allowed' as const, weeks: 2, startedClock: 1000, undone: false };
    const at = (now: number) => levelGateOf({ ...base, gates: [training], trainings: [running], now, weekSeconds: WEEK })!;
    expect(at(1000 + WEEK).ready).toBe(false);
    expect(at(1000 + WEEK).needs[1]!.training).toMatchObject({ week: 2, of: 2 });
    expect(at(1000 + 2 * WEEK).ready).toBe(true);
  });

  it('combines gates: every one must be met, in the pack’s order after the XP', () => {
    const done = { level: 4, state: 'done' as const, weeks: 2, startedClock: 0, undone: false };
    const both = levelGateOf({ ...base, gates: [time, training], trainings: [done] })!;
    expect(both.needs.map((n) => [n.kind, n.met])).toEqual([['xp', true], ['time', false], ['requirement', true]]);
    expect(both.ready).toBe(false);
    expect(levelGateOf({ ...base, gates: [time, training], trainings: [done], phase: 'downtime' })!.ready).toBe(true);
  });

  it('holds a gate with an option only while that option is on', () => {
    expect(levelGateOf({ ...base, gates: [trainingIfOn] })!.ready).toBe(true);
    expect(levelGateOf({ ...base, gates: [trainingIfOn], choices: { 'hard-training': 'on' } })!.ready).toBe(false);
  });

  it('follows the campaign’s switch for the time gate (05 levelUp.when): anyTime drops it, downtime adds it', () => {
    expect(levelGateOf({ ...base, gates: [time], levelUpWhen: 'anyTime' })!.ready).toBe(true);
    const added = levelGateOf({ ...base, levelUpWhen: 'downtime' })!;
    expect(added.needs.map((n) => n.kind)).toEqual(['xp', 'time']);
    expect(levelGateOf({ ...base, gates: [time], levelUpWhen: 'downtime' })!.needs.map((n) => n.kind)).toEqual(['xp', 'time']);
  });

  it('reads a level the GM gave as having no needs (lu-29)', () => {
    const read = levelGateOf({ ...base, xp: 6400, gates: [time, training], given: [{ level: 4, reason: 'At the keep’s door', undone: false }] })!;
    expect(read).toMatchObject({ level: 4, ready: true, given: { reason: 'At the keep’s door' } });
    expect(read.needs).toEqual([]);
  });

  it('passes over a given level that was undone, or one for another level', () => {
    expect(levelGateOf({ ...base, gates: [time], given: [{ level: 4, reason: 'x', undone: true }] })!.given).toBeNull();
    expect(levelGateOf({ ...base, gates: [time], given: [{ level: 3, reason: 'x', undone: false }] })!.given).toBeNull();
  });
});
