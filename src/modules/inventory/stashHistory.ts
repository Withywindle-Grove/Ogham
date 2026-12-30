// When a log line happened, in the campaign's days (K14; docs/design/rulings/pack-rework-rulings-2026-11-11.md, pk-4):
// from the clock's own changes in the same log (campaign_clocks' `seconds`), else the event's date. The find card and a
// treasure's "Sent to Wren, turn 3." read it. (The history of the Party Stash that stood here went with its screen, #1887.)
import { readClock, type TimeUnits } from '../expedition/clock.ts';
import type { LogEvent } from '../../core/events.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** When: the campaign's day where the clock's changes say it, else the event's date; and whether that is today. */
export interface StashWhen {
  /** The campaign's day (from 1), or null when the campaign's clock never moved in what the reader can see. */
  day: number | null;
  /** The event's date (ISO), the fallback. */
  date: string;
  /** The same campaign day as now (or, without one, the same date). */
  today: boolean;
}

/**
 * The clock's seconds when an event happened: the latest clock change before it, else the first one after it (its
 * before), else now. Also the found treasure's "Sent to Wren, turn 3." (sf-8, `HoardSheet.tsx`).
 */
export function secondsAt(e: Pick<LogEvent, 'seq'>, clocks: readonly LogEvent[], now: number): number | null {
  const prior = [...clocks].reverse().find((c) => c.seq < e.seq && isRecord(c.after) && typeof c.after.seconds === 'number');
  if (prior) return prior.after!.seconds as number;
  const later = clocks.find((c) => c.seq > e.seq && isRecord(c.before) && typeof c.before.seconds === 'number');
  if (later) return later.before!.seconds as number;
  return clocks.length === 0 ? now : null;
}

/** The same day on the reader's own calendar (local time, not UTC's), so an event near midnight reads as they lived it. */
const sameLocalDay = (a: string, b: string) => new Date(a).toDateString() === new Date(b).toDateString();

/** When a log line happened: by the campaign's clock where it has one (`clock`: its seconds now), else by the date. */
export function whenAt(e: Pick<LogEvent, 'seq' | 'createdAt'>, clocks: readonly LogEvent[], ctx: { clock: { seconds: number; units: TimeUnits } | null; now: string }): StashWhen {
  const sameDate = sameLocalDay(e.createdAt, ctx.now);
  if (!ctx.clock) return { day: null, date: e.createdAt, today: sameDate };
  const seconds = secondsAt(e, clocks, ctx.clock.seconds);
  if (seconds === null) return { day: null, date: e.createdAt, today: sameDate };
  const day = readClock(seconds, ctx.clock.units).day;
  return { day, date: e.createdAt, today: day === readClock(ctx.clock.seconds, ctx.clock.units).day };
}

/**
 * "today", "day 2" (the Pack page's words, mockup pack/08); without a campaign day, the date in one form on every
 * device, the day then the month ("6 Nov", as the sheet's dates: `SheetParts`), on the reader's own calendar.
 */
export function whenWords(when: StashWhen): string {
  if (when.today) return 'today';
  if (when.day !== null) return `day ${when.day}`;
  return new Date(when.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
