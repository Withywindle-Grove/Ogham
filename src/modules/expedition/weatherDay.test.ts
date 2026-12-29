// A day of weather starts at dawn (#2464; tsr-53): which weather the app has due, and how often a step of time asks for
// one. The database runs the same list of cases in supabase/tests/scene-2464-weather-day.test.ts. Invented rules only.
import { describe, expect, it } from 'vitest';
import { WEATHER_DAY_CASES, weatherDayDue, weatherDayExpedition, HOUR, type WeatherDayCase } from '../../testing/weatherDayCases.ts';
import { advanceBy, nextStep, weatherNow, type Prompt } from './procedure.ts';

const AT_TWO: WeatherDayCase = { name: 'left at 2 PM', left: 14, at: [] };
const weatherAsks = (prompts: readonly Prompt[] | undefined) => (prompts ?? []).filter((p) => p.kind === 'weather').map((p) => p.count);

describe('which weather is due', () => {
  // Purpose: each case of the one list gives the step the case names, with the hour it began.
  it.each(WEATHER_DAY_CASES)('$name', (c) => {
    expect(c.at.map(({ hour }) => weatherDayDue(c, hour))).toEqual(c.at.map(({ period, began }) => ({ period, began })));
  });

  // Purpose: weather rolled before this rule keeps its day. An old step p began p whole days after the start; that moment
  // lies in the new step p, so no two old rows fall on one day.
  it('an old step keeps its number, at any hour of departure', () => {
    for (let left = 0; left < 48; left += 1) {
      for (const p of [0, 1, 2, 7]) expect(weatherDayDue({ ...AT_TWO, left }, left + p * 24)?.period, `left at ${left}, day ${p}`).toBe(p);
    }
  });

  // Purpose: the weather lasts until the next dawn, also the first one, which is shorter than a day.
  it('the first weather ends at the next dawn', () => {
    expect(weatherNow(weatherDayExpedition(AT_TWO, 14))?.endsAt).toBe(30 * HOUR);
  });
});

describe('how often a step of time asks', () => {
  // Purpose: a step that passes one dawn asks once, one that passes several asks once with their count, and one that
  // passes none asks for nothing, though a whole day of the expedition ends in it.
  it('asks at a dawn, not at the hour the party left', () => {
    expect(weatherAsks(nextStep(weatherDayExpedition(AT_TWO, 14))?.prompts)).toEqual([1]);
    expect(weatherAsks(advanceBy(weatherDayExpedition(AT_TWO, 14), { value: 3, unit: 'day' })?.prompts)).toEqual([3]);
  });

  // Purpose: on another beat the count still runs from the expedition's start.
  it('every two days: from the start, as before', () => {
    const c: WeatherDayCase = { ...AT_TWO, rollEvery: { value: 2, unit: 'day' } };
    expect(weatherAsks(nextStep(weatherDayExpedition(c, 14))?.prompts)).toEqual([]);
    expect(weatherAsks(nextStep(weatherDayExpedition(c, 38))?.prompts)).toEqual([1]);
  });
});
