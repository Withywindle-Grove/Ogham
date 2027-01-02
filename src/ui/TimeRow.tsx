// The time row (scene-build, SB25 and SB10; page 97, 97-G3, 97-G77, 97-G80): how long, as a number between − and + and
// the row of choices with the units. Two uses: a status's time (Turns, Hours, Days, Until rest, Until removed, and an eye at
// the row's end) and Advance time (Turns, Hours, Days; below zero with a real minus, 97-G4). On a phone the units stand
// under the number (97-H32).
import type { ReactNode } from 'react';
import { ButtonRow, Stepper } from './parts.tsx';
import './TimeRow.css';

/** One unit. `counted`: it takes the number ("3 turns"); "Until rest" does not. */
export interface TimeUnit<U extends string> {
  value: U;
  label: string;
  counted: boolean;
}

/** What the row holds: its unit and, for one that is counted, how many. The row can be given no unit: none is picked. */
export interface TimeChosen<U extends string> {
  unit: U;
  amount: number | null;
}

/** The most the number goes to. */
export const TIME_ROW_MAX = 999;

/**
 * Controlled: `value` in, `onChange` out. With a unit that is not counted the number shows a dash; a tap on + then
 * starts the first counted unit at 1, and so does a tap on a counted unit. A step the number can't take calls `onLimit`,
 * and the caller says why (hard rule 10). With no unit picked it reads 0: a step takes the first unit, a tap on a unit 1 of it.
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
  value: TimeChosen<U> | { unit: null; amount: 0 };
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
    if (value.unit !== null && value.amount !== null) onChange({ unit: value.unit, amount });
    else if (first && value.unit === null) onChange({ unit: first.value, amount });
    else if (first) onChange({ unit: first.value, amount: 1 });
    else onLimit('max');
  };
  return (
    <div className={`time-row${min < 0 ? ' time-row--signed' : ''}`}>
      <Stepper
        label={value.amount === null || value.unit === null ? 'time' : (now?.label ?? '').toLowerCase()}
        value={value.amount ?? 0}
        min={value.amount === null ? 0 : min}
        max={TIME_ROW_MAX}
        onChange={step}
        onLimit={onLimit}
        {...(value.amount === null ? { figure: '–' } : value.amount < 0 ? { figure: `−${-value.amount}` } : {})}
      />
      <div className="time-row__units">
        <ButtonRow
          label="How long"
          options={units}
          value={value.unit}
          onChange={(unit) => onChange({ unit, amount: units.find((u) => u.value === unit)?.counted ? (value.unit === null ? 1 : (value.amount ?? 1)) : null })}
        />
      </div>
      {end !== undefined && <span className="time-row__end">{end}</span>}
    </div>
  );
}
