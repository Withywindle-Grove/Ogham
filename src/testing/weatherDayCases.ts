// The one list of cases for when a day of weather starts (#2464; tsr-53: "at dawn, in town and on the road. One rule
// everywhere."): the app runs it in src/modules/expedition/weatherDay.test.ts, and the app and the database
// (private.weather_now, private.day_dawn) run it side by side in supabase/tests/scene-2464-weather-day.test.ts, so the two
// counts can't part. Invented rules; hours are counted from the clock's own start (6 is the first day's dawn on a day of 24).
import { readBetweenAdventures } from '../modules/expedition/betweenAdventures.ts';
import { timeUnits } from '../modules/expedition/clock.ts';
import { dawnAndDusk } from '../modules/expedition/dawnAndDusk.ts';
import { FALLBACK_MODES, modeById, readExploration } from '../modules/expedition/modes.ts';
import { townWeatherNow, weatherNow } from '../modules/expedition/procedure.ts';
import { nextDawnSettings } from './nextDawnCases.ts';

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
  /** The hour of dawn (#2421): the GM's own, with the one day that keeps another, or the pack's part of the day. */
  dawn?: number;
  first?: { day: number; dawn: number };
  packDawn?: number;
}
/** The same in a town with no expedition (#2421): `period` counts the clock's dawns, or the steps of another beat. */
export type TownWeatherCase = Omit<WeatherDayCase, 'left'>;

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
  { name: 'the GM’s own dawn at eight', left: 14, dawn: 8, at: [{ hour: 31, period: 0, began: 14 }, { hour: 32, period: 1, began: 32 }] },
  { name: 'a pack’s own dawn at four', left: 14, packDawn: 4, at: [{ hour: 27, period: 0, began: 14 }, { hour: 28, period: 1, began: 28 }] },
  { name: 'the GM’s own dawn wins over the pack’s', left: 14, packDawn: 4, dawn: 8, at: [{ hour: 31, period: 0, began: 14 }, { hour: 32, period: 1, began: 32 }] },
  { name: 'the hour changed after today’s dawn: today keeps its own', left: 14, dawn: 8, first: { day: 1, dawn: 6 }, at: [{ hour: 29, period: 0, began: 14 }, { hour: 30, period: 1, began: 30 }, { hour: 55, period: 1, began: 30 }, { hour: 56, period: 2, began: 56 }] },
];

export const TOWN_WEATHER_CASES: TownWeatherCase[] = [
  { name: 'once a day, from dawn to dawn', at: [{ hour: 0, period: 0, began: 0 }, { hour: 5, period: 0, began: 0 }, { hour: 6, period: 1, began: 6 }, { hour: 29, period: 1, began: 6 }, { hour: 30, period: 2, began: 30 }] },
  { name: 'several dawns in one step: the last one’s weather', at: [{ hour: 14, period: 1, began: 6 }, { hour: 86, period: 4, began: 78 }] },
  { name: 'the clock goes back over a dawn and forward again: the same steps', at: [{ hour: 31, period: 2, began: 30 }, { hour: 29, period: 1, began: 6 }, { hour: 31, period: 2, began: 30 }] },
  { name: 'the GM’s own dawn at eight', dawn: 8, at: [{ hour: 7, period: 0, began: 0 }, { hour: 8, period: 1, began: 8 }, { hour: 31, period: 1, began: 8 }, { hour: 32, period: 2, began: 32 }] },
  { name: 'a pack’s own dawn at four', packDawn: 4, at: [{ hour: 3, period: 0, began: 0 }, { hour: 4, period: 1, began: 4 }, { hour: 28, period: 2, began: 28 }] },
  { name: 'the hour changed after today’s dawn: today keeps its own', dawn: 8, first: { day: 1, dawn: 6 }, at: [{ hour: 30, period: 2, began: 30 }, { hour: 55, period: 2, began: 30 }, { hour: 56, period: 3, began: 56 }] },
  { name: 'a day of 20 hours: dawn is at its fifth', dayHours: 20, at: [{ hour: 4, period: 0, began: 0 }, { hour: 5, period: 1, began: 5 }, { hour: 25, period: 2, began: 25 }] },
  { name: 'rolled every two days: from the clock’s first dawn', rollEvery: { value: 2, unit: 'day' }, at: [{ hour: 5, period: 0, began: 0 }, { hour: 6, period: 1, began: 6 }, { hour: 53, period: 1, began: 6 }, { hour: 54, period: 2, began: 54 }] },
  { name: 'rolled every four hours: the steps before the first dawn count too', rollEvery: { value: 4, unit: 'hour' }, at: [{ hour: 1, period: 0, began: 0 }, { hour: 2, period: 1, began: 2 }, { hour: 6, period: 2, began: 6 }, { hour: 10, period: 3, began: 10 }, { hour: 30, period: 8, began: 30 }] },
];

const HOURS_OF = (packDawn: number) => ({ time: { startsAt: packDawn, parts: [{ id: 'dawn', name: 'Dawn', hours: 4 }, { id: 'light', name: 'Light', hours: 20 }] } });
/** The case's rules, as a pack writes them, and the campaign's settings of time. */
export const weatherDayRules = (c: TownWeatherCase): Record<string, unknown> => ({
  id: 'fell',
  name: 'Fell rules',
  exploration: {
    modes: [{ id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, checks: [], procedure: c.byStep ? [{ id: 'sky', name: 'The sky', kind: 'roll', icon: 'weather', tableId: 'fell-sky' }] : [] }],
  },
  ...(c.byStep ? {} : { weather: { tables: { any: 'fell-sky' }, ...(c.rollEvery ? { rollEvery: c.rollEvery } : {}) } }),
  ...(c.turnsPerHour ? { time: { turnsPerHour: c.turnsPerHour } } : {}),
  ...(c.packDawn === undefined ? {} : { betweenAdventures: HOURS_OF(c.packDawn) }),
});

/** What the app reads of a town's case, with the clock at `hour`. */
export function weatherDayTown(c: TownWeatherCase, hour: number) {
  const sets = [weatherDayRules(c)];
  const settings = nextDawnSettings(c);
  const units = timeUnits({ ...settings.time, turnsPerHour: c.turnsPerHour ?? null });
  return { rules: readExploration(sets), units, hours: dawnAndDusk(settings, readBetweenAdventures(sets).time, units), now: hour * HOUR };
}

/** The same on the case's expedition. */
export function weatherDayExpedition(c: WeatherDayCase, hour: number) {
  const here = weatherDayTown(c, hour);
  return { ...here, mode: modeById(here.rules.modes, 'trudge') ?? FALLBACK_MODES[0]!, startedAt: c.left * HOUR };
}

/** The weather step the app has due, in the shape of the case: on its expedition, or with none in a town. */
export function weatherDayDue(c: WeatherDayCase | TownWeatherCase, hour: number) {
  const now = 'left' in c ? weatherNow(weatherDayExpedition(c, hour)) : townWeatherNow(weatherDayTown(c, hour));
  return now && { period: now.period, began: now.startsAt / HOUR };
}
