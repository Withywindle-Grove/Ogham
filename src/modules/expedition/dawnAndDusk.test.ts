// When dawn and dusk are (#2271; docs/specs/town.md, TWN1; twn-53). The database is held to the same table of cases in
// supabase/tests/town-2271-dawn.test.ts. Invented rules only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { DAY, HOURS_CASES, KEEP_CASES } from '../../testing/dawnAndDuskCases.ts';
import { readBetweenAdventures } from './betweenAdventures.ts';
import { timeUnits } from './clock.ts';
import { dawnAndDusk, dawnsAndDusks, hoursToKeep, nextDawnOrDusk, timesOfDayAfter } from './dawnAndDusk.ts';

const HOUR = 3600;
const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const FLAT = readBetweenAdventures([]).time;

describe('when dawn and dusk are (dawnAndDusk)', () => {
  // Purpose: the GM's own hours, then the pack's parts, then 06:00 and 18:00, each by the table that the database shares.
  it.each(HOURS_CASES)('$says', ({ time = [], choices = {}, settings, lengths, turnsPerHour = null, now = 0, dawn, dusk, next }) => {
    const own = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24, ...lengths, turnsPerHour });
    const hours = dawnAndDusk({ dawnAndDusk: settings }, readBetweenAdventures(time.map((t) => ({ betweenAdventures: { time: t } })), choices).time, own);
    expect([hours.dawn, hours.dusk]).toEqual([dawn, dusk]);
    expect([nextDawnOrDusk(now, 'dawn', hours, own), nextDawnOrDusk(now, 'dusk', hours, own)]).toEqual(next);
  });
});

describe('the hours that the settings keep (hoursToKeep)', () => {
  // Purpose: new hours count from the next dawn or dusk, so an hour of today that is past stays as it was today.
  it.each(KEEP_CASES)('$says', ({ settings, own, now, kept }) => {
    expect(hoursToKeep(own, now, { dawnAndDusk: settings }, FLAT, units) ?? null).toEqual(kept);
  });
});

describe('the four times of day to come (timesOfDayAfter; #2276)', () => {
  const at = (now: number, settings: Record<string, unknown> | null = null) => timesOfDayAfter(now, dawnAndDusk(settings, FLAT, units), units).map((t) => [t.what, t.at / HOUR]);

  // Purpose: the next one comes first, each is still to come, and one that is now is a day away (each start differs).
  it.each([
    [10, [['midday', 12], ['dusk', 18], ['midnight', 24], ['dawn', 30]]],
    [12, [['dusk', 18], ['midnight', 24], ['dawn', 30], ['midday', 36]]],
    [23, [['midnight', 24], ['dawn', 30], ['midday', 36], ['dusk', 42]]],
    [24, [['dawn', 30], ['midday', 36], ['dusk', 42], ['midnight', 48]]],
  ])('at %i:00', (now, next) => {
    expect(at(now * HOUR)).toEqual(next);
  });

  // Purpose (twn-53): the GM's own hours count, and today's own hours where the settings keep some for the day of the change.
  it("goes by the GM's own hours, and by the hours kept for today", () => {
    const own = { dawn: 7 * HOUR, dusk: 20 * HOUR };
    expect(at(10 * HOUR, { dawnAndDusk: own })).toEqual([['midday', 12], ['dusk', 20], ['midnight', 24], ['dawn', 31]]);
    expect(at(10 * HOUR, { dawnAndDusk: { ...own, first: { day: 0, dawn: 6 * HOUR, dusk: 11 * HOUR } } })[0]).toEqual(['dusk', 11]);
  });
});

describe('the dawns and dusks of a step (dawnsAndDusks)', () => {
  // Purpose: one at the time the clock comes to counts, one at the time it leaves does not, and they come in order.
  it('counts the end and not the start', () => {
    const hours = dawnAndDusk(null, FLAT, units);
    expect(dawnsAndDusks(6 * HOUR, DAY + 6 * HOUR, hours, units)).toEqual([{ at: 18 * HOUR, what: 'dusk' }, { at: DAY + 6 * HOUR, what: 'dawn' }]);
    expect(dawnsAndDusks(6 * HOUR, 18 * HOUR - 1, hours, units)).toEqual([]);
  });
});
