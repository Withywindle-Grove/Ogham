// One table of cases for the hours of dawn and dusk (#2271; twn-53): dawnAndDusk.test.ts holds the app to it, and
// supabase/tests/town-2271-dawn.test.ts holds private.dawn_and_dusk, private.next_dawn_or_dusk and
// public.set_dawn_and_dusk to it. Every rules set is invented.
const HOUR = 3600;
export const DAY = 24 * HOUR;

export interface HoursCase {
  says: string;
  /** `betweenAdventures.time` of the rules sets, the top one last. */
  time?: readonly unknown[];
  /** The campaign's own choices of the pack's options. */
  choices?: Record<string, string>;
  /** `settings.dawnAndDusk`. */
  settings?: unknown;
  /** `settings.time`, where it is not the usual. */
  lengths?: { dayHours?: number; turnMinutes?: number };
  turnsPerHour?: number;
  now?: number;
  dawn: number;
  dusk: number;
  /** The first dawn and dusk after `now`. */
  next: readonly [number, number];
}

const parts = (...list: readonly [string, number][]) => ({ startsAt: 4, parts: list.map(([id, hours]) => ({ id, name: id, hours })) });
const NAMED = parts(['dawn', 4], ['day', 8], ['dusk', 4], ['night', 8]);

export const HOURS_CASES: readonly HoursCase[] = [
  { says: 'nothing says when: 06:00 and 18:00', dawn: 6 * HOUR, dusk: 18 * HOUR, next: [6 * HOUR, 18 * HOUR] },
  { says: 'the start of the parts named dawn and dusk', time: [NAMED], dawn: 4 * HOUR, dusk: 16 * HOUR, next: [4 * HOUR, 16 * HOUR] },
  { says: 'parts of other names say nothing', time: [parts(['glim', 12], ['hush', 12])], dawn: 6 * HOUR, dusk: 18 * HOUR, next: [6 * HOUR, 18 * HOUR] },
  { says: 'each hour by itself: a pack with a dawn and no dusk', time: [parts(['dawn', 12], ['night', 12])], dawn: 4 * HOUR, dusk: 18 * HOUR, next: [4 * HOUR, 18 * HOUR] },
  { says: 'a part that starts after midnight gives an hour of the day', time: [parts(['night', 22], ['dawn', 2])], dawn: 2 * HOUR, dusk: 18 * HOUR, next: [2 * HOUR, 18 * HOUR] },
  { says: 'the top rules set that gives a time counts', time: [parts(['dawn', 20], ['dusk', 4]), NAMED, undefined], dawn: 4 * HOUR, dusk: 16 * HOUR, next: [4 * HOUR, 16 * HOUR] },
  { says: 'a time behind an option that is off', time: [{ ...NAMED, option: 'fen-days' }], dawn: 6 * HOUR, dusk: 18 * HOUR, next: [6 * HOUR, 18 * HOUR] },
  { says: 'a time behind an option that is on', time: [{ ...NAMED, option: 'fen-days' }], choices: { 'fen-days': 'on' }, dawn: 4 * HOUR, dusk: 16 * HOUR, next: [4 * HOUR, 16 * HOUR] },
  { says: "the GM's own two win over the pack's parts", time: [NAMED], settings: { dawn: 5 * HOUR + 1800, dusk: 20 * HOUR }, dawn: 5 * HOUR + 1800, dusk: 20 * HOUR, next: [5 * HOUR + 1800, 20 * HOUR] },
  { says: 'one hour alone, or two in the wrong order, is none', settings: { dawn: 20 * HOUR, dusk: 5 * HOUR }, dawn: 6 * HOUR, dusk: 18 * HOUR, next: [6 * HOUR, 18 * HOUR] },
  { says: 'an hour past the day is none', settings: { dawn: 5 * HOUR, dusk: 24 * HOUR }, dawn: 6 * HOUR, dusk: 18 * HOUR, next: [6 * HOUR, 18 * HOUR] },
  { says: 'exactly on dawn, the next one is tomorrow', now: 6 * HOUR, dawn: 6 * HOUR, dusk: 18 * HOUR, next: [DAY + 6 * HOUR, 18 * HOUR] },
  { says: 'after dusk, both are tomorrow', now: 3 * DAY + 19 * HOUR, dawn: 6 * HOUR, dusk: 18 * HOUR, next: [4 * DAY + 6 * HOUR, 4 * DAY + 18 * HOUR] },
  { says: 'a day of 20 hours: a quarter and three quarters of it', lengths: { dayHours: 20 }, now: 16 * HOUR, dawn: 5 * HOUR, dusk: 15 * HOUR, next: [25 * HOUR, 35 * HOUR] },
  { says: "parts are told in the setting's own hours", lengths: { turnMinutes: 10 }, turnsPerHour: 3, time: [NAMED], dawn: 4 * 1800, dusk: 16 * 1800, next: [4 * 1800, 16 * 1800] },
  {
    says: 'the day on which the hours were set keeps its own',
    settings: { dawn: 5 * HOUR, dusk: 20 * HOUR, first: { day: 2, dawn: 6 * HOUR, dusk: 20 * HOUR } },
    now: 2 * DAY, dawn: 5 * HOUR, dusk: 20 * HOUR, next: [2 * DAY + 6 * HOUR, 2 * DAY + 20 * HOUR],
  },
  {
    says: 'and the day after it does not',
    settings: { dawn: 5 * HOUR, dusk: 20 * HOUR, first: { day: 2, dawn: 6 * HOUR, dusk: 20 * HOUR } },
    now: 2 * DAY + 6 * HOUR, dawn: 5 * HOUR, dusk: 20 * HOUR, next: [3 * DAY + 5 * HOUR, 2 * DAY + 20 * HOUR],
  },
];

