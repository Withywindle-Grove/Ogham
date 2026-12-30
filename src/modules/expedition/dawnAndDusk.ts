// When dawn and dusk are (#2271; docs/specs/town.md, TWN1; twn-53), in seconds from midnight. Each by itself: the start of
// the pack's part of the day with the id "dawn" or "dusk"; else 06:00 or 18:00, a quarter and three quarters of the day.
// The GM's own two hours win over both; they live in the campaign's settings, under `dawnAndDusk`:
//   { dawn, dusk, first: { day, dawn, dusk } }
// `first`: the day on which the GM set the hours, or took them away, keeps an hour of its own where one was past already,
// so that new hours count from the next dawn or dusk. The database reads the same (private.dawn_and_dusk, in the migration
// …_town_2271_dawn.sql): src/testing/dawnAndDuskCases.ts holds the two to one table. The dawns of a room, of rest and of
// the lifestyle are the database's (private.town_dawn).
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import { dayPartsOf, type DayTime } from './betweenAdventures.ts';
import type { TimeUnits } from './clock.ts';
import { campaignRow } from './townPlay.ts';

export interface Hours {
  dawn: number;
  dusk: number;
}
/** `first`: the one day whose hours are its own. */
export interface DawnAndDusk extends Hours {
  first: (Hours & { day: number }) | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
/** Two hours of one day, dawn before dusk; null for anything else. */
const hoursIn = (v: unknown, units: TimeUnits): Hours | null => (isRecord(v) && isWhole(v.dawn) && isWhole(v.dusk) && v.dawn < v.dusk && v.dusk < units.day! ? { dawn: v.dawn, dusk: v.dusk } : null);

/** The setting's hours: the pack's parts of the day, else 06:00 and 18:00. */
export function settingHours(time: DayTime, units: TimeUnits): Hours {
  const day = units.day!;
  const partOf = (id: string) => {
    const part = time.kind === 'pack' ? dayPartsOf(time, units).find((p) => p.id === id) : undefined;
    return part ? Math.round(part.start) % day : null;
  };
  return { dawn: partOf('dawn') ?? day / 4, dusk: partOf('dusk') ?? (day * 3) / 4 };
}

/** The hours that count in a campaign. `settings`: the campaign's; `time`: readBetweenAdventures' own. */
export function dawnAndDusk(settings: Record<string, unknown> | null, time: DayTime, units: TimeUnits): DawnAndDusk {
  const told = isRecord(settings?.dawnAndDusk) ? settings.dawnAndDusk : {};
  const first = hoursIn(told.first, units);
  const day = isRecord(told.first) && isWhole(told.first.day) ? told.first.day : null;
  return { ...(hoursIn(told, units) ?? settingHours(time, units)), first: first && day !== null ? { day, ...first } : null };
}

/** The hours of one day of the clock, counted from 0. */
export const hoursOn = (day: number, hours: DawnAndDusk): Hours => (hours.first?.day === day ? hours.first : hours);

/** Each dawn and dusk after `from`, up to and with `to`, in order. */
export function dawnsAndDusks(from: number, to: number, hours: DawnAndDusk, units: TimeUnits): { at: number; what: 'dawn' | 'dusk' }[] {
  const day = units.day!;
  const passed: { at: number; what: 'dawn' | 'dusk' }[] = [];
  for (let d = Math.floor(from / day); d <= Math.floor(to / day); d++) {
    const on = hoursOn(d, hours);
    passed.push({ at: d * day + on.dawn, what: 'dawn' }, { at: d * day + on.dusk, what: 'dusk' });
  }
  return passed.filter(({ at }) => at > from && at <= to).sort((a, b) => a.at - b.at || (a.what < b.what ? -1 : 1));
}

/** The first dawn, or dusk, after a time on the clock. */
export const nextDawnOrDusk = (after: number, what: 'dawn' | 'dusk', hours: DawnAndDusk, units: TimeUnits): number =>
  dawnsAndDusks(after, after + 2 * units.day!, hours, units).find((passed) => passed.what === what)!.at;

/** The four times of day that Advance time goes to in a town (#2276). */
export type TimeOfDay = 'midday' | 'dusk' | 'midnight' | 'dawn';

/** When each of the four comes next after a time on the clock, the first to come first. */
export function timesOfDayAfter(after: number, hours: DawnAndDusk, units: TimeUnits): { what: TimeOfDay; at: number }[] {
  const day = units.day!;
  const midnight = (Math.floor(after / day) + 1) * day;
  const noon = midnight - day + Math.floor(day / 2);
  const next: { what: TimeOfDay; at: number }[] = [
    { what: 'midday', at: noon > after ? noon : noon + day },
    { what: 'dusk', at: nextDawnOrDusk(after, 'dusk', hours, units) },
    { what: 'midnight', at: midnight },
    { what: 'dawn', at: nextDawnOrDusk(after, 'dawn', hours, units) },
  ];
  return next.sort((a, b) => a.at - b.at);
}

/**
 * What the settings keep once the GM sets these hours at `now`, or takes them away (`own` null); undefined: nothing. An
 * hour of today that is past, by the old hours or the new, stays as it was today. As private.dawn_and_dusk_set does it.
 */
export function hoursToKeep(own: Hours | null, now: number, settings: Record<string, unknown> | null, time: DayTime, units: TimeUnits): Record<string, unknown> | undefined {
  const today = Math.floor(now / units.day!);
  const since = now % units.day!;
  const was = hoursOn(today, dawnAndDusk(settings, time, units));
  const next = own ?? settingHours(time, units);
  const keep = (old: number, fresh: number) => (Math.min(old, fresh) <= since ? old : fresh);
  const mixed = { dawn: keep(was.dawn, next.dawn), dusk: keep(was.dusk, next.dusk) };
  // The two mixed can stand in the wrong order: today keeps both as they were.
  const first = mixed.dawn < mixed.dusk ? mixed : { dawn: was.dawn, dusk: was.dusk };
  const same = first.dawn === next.dawn && first.dusk === next.dusk;
  return own || !same ? { ...(own ? { dawn: own.dawn, dusk: own.dusk } : {}), ...(same ? {} : { first: { day: today, ...first } }) } : undefined;
}

const hoursSentence: LogSentence = ({ events }, { by }) => {
  const told = (events.find((e) => e.targetTable === 'campaigns')?.after?.settings as Record<string, unknown> | undefined)?.dawnAndDusk;
  return by(isRecord(told) && 'dawn' in told ? 'set the hours of dawn and dusk' : "set dawn and dusk back to the setting's hours");
};

/** The GM's own hours of dawn and dusk, in seconds from midnight; null takes them away. They count from the next dawn or dusk. */
export const setDawnAndDusk = defineCommand({
  name: 'time.setDawnAndDusk',
  describe: hoursSentence,
  undo: [],
  log: 'simple',
  target: ({ campaignId }: { campaignId: string; hours: Hours | null }) => ({ campaignId }),
  allowed: (user, { campaignId }) => isGm(user, campaignId),
  wrote: (input) => campaignRow(input),
  run: async (db, _user, { campaignId, hours }): Promise<CommandResult<null>> => {
    const { error } = await db.rpc('set_dawn_and_dusk', { campaign: campaignId, dawn: hours?.dawn ?? null, dusk: hours?.dusk ?? null });
    return error ? fromError(error) : ok(null);
  },
});
