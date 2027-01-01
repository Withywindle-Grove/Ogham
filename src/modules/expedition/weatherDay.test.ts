// A day of weather starts at dawn (#2464; tsr-53): which weather the app has due, and how often a step of time asks for
// one. The database runs the same list of cases in supabase/tests/scene-2464-weather-day.test.ts. Invented rules only.
import { describe, expect, it } from 'vitest';
import { TOWN_WEATHER_CASES, WEATHER_DAY_CASES, weatherDayDue, weatherDayExpedition, weatherDayTown, HOUR, type WeatherDayCase } from '../../testing/weatherDayCases.ts';
import { readExploration } from './modes.ts';
import { advanceBy, nextStep, townWeatherNow, weatherNow, type Prompt } from './procedure.ts';
import { weatherOfStep, type WeatherRoll } from './weatherPlay.ts';

const AT_TWO: WeatherDayCase = { name: 'left at 2 PM', left: 14, at: [] };
const weatherAsks = (prompts: readonly Prompt[] | undefined) => (prompts ?? []).filter((p) => p.kind === 'weather').map((p) => p.count);

describe('which weather is due', () => {
  // Purpose: each case of the one list gives the step the case names, with the hour it began.
  it.each([...WEATHER_DAY_CASES, ...TOWN_WEATHER_CASES.map((c) => ({ ...c, name: `in a town: ${c.name}` }))])('$name', (c) => {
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

describe('the weather of a town', () => {
  const sky = { tables: { any: 'fell-sky' } };
  const walk = (over: object) => ({ id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, checks: [], procedure: [], ...over });
  const due = (rules: object) => townWeatherNow({ ...weatherDayTown({ name: '', at: [] }, 14), rules: readExploration([{ id: 'fell', name: 'Fell rules', ...rules }]) })?.tableId ?? null;

  // Purpose: a campaign whose rules have no weather asks for none, and a dungeon's own weather is no town's.
  it('no weather rules, or a dungeon’s alone: nothing is due', () => {
    expect(due({ exploration: { modes: [walk({})] } })).toBeNull();
    expect(due({ exploration: { modes: [{ id: 'dungeon', name: 'Dungeon', step: { value: 1, unit: 'turn' }, checks: [], procedure: [], weather: sky }] } })).toBeNull();
  });

  // Purpose: the general weather comes before a way's own; without it, the way of travel by the day gives it.
  it('the setting’s general weather, else its way of travel’s', () => {
    expect(due({ weather: sky })).toBe('fell-sky');
    expect(due({ exploration: { modes: [{ ...walk({}), id: 'wilderness', weather: sky }] } })).toBe('fell-sky');
  });

  // Purpose: a step's weather is the newest that starts in it, whoever made it; one that starts at its end is the next's.
  it('the newest weather that starts in the step counts', () => {
    const row = (id: string, startsAt: number, minute: number) => ({ id, startsAt, enteredAt: `2026-12-30T10:0${minute}:00.000000+00:00` }) as WeatherRoll;
    const rows = [row('before', 29 * HOUR, 9), row('first', 30 * HOUR, 1), row('newest', 40 * HOUR, 3), row('older', 41 * HOUR, 2), row('next', 54 * HOUR, 9)];
    expect(weatherOfStep(rows, { from: 30 * HOUR, endsAt: 54 * HOUR })?.id).toBe('newest');
    expect(weatherOfStep(rows, { from: 78 * HOUR, endsAt: 102 * HOUR })).toBeNull();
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
