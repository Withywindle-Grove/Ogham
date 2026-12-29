// The one list of cases for when a day of weather starts (#2464; tsr-53: "at dawn, in town and on the road. One rule
// everywhere."): the app runs it in src/modules/expedition/weatherDay.test.ts, and the app and the database
// (private.weather_now, private.day_dawn) run it side by side in supabase/tests/scene-2464-weather-day.test.ts, so the two
// counts can't part. Invented rules; hours are counted from the clock's own start (6 is the first day's dawn on a day of 24).
import { timeUnits } from '../modules/expedition/clock.ts';
import { FALLBACK_MODES, modeById, readExploration } from '../modules/expedition/modes.ts';
import { weatherNow } from '../modules/expedition/procedure.ts';

export const HOUR = 3600;

export interface WeatherDayCase {
  name: string;
  /** The hour the party left. */
  left: number;
  /** The clock as it moves, in hours, and the weather step due at each: its number and the hour it began. */
  at: { hour: number; period: number; began: number }[];
  /** How often the rules roll the weather; absent: once a day. */
  rollEvery?: { value: number; unit: string };
  /** Hours in the campaign's day; absent: 24. */
  dayHours?: number;
  /** The rules' turns in an hour, of 10 minutes each. */
  turnsPerHour?: number;
  /** The way of travel's own weather step, a day long, and no weather block. */
  byStep?: boolean;
}

export const WEATHER_DAY_CASES: WeatherDayCase[] = [
  {
    name: 'left at 2 PM: that day’s weather stays until the next dawn, and the one after comes at the next',
    left: 14,
    at: [{ hour: 14, period: 0, began: 14 }, { hour: 29, period: 0, began: 14 }, { hour: 30, period: 1, began: 30 }, { hour: 38, period: 1, began: 30 }, { hour: 53, period: 1, began: 30 }, { hour: 54, period: 2, began: 54 }],
  },
  { name: 'left before dawn: the next weather comes at that dawn', left: 28, at: [{ hour: 29, period: 0, began: 28 }, { hour: 30, period: 1, began: 30 }] },
  { name: 'left before the clock’s first dawn', left: 2, at: [{ hour: 5, period: 0, began: 2 }, { hour: 6, period: 1, began: 6 }, { hour: 30, period: 2, began: 30 }] },
  { name: 'left at dawn: a whole day of weather', left: 30, at: [{ hour: 30, period: 0, began: 30 }, { hour: 53, period: 0, began: 30 }, { hour: 54, period: 1, began: 54 }] },
  { name: 'several dawns in one step: the last one’s weather', left: 14, at: [{ hour: 14 + 72, period: 3, began: 78 }] },
  { name: 'the clock goes back over a dawn and forward again: the same steps', left: 14, at: [{ hour: 31, period: 1, began: 30 }, { hour: 29, period: 0, began: 14 }, { hour: 31, period: 1, began: 30 }] },
  { name: 'the clock goes back to before the start: the first step', left: 38, at: [{ hour: 20, period: 0, began: 38 }] },
  { name: 'rolled every two days: from the start, as before', left: 14, rollEvery: { value: 2, unit: 'day' }, at: [{ hour: 30, period: 0, began: 14 }, { hour: 61, period: 0, began: 14 }, { hour: 62, period: 1, began: 62 }] },
  { name: 'rolled every eight hours: from the start, as before', left: 14, rollEvery: { value: 8, unit: 'hour' }, at: [{ hour: 21, period: 0, began: 14 }, { hour: 30, period: 2, began: 30 }, { hour: 37, period: 2, began: 30 }] },
  { name: 'rolled every 24 hours is once a day: at dawn', left: 14, rollEvery: { value: 24, unit: 'hour' }, at: [{ hour: 30, period: 1, began: 30 }] },
  { name: 'a day of 20 hours: dawn is at its fifth', left: 14, dayHours: 20, at: [{ hour: 24, period: 0, began: 14 }, { hour: 25, period: 1, began: 25 }] },
  // Three turns of 10 minutes: an hour of the rules is half an hour here, a day of 24 is 12, and its dawn comes after 3.
  { name: 'an hour of another length by the rules', left: 7, turnsPerHour: 3, at: [{ hour: 14, period: 0, began: 7 }, { hour: 15, period: 1, began: 15 }] },
  { name: 'a way’s own weather step, once a day: at dawn too', left: 14, byStep: true, at: [{ hour: 29, period: 0, began: 14 }, { hour: 30, period: 1, began: 30 }] },
];

/** The case's rules, as a pack writes them, and the campaign's settings of time. */
export const weatherDayRules = (c: WeatherDayCase): Record<string, unknown> => ({
  id: 'fell',
  name: 'Fell rules',
  exploration: {
    modes: [{ id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, checks: [], procedure: c.byStep ? [{ id: 'sky', name: 'The sky', kind: 'roll', icon: 'weather', tableId: 'fell-sky' }] : [] }],
  },
  ...(c.byStep ? {} : { weather: { tables: { any: 'fell-sky' }, ...(c.rollEvery ? { rollEvery: c.rollEvery } : {}) } }),
  ...(c.turnsPerHour ? { time: { turnsPerHour: c.turnsPerHour } } : {}),
});
export const weatherDayTime = (c: WeatherDayCase) => ({ roundSeconds: 6, turnMinutes: 10, dayHours: c.dayHours ?? 24 });

/** What the app reads of a case, with the clock at `hour`. */
export function weatherDayExpedition(c: WeatherDayCase, hour: number) {
  const rules = readExploration([weatherDayRules(c)]);
  const mode = modeById(rules.modes, 'trudge') ?? FALLBACK_MODES[0]!;
  return { rules, mode, units: timeUnits({ ...weatherDayTime(c), turnsPerHour: c.turnsPerHour ?? null }), startedAt: c.left * HOUR, now: hour * HOUR };
}

/** The weather step the app has due, in the shape of the case. */
export function weatherDayDue(c: WeatherDayCase, hour: number) {
  const now = weatherNow(weatherDayExpedition(c, hour));
  return now && { period: now.period, began: now.startsAt / HOUR };
}
