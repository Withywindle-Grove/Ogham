// − and + on a typed hour, minute or day (Set the date, #2381; Rules for this campaign, #2509): one rule for both.

/** A tap on − or + of a box that can hold any text: from what it holds, else from 0. */
export const numberIn = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : 0);

/** An hour or a minute as the clock says it: 06. */
export const twoDigits = (n: number) => String(n).padStart(2, '0');

/** The next number round a clock's face: past the last comes 0. Minutes go five at a time, to a multiple of five. */
export function roundTheClock(text: string, by: 1 | -1, each: number, size: number): number {
  const now = numberIn(text);
  const next = by > 0 ? (Math.floor(now / each) + 1) * each : (Math.ceil(now / each) - 1) * each;
  if (next >= size) return 0;
  return next < 0 ? (Math.ceil(size / each) - 1) * each : next;
}
