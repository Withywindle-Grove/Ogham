// The time row (scene-build, SB25 and SB10; page 97, 97-G3, 97-G77, 97-G80): how long, as a number between − and + and
// one joined group of units. Two uses: a status's time (Turns, Hours, Days, Until rest, Until removed, and an eye at
// the row's end) and Advance time (Turns, Hours, Days; below zero with a real minus, 97-G4). On a phone the group stands
// under the number, three to a row (97-H32); at a large text size a word that does not fit takes the next line, whole.
import type { ReactNode } from 'react';
import { Stepper } from './parts.tsx';
import './TimeRow.css';

/** One part of the joined group. `counted`: it takes the number ("3 turns"); "Until rest" does not. */
export interface TimeUnit<U extends string> {
  value: U;
  label: string;
  counted: boolean;
}

/** What the row holds: its unit and, for one that is counted, how many. */
export interface TimeChosen<U extends string> {
  unit: U;
  amount: number | null;
}

/** The most the number goes to. */
export const TIME_ROW_MAX = 999;

/**
 * Controlled: `value` in, `onChange` out. With a unit that is not counted the number shows a dash; a tap on + then
 * starts the first counted unit at 1, and so does a tap on a counted unit. A step the number can't take calls `onLimit`,
 * and the caller says why (hard rule 10).
 */
export function TimeRow<U extends string>({
  units,
  value,
  onChange,
  onLimit,
  min = 1,
  end,
}: {
  units: readonly TimeUnit<U>[];
  value: TimeChosen<U>;
  onChange: (value: TimeChosen<U>) => void;
  onLimit: (side: 'min' | 'max') => void;
  /** The least the number goes to: Advance time goes below zero, a roll back (SB10; #1682). */
  min?: number;
  /** At the row's end: the eye that hides the time from players. */
  end?: ReactNode;
}) {
  const now = units.find((u) => u.value === value.unit);
  const first = units.find((u) => u.counted);
  const step = (amount: number) => {
    if (value.amount !== null) onChange({ unit: value.unit, amount });
    else if (first) onChange({ unit: first.value, amount: 1 });
    else onLimit('max');
  };
  return (
    <div className={`time-row${min < 0 ? ' time-row--signed' : ''}`}>
      <Stepper
        label={value.amount === null ? 'time' : (now?.label ?? '').toLowerCase()}
        value={value.amount ?? 0}
        min={value.amount === null ? 0 : min}
        max={TIME_ROW_MAX}
        onChange={step}
        onLimit={onLimit}
        {...(value.amount === null ? { figure: '–' } : value.amount < 0 ? { figure: `−${-value.amount}` } : {})}
      />
      <div className="time-row__units" role="group" aria-label="How long">
        {units.map((u) => (
          <button
            key={u.value}
            type="button"
            className="time-row__unit"
            aria-pressed={u.value === value.unit}
            onClick={() => onChange({ unit: u.value, amount: u.counted ? (value.amount ?? 1) : null })}
          >
            {u.label}
          </button>
        ))}
      </div>
      {end !== undefined && <span className="time-row__end">{end}</span>}
    </div>
  );
}