export interface KeepCase {
  says: string;
  settings?: unknown;
  /** The hours that the GM sets; null takes them away. */
  own: { dawn: number; dusk: number } | null;
  now: number;
  /** What the settings keep; null: nothing. */
  kept: unknown;
}
const OWN = { dawn: 5 * HOUR, dusk: 20 * HOUR };
export const KEEP_CASES: readonly KeepCase[] = [
  { says: 'before both hours, nothing of today is past', own: OWN, now: 2 * DAY + HOUR, kept: OWN },
  { says: 'dawn is past by the new hour: today keeps the old one', own: OWN, now: 2 * DAY + 5 * HOUR + 60, kept: { ...OWN, first: { day: 2, dawn: 6 * HOUR, dusk: 20 * HOUR } } },
  { says: 'dawn is past by both: today keeps the old one', own: OWN, now: 2 * DAY + 12 * HOUR, kept: { ...OWN, first: { day: 2, dawn: 6 * HOUR, dusk: 20 * HOUR } } },
  { says: 'dusk is past by the old hour: it does not come twice', own: OWN, now: 2 * DAY + 19 * HOUR, kept: { ...OWN, first: { day: 2, dawn: 6 * HOUR, dusk: 18 * HOUR } } },
  { says: "taken away before the day's first hour: nothing is kept", settings: OWN, own: null, now: DAY + HOUR, kept: null },
  { says: 'taken away in the day: today keeps the hour that is past', settings: OWN, own: null, now: DAY + 12 * HOUR, kept: { first: { day: 1, dawn: 5 * HOUR, dusk: 18 * HOUR } } },
  { says: 'set again on the same day: the hour that counted today stays', settings: { ...OWN, first: { day: 2, dawn: 6 * HOUR, dusk: 20 * HOUR } }, own: { dawn: 4 * HOUR, dusk: 21 * HOUR }, now: 2 * DAY + 12 * HOUR, kept: { dawn: 4 * HOUR, dusk: 21 * HOUR, first: { day: 2, dawn: 6 * HOUR, dusk: 21 * HOUR } } },
  { says: 'the two mixed would stand in the wrong order: today keeps both old ones', own: { dawn: HOUR, dusk: 4 * HOUR }, now: 2 * DAY + 5 * HOUR, kept: { dawn: HOUR, dusk: 4 * HOUR, first: { day: 2, dawn: 6 * HOUR, dusk: 18 * HOUR } } },
];
