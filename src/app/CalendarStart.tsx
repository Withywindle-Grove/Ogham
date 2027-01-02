// The calendar start (ruled 2026-10-29; docs/04 calendarStart, 05 "Seasons, weather and the calendar", 06 Time
// line). Until it's set, the time strip reads "Day N" with a quiet Set date › for the GM; nothing blocks.
//   * CalendarStartForm: the month and the day the campaign's clock starts on. Calendar start in Rules
//     for this campaign; on Scene the date is set in SetDateSheet.tsx. A pack's `calendar.defaultStart` prefills it.
//   * StartTimeHeading and StartTimeForm: the first day's start time (B13), there too; both forms in the standard look
//     (#2509, CalendarStart.css).
//   * WhichSeason: the first step that needs the season asks "Which season?" with one chip per season; a tap makes
//     the day the advance lands on that season's first day (today, outside an advance), the start worked back from
//     the clock (ruled 2026-10-30; editable later). "Not
//     now" goes on without one, and holds on every GM device until the next session (ruled 2026-10-30).
import { useId, useState } from 'react';
import type { CalendarMonth, CalendarStart } from '../modules/expedition/clock.ts';
import type { StartTime } from '../modules/expedition/play.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { Chip, InfoButton } from '../ui/parts.tsx';
import { TypedStepper } from '../ui/Stepper.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { numberIn, roundTheClock, twoDigits } from './clockSteps.ts';
import './SceneTime.css';
import './CalendarStart.css';

/**
 * "14 Reedmonth": a start date in words (the month's name; "Month 3" if the calendar has no such month). A day past
 * the month's last is one of its extra days: "Lanternsday, after Reedmonth".
 */
export function startWords(months: readonly CalendarMonth[], start: CalendarStart): string {
  const month = months[start.month - 1];
  const extra = month && start.day > month.days ? month.extraDays[start.day - month.days - 1] : undefined;
  if (month && extra) return `${extra.name}, after ${month.name}`;
  return `${start.day} ${month?.name ?? `Month ${start.month}`}`;
}

/** The time step's how-to words, behind their ⓘ (#1133 R4-6, R4-7, R4-8, Francis 2026-12-19). */
export const START_WORDS = {
  season: 'This step reads the season. Pick it, and today becomes its first day; change the date later in Rules for this campaign.',
  moved: 'The clock has moved since, so this only shows. To change the time, use Advance time on Scene.',
  notMoved: "The time the adventure's first day starts. The clock hasn't moved yet, so setting it puts the clock there.",
} as const;

/** The start's day checked against its month: the start, or what's wrong in words. */
export function checkStart(months: readonly CalendarMonth[], month: number, dayText: string): CalendarStart | { problem: string } {
  const chosen = months[month - 1];
  const d = /^\d{1,3}$/.test(dayText.trim()) ? Number(dayText.trim()) : 0;
  if (!chosen) return { problem: 'Pick a month.' };
  // A day past the month's last names one of its extra days ("Which season?" can start on one), so a start it set
  // saves again unchanged.
  if (d < 1 || d > chosen.days + chosen.extraDays.length) return { problem: `${chosen.name} has days 1 to ${chosen.days}.` };
  return { month, day: d };
}

/** The first day's start time checked against the campaign's day and hour: the time, or what's wrong in words. */
export function checkStartTime(hourText: string, minuteText: string, hoursInDay: number, minutesInHour: number): StartTime | { problem: string } {
  const whole = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : null);
  const h = whole(hourText);
  const m = whole(minuteText);
  if (h === null || h >= hoursInDay) return { problem: `The hour is a whole number from 0 to ${hoursInDay - 1}.` };
  if (m === null || m >= minutesInHour) return { problem: `The minute is a whole number from 0 to ${minutesInHour - 1}.` };
  return { hour: h, minute: m };
}

export function CalendarStartForm({
  months,
  start,
  onSave,
}: {
  months: readonly CalendarMonth[];
  /** What it's set to now, or the pack's default; the first day of the year when neither says. */
  start: CalendarStart | null;
  onSave: (start: CalendarStart) => void;
}) {
  const monthId = useId();
  const dayId = useId();
  const [month, setMonth] = useState(String(start?.month ?? 1));
  const [day, setDay] = useState(String(start?.day ?? 1));
  const [problem, setProblem] = useState<string | null>(null);
  const blocked = useBlockedSheet();
  const chosen = months[Number(month) - 1];
  // As Set the date's (SetDateSheet.tsx): a day past the month's last can always come back down.
  const stepDay = (by: 1 | -1) => {
    const next = numberIn(day) + by;
    if (chosen && (next < 1 || (by > 0 && next > chosen.days))) return blocked.explain(`${chosen.name} has days 1 to ${chosen.days}`, '', tappedButton());
    setDay(String(next));
  };
  return (
    <div className="start-line">
      <label className="start-line__month" htmlFor={monthId}>
        <span className="start-line__name">Month</span>
        <select id={monthId} className="field__input" value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m, i) => (
            <option key={`${i}-${m.name}`} value={String(i + 1)}>
              {m.season ? `${m.name} (${m.season})` : m.name}
            </option>
          ))}
        </select>
      </label>
      <SteppedNumber id={dayId} name="Day" value={day} onChange={setDay} onStep={stepDay} />
      <button
        type="button"
        className="button-secondary start-line__set"
        onClick={() => {
          const checked = checkStart(months, Number(month), day);
          if ('problem' in checked) return setProblem(checked.problem);
          setProblem(null);
          onSave(checked);
        }}
      >
        Set the date
      </button>
      {problem && <ErrorLine>{problem}</ErrorLine>}
      {blocked.sheet}
    </div>
  );
}

