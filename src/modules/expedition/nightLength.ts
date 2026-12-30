// What a night does to an effect, as a pack writes it (#2462; docs/07-content-packs.md, AS-T1 and Rest; Francis,
// 2026-12-29). A length of one rest says `night: "ends"` or `night: "stays"`; without it the book leaves the end open and
// the GM says it in the morning, beside the book's words (`text`). `{ value: 1, unit: "dawn" }` is until dawn, slept or
// not. The app reads the fields, never the end out of the words. Pure.
import { plainTrimmed } from '../library/linkMarks.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const oneOf = (duration: unknown, unit: RegExp): duration is Record<string, unknown> => isRecord(duration) && duration.value === 1 && typeof duration.unit === 'string' && unit.test(duration.unit.trim());

/** The unit of a status that ends at dawn. The database's trigger `until_dawn` finds the dawn by it. */
export const DAWN_UNIT = 'dawn';
export const UNTIL_DAWN = 'until dawn';

export interface NightEnd {
  /** Null: the book leaves it open. */
  night: 'ends' | 'stays' | null;
  /** The book's words on the end, its marks kept. */
  words: string | null;
}

/** The two fields, on a length or on a way of exploring's `rest` (for the condition of pressing on). */
export const nightEndOf = ({ night, text }: Record<string, unknown>): NightEnd => ({
  night: night === 'ends' || night === 'stays' ? night : null,
  words: typeof text === 'string' && text.trim() ? text.trim() : null,
});

/** What a night does to a length of one rest; null for any other length. */
export const restEnd = (duration: unknown): NightEnd | null => (oneOf(duration, /^rests?$/i) ? nightEndOf(duration) : null);

export const isUntilDawn = (duration: unknown): boolean => oneOf(duration, /^dawns?$/i);

/** A length of one dawn or one rest, short; null for any other length. */
export function nightLengthWords(duration: unknown): string | null {
  if (isUntilDawn(duration)) return UNTIL_DAWN;
  const end = restEnd(duration);
  return end && (end.night === 'stays' ? plainTrimmed(end.words) || 'until removed' : 'until a rest');
}
