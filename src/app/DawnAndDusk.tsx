// The hours of dawn and dusk in Rules for this campaign, Time and calendar (#2271; docs/specs/town.md, TWN1; twn-53,
// twn-69; picture M143, approved 2026-12-28): two hours, "Set dawn and dusk". What they are now is the GM's own hours, or
// the setting's. New hours count from the next dawn or dusk (time.setDawnAndDusk).
import { useId, useState } from 'react';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { Hours } from '../modules/expedition/dawnAndDusk.ts';
import { Icon } from '../ui/icons.tsx';
import { ActionBar } from '../ui/parts.tsx';
import { checkStartTime } from './CalendarStart.tsx';
import './DawnAndDusk.css';
import { hourWords } from './townRestRead.ts';

const NAMES = { dawn: 'Dawn', dusk: 'Dusk' } as const;
const ICONS = { dawn: 'sunrise', dusk: 'sunset' } as const;
type What = keyof typeof NAMES;
type Typed = Record<What, { hour: string; minute: string }>;

/** "Dawn 06:00, dusk 18:00": what the folded group says. */
export const dawnAndDuskWords = (hours: Hours, units: TimeUnits): string => `Dawn ${hourWords(hours.dawn, units)}, dusk ${hourWords(hours.dusk, units)}`;

/** What is typed as two hours in seconds from midnight, or what's wrong in words. */
export function checkDawnAndDusk(typed: Typed, units: TimeUnits): Hours | { problem: string } {
  const read = (what: What) => {
    const time = checkStartTime(typed[what].hour, typed[what].minute, Math.floor(units.day! / units.hour!), Math.floor(units.hour! / 60));
    return 'problem' in time ? { problem: `${NAMES[what]}: ${time.problem.charAt(0).toLowerCase()}${time.problem.slice(1)}` } : time.hour * units.hour! + time.minute * 60;
  };
  const dawn = read('dawn');
  if (typeof dawn !== 'number') return dawn;
  const dusk = read('dusk');
  if (typeof dusk !== 'number') return dusk;
  return dawn < dusk ? { dawn, dusk } : { problem: 'Dawn must come before dusk.' };
}

export function DawnAndDuskForm({ hours, units, onSave }: { hours: Hours; units: TimeUnits; onSave: (hours: Hours) => void }) {
  const id = useId();
  const [typed, setTyped] = useState<Typed>(() => {
    const parts = (at: number) => {
      const [hour, minute] = hourWords(at, units).split(':');
      return { hour: hour!, minute: minute! };
    };
    return { dawn: parts(hours.dawn), dusk: parts(hours.dusk) };
  });
  const [problem, setProblem] = useState<string | null>(null);
  const box = (what: What, part: 'hour' | 'minute') => (
    <div className="field">
      <span className="label" aria-hidden="true">
        {part === 'hour' ? 'Hour' : 'Minute'}
      </span>
      <input
        aria-label={`${NAMES[what]}: ${part}`}
        className="field__input field__input--short"
        inputMode="numeric"
        pattern="[0-9]*"
        value={typed[what][part]}
        onChange={(e) => setTyped((was) => ({ ...was, [what]: { ...was[what], [part]: e.target.value } }))}
      />
    </div>
  );
  return (
    <div className="calendar-start">
      <div className="dawn-and-dusk">
        {(['dawn', 'dusk'] as const).map((what) => (
          <div key={what} role="group" aria-labelledby={`${id}-${what}`}>
            <p className="dawn-and-dusk__name" id={`${id}-${what}`}>
              <Icon name={ICONS[what]} size={24} />
              {NAMES[what]}
            </p>
            <div className="start-time__fields">
              {box(what, 'hour')}
              {box(what, 'minute')}
            </div>
          </div>
        ))}
      </div>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <ActionBar>
        <button
          type="button"
          className="button-primary"
          onClick={() => {
            const checked = checkDawnAndDusk(typed, units);
            if ('problem' in checked) return setProblem(checked.problem);
            setProblem(null);
            onSave(checked);
          }}
        >
          Set dawn and dusk
        </button>
      </ActionBar>
    </div>
  );
}
