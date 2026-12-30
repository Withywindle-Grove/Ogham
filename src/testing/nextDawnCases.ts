// The one list of cases for the first dawn after a moment (#2462): the app's `nextDawn` runs it in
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
}

export const NEXT_DAWN_CASES: NextDawnCase[] = [
  { name: 'before the clock’s first dawn', at: 0, ends: 6 },
  { name: 'an hour before dawn', at: 5, ends: 6 },
  { name: 'at dawn itself: a whole day', at: 6, ends: 30 },
  { name: 'in the evening', at: 21, ends: 30 },
  { name: 'after midnight', at: 25, ends: 30 },
  { name: 'days later', at: 80, ends: 102 },
  { name: 'a day of 20 hours: dawn is at its fifth', at: 14, ends: 25, dayHours: 20 },
];