/** A number a person sets (std-20): its word in bold, then − and + with the number between them, typed too. */
export function SteppedNumber({ id, name, label = name, value, onChange, onStep }: { id: string; name: string; /** The box's own name for a screen reader, where two have one word ("Dawn: hour"). */ label?: string; value: string; onChange: (text: string) => void; onStep: (by: 1 | -1) => void }) {
  return (
    <div className="start-line__number">
      <label className="start-line__name" htmlFor={id}>
        {name}
      </label>
      <TypedStepper id={id} label={label} value={value} onChange={onChange} onStep={onStep} />
    </div>
  );
}

/** "Which season?": one chip per season of the calendar; Not now goes on without one (nothing blocks). */
export function WhichSeason({
  seasons,
  nameOf,
  onPick,
  onNotNow,
  onCancel,
}: {
  seasons: readonly string[];
  /** A season's name (the rules set's, else its id). */
  nameOf: (season: string) => string;
  onPick: (season: string) => void;
  onNotNow: () => void;
  /** Closed without an answer: nothing happens (the step isn't taken). */
  onCancel: () => void;
}) {
  const [about, setAbout] = useState(false);
  return (
    // #1133 R4-6 (Francis, 2026-12-19): what picking does went behind an ⓘ, after the title's words (#2456).
    <Dialog label="Which season?" onClose={onCancel} titleInfo={<InfoButton label="Which season?" said="About picking the season" onOpen={() => setAbout(true)} />}>
      {about && (
        <Dialog label="Which season?" onClose={() => setAbout(false)}>
          <p className="reading">{START_WORDS.season}</p>
        </Dialog>
      )}
      <div className="calendar-start__seasons" role="group" aria-label="Seasons">
        {seasons.map((season) => (
          <Chip key={season} onClick={() => onPick(season)}>
            {nameOf(season)}
          </Chip>
        ))}
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-secondary button-secondary--small" onClick={onNotNow}>
          Not now
        </button>
      </div>
    </Dialog>
  );
}

/**
 * "Start time" over its form; its how-to behind the ⓘ after the words (#1133 R4-7, R4-8; std-21, #2456). `moved`: whether
 * the clock has moved; null while that is not known, with no ⓘ then.
 */
export function StartTimeHeading({ moved }: { moved: boolean | null }) {
  const [about, setAbout] = useState(false);
  return (
    <div className="start-line__heading">
      <WithInfo info={moved !== null && <InfoButton label="Start time" onOpen={() => setAbout(true)} />}>Start time</WithInfo>
      {about && (
        <Dialog label="Start time" onClose={() => setAbout(false)}>
          <p className="reading">{moved ? START_WORDS.moved : START_WORDS.notMoved}</p>
        </Dialog>
      )}
    </div>
  );
}

/**
 * The first day's start time (B13; ruled 2026-11-01, g1's scope check, option A), in Rules for this campaign's Time
 * and calendar group. While the clock hasn't moved (Day 1, no expedition, no advances), saving it puts the clock at
 * that time (logged); once the clock has moved, the start time only shows, and the way to change the time is Advance
 * time. The hour runs to the campaign's day length, the minute to its hour.
 */
export function StartTimeForm({
  start,
  moved,
  hoursInDay,
  minutesInHour,
  onSave,
}: {
  /** The saved start time, or the default (06:00). */
  start: { hour: number; minute: number };
  /** The clock has moved: the start time only shows. */
  moved: boolean;
  hoursInDay: number;
  minutesInHour: number;
  onSave: (start: { hour: number; minute: number }) => void;
}) {
  const hourId = useId();
  const minuteId = useId();
  const [hour, setHour] = useState(String(start.hour));
  const [minute, setMinute] = useState(twoDigits(start.minute));
  const [problem, setProblem] = useState<string | null>(null);
  const shown = `${String(start.hour).padStart(2, '0')}:${String(start.minute).padStart(2, '0')}`;
  if (moved) {
    return <p className="start-line__said">The first day started at {shown}.</p>;
  }
  return (
    <div className="start-line">
      <SteppedNumber id={hourId} name="Hour" value={hour} onChange={setHour} onStep={(by) => setHour(String(roundTheClock(hour, by, 1, hoursInDay)))} />
      <SteppedNumber id={minuteId} name="Minute" value={minute} onChange={setMinute} onStep={(by) => setMinute(twoDigits(roundTheClock(minute, by, minutesInHour > 5 ? 5 : 1, minutesInHour)))} />
      <button
        type="button"
        className="button-secondary start-line__set"
        onClick={() => {
          const checked = checkStartTime(hour, minute, hoursInDay, minutesInHour);
          if ('problem' in checked) return setProblem(checked.problem);
          setProblem(null);
          onSave(checked);
        }}
      >
        Set start time
      </button>
      {problem && <ErrorLine>{problem}</ErrorLine>}
    </div>
  );
}
