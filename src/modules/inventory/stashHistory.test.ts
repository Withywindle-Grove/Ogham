// When a log line happened, in the campaign's days (K14, pk-4), read from the log. Invented names: a bundle of reeds,
// the Reed rules' clock.
import { describe, expect, it } from 'vitest';
import type { LogEvent } from '../../core/events.ts';
import type { TimeUnits } from '../expedition/clock.ts';
import { whenAt, whenWords } from './stashHistory.ts';

/** A day of 24 hours, an hour of 3600 seconds, a turn of 600. */
const units: TimeUnits = { round: 10, turn: 600, hour: 3600, day: 86400 } as TimeUnits;
const DAY = 86400;

let seq = 0;
/** One log event on an inventory line (or another table), in order. */
const ev = (part: Partial<LogEvent> & { targetId: string | null }): LogEvent => {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type: 'inventory.move',
    level: 'simple',
    actorUserId: 'user-ash',
    targetTable: 'inventory_lines',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: null,
    createdAt: '2026-11-14T10:00:00.000Z',
    ...part,
  };
};
/** The clock moved to `seconds` (from `from`). */
const clock = (from: number, to: number): LogEvent => ev({ targetTable: 'campaign_clocks', targetId: 'clock-1', type: 'time.advance', before: { seconds: from }, after: { seconds: to } });
/** The reader's now: the clock on its third day, on 14 November. */
const now = { clock: { seconds: 2 * DAY + 100, units }, now: '2026-11-14T12:00:00.000Z' };

describe('when: "today" and "day N"', () => {
  // Purpose: "when" is the campaign's day from the clock's changes in the log: a put-in on day 2, the clock now on day
  // 3, reads "day 2"; one on the clock's current day reads "today".
  it('reads "day 2" and "today" from the clock in the log', () => {
    seq = 0;
    const toDay2 = clock(0, DAY + 600);
    const reeds = ev({ targetId: 'line-reeds' });
    const toDay3 = clock(DAY + 600, 2 * DAY + 100);
    const ewer = ev({ targetId: 'line-ewer' });
    expect(whenWords(whenAt(reeds, [toDay2, toDay3], now))).toBe('day 2');
    expect(whenWords(whenAt(ewer, [toDay2, toDay3], now))).toBe('today');
  });

  // Purpose: before the clock's first change in the log, the day is the clock's reading before that change.
  it('reads the day before the first clock change from that change', () => {
    seq = 0;
    const reeds = ev({ targetId: 'line-reeds' });
    expect(whenWords(whenAt(reeds, [clock(0, 2 * DAY + 100)], now))).toBe('day 1');
  });

  // Purpose: without a clock, "when" is the event's date: "today" on the same date, else the date.
  it('falls back to the date without a clock', () => {
    seq = 0;
    const sameDay = ev({ targetId: 'line-a', createdAt: '2026-11-14T08:00:00.000Z' });
    const earlier = ev({ targetId: 'line-b', createdAt: '2026-11-02T08:00:00.000Z' });
    const noClock = { ...now, clock: null };
    expect(whenWords(whenAt(sameDay, [], noClock))).toBe('today');
    expect(whenAt(earlier, [], noClock)).toMatchObject({ day: null, today: false });
    expect(whenWords(whenAt(earlier, [], noClock))).not.toMatch(/today|day/);
  });

  // Purpose: the date fallback reads the same on every device, the day then the month ("2 Nov"), whatever the device's
  // language. (Midday, so the reader's own calendar day is the 2nd in any time zone the table plays in.)
  it('gives the date in one form, the day then the month', () => {
    expect(whenWords({ day: null, date: '2026-11-02T12:00:00.000Z', today: false })).toBe('2 Nov');
  });
});
