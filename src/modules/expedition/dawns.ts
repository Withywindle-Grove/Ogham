// The dawns and dusks of the clock (#2271, #2421; twn-53, twn-73), from the hours that count in a campaign (dawnAndDusk.ts
// reads them). One hour of dawn for all: a room, rest, the weather's day and an effect "until dawn". The database's:
// private.next_dawn_or_dusk and private.next_dawn. Pure.
import type { TimeUnits } from './clock.ts';

export interface Hours {
  dawn: number;
  dusk: number;
}
/** `first`: the one day whose hours are its own. */
export interface DawnAndDusk extends Hours {
  first: (Hours & { day: number }) | null;
}

/** 06:00 and 18:00 on a day of 24 hours: what counts where nobody says when dawn is. */
export const plainHours = (units: TimeUnits): DawnAndDusk => ({ dawn: units.day! / 4, dusk: (units.day! * 3) / 4, first: null });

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

/** The first dawn after a time on the clock. The database's: private.next_dawn. */
export const nextDawn = (after: number, hours: DawnAndDusk, units: TimeUnits): number => nextDawnOrDusk(after, 'dawn', hours, units);

/** The day from dawn to dawn that holds a time on the clock; `dawns`: how many dawns have passed by then. The first starts with the clock. */
export function dayFromDawn(at: number, hours: DawnAndDusk, units: TimeUnits): { dawns: number; from: number; until: number } {
  const day = units.day!;
  const until = nextDawn(at, hours, units);
  // Each day has one dawn, so the day of the next one is the count of those that have passed.
  const dawns = Math.floor(until / day);
  return { dawns, from: dawns > 0 ? nextDawn((dawns - 1) * day - 1, hours, units) : 0, until };
}
