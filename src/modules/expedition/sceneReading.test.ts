// The scene reading (spec clock-step-plan CS3, ap5-5): the lights with their steps left, the minute of day, the
// campaign's day and the expedition's day index at one moment. Invented lights.
import { describe, expect, it } from 'vitest';
import { timeUnits } from './clock.ts';
import { campaignDay, expeditionDay, minuteOfDay, sceneReading, stepsLeft } from './sceneReading.ts';

const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const TURN = 600;
const DAY = 24 * 60 * 60;
const noDay = Object.fromEntries(Object.entries(units).filter(([name]) => name !== 'day'));
const glimstick = { id: 'g', name: 'Glimstick', litAt: 0, seconds: 6 * TURN, warnSeconds: TURN };
const everglow = { id: 'e', name: 'Everglow', litAt: 0, seconds: null, warnSeconds: null };

describe('a light’s steps left', () => {
  // The Scene says "6 turns" at the moment it is lit, and "1 turn" up to its last second.
  it('counts whole steps, rounded up, at the start, the middle and the last second', () => {
    expect(stepsLeft(glimstick, 0, TURN)).toBe(6);
    expect(stepsLeft(glimstick, 3 * TURN - 1, TURN)).toBe(4);
    expect(stepsLeft(glimstick, 3 * TURN, TURN)).toBe(3);
    expect(stepsLeft(glimstick, 6 * TURN - 1, TURN)).toBe(1);
  });

  // A permanent light, or a scene with no step, has no count to show.
  it('has none for a permanent light or without a step', () => {
    expect(stepsLeft(everglow, 0, TURN)).toBeNull();
    expect(stepsLeft(glimstick, 0, null)).toBeNull();
  });
});

describe('the minute of day', () => {
  // The night check and the heading read the hour of the day, whatever day it is, also before clock 0.
  it('wraps at midnight and on a negative clock', () => {
    expect(minuteOfDay(DAY - 60, units)).toBe(24 * 60 - 1);
    expect(minuteOfDay(DAY, units)).toBe(0);
    expect(minuteOfDay(DAY + 90, units)).toBe(1);
    expect(minuteOfDay(-60, units)).toBe(24 * 60 - 1);
    expect(minuteOfDay(-DAY + 6 * 3600, units)).toBe(6 * 60);
  });

  it('is 0 without a day unit', () => {
    expect(minuteOfDay(5000, noDay)).toBe(0);
  });
});

describe('the two days', () => {
  // The campaign's day counts from clock 0 (the number the Scene shows); the expedition's day index counts from its
  // start (what travel rows and camps are compared with). The same moment gives each its own number.
  it('are counted apart on the same moment', () => {
    const at = 5 * DAY + 3600;
    expect(campaignDay(at, units)).toBe(6);
    expect(expeditionDay(at, 3 * DAY, DAY)).toBe(2);
    expect(expeditionDay(3 * DAY, 3 * DAY, DAY)).toBe(0);
    expect(expeditionDay(3 * DAY - 1, 3 * DAY, DAY)).toBe(0);
  });

  it('the campaign’s day is 1 without a day unit; the expedition has no day index when it does not step by days', () => {
    expect(campaignDay(5000, noDay)).toBe(1);
    expect(expeditionDay(5 * DAY, 0, null)).toBeNull();
  });
});

describe('the scene reading', () => {
  // One reading at a moment gives all four, and lists only the lights still lit.
  it('gives the lit lights with their steps left, the minute of day and both days', () => {
    const at = DAY + 2 * TURN;
    const late = { ...glimstick, id: 'late', litAt: DAY };
    expect(sceneReading({ at, lights: [glimstick, late, everglow], units, perStep: TURN, startedAt: 0, daySeconds: null })).toEqual({
      lights: [
        { light: late, stepsLeft: 4 },
        { light: everglow, stepsLeft: null },
      ],
      minuteOfDay: 20,
      campaignDay: 2,
      expeditionDay: null,
    });
    expect(sceneReading({ at: 2 * DAY, lights: [], units, perStep: DAY, startedAt: DAY, daySeconds: DAY }).expeditionDay).toBe(1);
  });
});
