// The one list of cases for the first dawn after a moment (#2462, #2421): the app's `nextDawn` runs it in
// src/modules/expedition/nightLength.test.ts, and the database's trigger `until_dawn` in
// src/testing/scenarios/endsOrStays.scenario.ts, so an effect "until dawn" ends at the same second for both. Hours are
// counted from the clock's own start.
export interface NextDawnCase {
  name: string;
  /** The hour an effect "until dawn" is put on, and the hour it ends. */
  at: number;
  ends: number;
  /** Hours in the campaign's day; absent: 24. */
  dayHours?: number;
  /** The GM's own hour of dawn (dusk is ten hours on), and the one day that keeps another; absent: the setting's. */
  dawn?: number;
  first?: { day: number; dawn: number };
}

export const NEXT_DAWN_CASES: NextDawnCase[] = [
  { name: 'before the clock’s first dawn', at: 0, ends: 6 },
  { name: 'an hour before dawn', at: 5, ends: 6 },
  { name: 'at dawn itself: a whole day', at: 6, ends: 30 },
  { name: 'in the evening', at: 21, ends: 30 },
  { name: 'after midnight', at: 25, ends: 30 },
  { name: 'days later', at: 80, ends: 102 },
  { name: 'a day of 20 hours: dawn is at its fifth', at: 14, ends: 25, dayHours: 20 },
  { name: 'the GM’s own dawn at eight: seven o’clock is still the night', at: 31, ends: 32, dawn: 8 },
  { name: 'the GM’s own dawn at eight, at that dawn', at: 32, ends: 56, dawn: 8 },
  { name: 'a day that keeps the dawn it had, before the new hour counts', at: 29, ends: 30, dawn: 8, first: { day: 1, dawn: 6 } },
  { name: 'the dawn after that day’s: the new hour', at: 31, ends: 56, dawn: 8, first: { day: 1, dawn: 6 } },
];

const seconds = (dawn: number) => ({ dawn: dawn * 3600, dusk: (dawn + 10) * 3600 });
/** The case's settings of the campaign, as set_dawn_and_dusk and the length of the day are kept there. */
export const nextDawnSettings = ({ dayHours, dawn, first }: Pick<NextDawnCase, 'dayHours' | 'dawn' | 'first'>) => ({
  time: { roundSeconds: 6, turnMinutes: 10, dayHours: dayHours ?? 24 },
  ...(dawn === undefined ? {} : { dawnAndDusk: { ...seconds(dawn), ...(first ? { first: { day: first.day, ...seconds(first.dawn) } } : {}) } }),
});
