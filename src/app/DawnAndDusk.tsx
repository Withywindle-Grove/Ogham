// The hours of dawn and dusk in Rules for this campaign, Time and calendar (#2271; docs/specs/town.md, TWN1; twn-53,
// twn-69; picture M143, approved 2026-12-28; the standard look of the forms above it, #2509): two hours, "Set dawn and dusk". What they are now is the GM's own hours, or
// the setting's. New hours count from the next dawn or dusk (time.setDawnAndDusk).
import { useId, useState } from 'react';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { Hours } from '../modules/expedition/dawnAndDusk.ts';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { checkStartTime, SteppedNumber } from './CalendarStart.tsx';
import { roundTheClock, twoDigits } from './clockSteps.ts';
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
  const number = (what: What, part: 'hour' | 'minute') => {
    const size = part === 'hour' ? Math.floor(units.day! / units.hour!) : Math.floor(units.hour! / 60);
    const write = (text: string) => setTyped((was) => ({ ...was, [what]: { ...was[what], [part]: text } }));
    return (
      <SteppedNumber
        id={`${id}-${what}-${part}`}
        name={part === 'hour' ? 'Hour' : 'Minute'}
        label={`${NAMES[what]}: ${part}`}
        value={typed[what][part]}
        onChange={write}
        onStep={(by) => write(twoDigits(roundTheClock(typed[what][part], by, part === 'minute' && size > 5 ? 5 : 1, size)))}
      />
    );
  };
  return (
    <div className="start-line">
      {(['dawn', 'dusk'] as const).map((what) => (
        <div key={what} role="group" aria-labelledby={`${id}-${what}`} className="dawn-and-dusk__one">
          <p className="start-line__name dawn-and-dusk__name" id={`${id}-${what}`}>
            <Icon name={ICONS[what]} size={24} />
            {NAMES[what]}
          </p>
          {number(what, 'hour')}
          {number(what, 'minute')}
        </div>
      ))}
      <button
        type="button"
        className="button-secondary start-line__set"
        onClick={() => {
          const checked = checkDawnAndDusk(typed, units);
          if ('problem' in checked) return setProblem(checked.problem);
          setProblem(null);
          onSave(checked);
        }}
      >
        Set dawn and dusk
      </button>
      {problem && <ErrorLine>{problem}</ErrorLine>}
    </div>
  );
}
