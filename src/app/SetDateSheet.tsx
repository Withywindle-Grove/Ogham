// Set the date (S10; docs/06, Calendar start): the GM's one sheet for when the campaign starts, opened by the header's date
// and by the first Scene's "When?". Its checks are Calendar start's own (CalendarStart.tsx).
import { useState, type ReactNode } from 'react';
import type { CalendarMonth, CalendarStart } from '../modules/expedition/clock.ts';
import type { StartTime } from '../modules/expedition/play.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { PersonRow, PersonRows } from '../ui/PersonRows.tsx';
import { SmallName } from '../ui/SmallName.tsx';
import { TypedStepper } from '../ui/Stepper.tsx';
import { checkStart, checkStartTime } from './CalendarStart.tsx';
import './SceneTime.css';

const DATE = ['Day', 'Month'] as const;
const TIME = ['Hour', 'Minute'] as const;

/** A tap on − or + of a box that can hold any text: from what it holds, else from 0. */
const numberIn = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : 0);

/** An hour or a minute as the clock says it: 06. */
const twoDigits = (n: number) => String(n).padStart(2, '0');

/** The next number round a clock's face: past the last comes 0. Minutes go five at a time, to a multiple of five. */
function roundTheClock(text: string, by: 1 | -1, each: number, size: number): number {
  const now = numberIn(text);
  const next = by > 0 ? (Math.floor(now / each) + 1) * each : (Math.ceil(now / each) - 1) * each;
  if (next >= size) return 0;
  return next < 0 ? (Math.ceil(size / each) - 1) * each : next;
}

/** A pair of controls side by side, one under the other on the narrowest phone: the day and its month, the hour and its minute. */
function DatePair({ names, first = false, children }: { names: readonly [string, string]; /** Its names stand on the ✕'s line (`DateNames`). */ first?: boolean; children: readonly [ReactNode, ReactNode] }) {
  return (
    <div className={`set-date__pair${first ? ' set-date__pair--first' : ''}`}>
      {names.map((name, i) => (
        <div key={name} className="set-date__field">
          <SmallName>{name}</SmallName>
          {children[i]}
        </div>
      ))}
    </div>
  );
}

/** The first pair's names, on the ✕'s line, over their controls. */
function DateNames({ names }: { names: readonly [string, string] }) {
  return (
    <div className="set-date__pair set-date__names">
      {names.map((name) => (
        <SmallName key={name}>{name}</SmallName>
      ))}
    </div>
  );
}

/**
 * Set the date (S10; st-3; page 16, T6; in the standard look since #2381): one sheet for the day, the month and the
 * hour play starts, asking only what isn't known (mc-24). It has no title, which would repeat what was tapped: the
 * first pair's small names stand on the ✕'s line. The day, the hour and the minute are typed or stepped; the hour and the
 * minute go round, and a day at its month's end says why. The month is a tile that opens the calendar's months in order
 * (a tap picks one). The time is asked only while the clock hasn't moved (once it has, it changes through Advance time).
 * Today's options are kept: a pack's default start prefills it; a day past the month's last names one of its extra days.
 */
export function SetDateSheet({
  months,
  start,
  time,
  hoursInDay,
  minutesInHour,
  onSave,
  onClose,
}: {
  months: readonly CalendarMonth[];
  /** Whether the date is asked, and what it starts at (what it's set to, the pack's default, or null for the year's first day). */
  start: { ask: false } | { ask: true; from: CalendarStart | null };
  /** The start time to ask (the saved one, or the default); null when it isn't asked (the clock has moved). */
  time: StartTime | null;
  hoursInDay: number;
  minutesInHour: number;
  /** Resolves true when saved; the sheet then closes. */
  onSave: (next: { date: CalendarStart | null; time: StartTime | null }) => Promise<boolean>;
  onClose: () => void;
}) {
  const asksDate = start.ask && months.length > 0;
  const from = start.ask ? start.from : null;
  const [month, setMonth] = useState(from?.month ?? 1);
  const [day, setDay] = useState(String(from?.day ?? 1));
  const [hour, setHour] = useState(twoDigits(time?.hour ?? 0));
  const [minute, setMinute] = useState(twoDigits(time?.minute ?? 0));
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const blocked = useBlockedSheet();
  const chosen = months[month - 1];
  const monthName = chosen?.name ?? `Month ${month}`;
  const ask = asksDate ? 'Set the date' : 'Set the time';

  function stepDay(by: 1 | -1) {
    const next = numberIn(day) + by;
    // A day already past the month's last (an extra day, or the month changed under it) can always come back down.
    if (chosen && (next < 1 || (by > 0 && next > chosen.days))) return blocked.explain(`${chosen.name} has days 1 to ${chosen.days}`, '', tappedButton());
    setDay(String(next));
  }

  async function save() {
    const date = asksDate ? checkStart(months, month, day) : null;
    if (date && 'problem' in date) return setProblem(date.problem);
    const at = time ? checkStartTime(hour, minute, hoursInDay, minutesInHour) : null;
    if (at && 'problem' in at) return setProblem(at.problem);
    setProblem(null);
    if (await onSave({ date, time: at })) onClose();
  }

  return (
    <SheetScope.Provider value>
      <Dialog label={ask} firstRow={<DateNames names={asksDate ? DATE : TIME} />} onClose={onClose}>
        <div className="set-date">
          {asksDate && (
            <DatePair names={DATE} first>
              {[
                <TypedStepper key="day" label="Day" value={day} onChange={setDay} onStep={stepDay} />,
                <button key="month" type="button" className="set-date__month tile-surface" aria-label={`Month: ${monthName}. Change`} onClick={() => setPicking(true)}>
                  <span className="set-date__month-name">{monthName}</span>
                  <Icon name="chevron" size={20} />
                </button>,
              ]}
            </DatePair>
          )}
          {time && (
            <DatePair names={TIME} first={!asksDate}>
              {[
                <TypedStepper key="hour" label="Hour" value={hour} onChange={setHour} onStep={(by) => setHour(twoDigits(roundTheClock(hour, by, 1, hoursInDay)))} />,
                <TypedStepper key="minute" label="Minute" value={minute} onChange={setMinute} onStep={(by) => setMinute(twoDigits(roundTheClock(minute, by, minutesInHour > 5 ? 5 : 1, minutesInHour)))} />,
              ]}
            </DatePair>
          )}
        </div>
        {problem && <ErrorLine>{problem}</ErrorLine>}
        <div className="dialog__actions">
          <button type="button" className="button-primary" onClick={() => void save()}>
            <Icon name="calendar" size={20} />
            {ask}
          </button>
        </div>
        {blocked.sheet}
        {picking && (
          <Dialog label="Month" firstRow={<p><SmallName>Month</SmallName></p>} onClose={() => setPicking(false)}>
            {/* The calendar's months in order; a tap picks one and closes (st-3). A long calendar scrolls. */}
            <PersonRows label="Months">
              {months.map((m, i) => (
                <PersonRow
                  key={`${i}-${m.name}`}
                  name={m.name}
                  {...(m.season ? { line: m.season } : {})}
                  checked={month === i + 1}
                  onPick={() => {
                    setMonth(i + 1);
                    setPicking(false);
                  }}
                />
              ))}
            </PersonRows>
          </Dialog>
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}
