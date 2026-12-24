// State row (06, Components; SB24 of docs/specs/scene-build.md; trp-11; page 97, 97-G71 to 97-G74, 97-H27 to 97-H30):
// the states a thing can be in, always all of them, on one track; the state it is in is filled with that state's colour.
// A tap on another state is the action, so there are no buttons for the acts. One group of choices for a screen reader,
// the current one marked as chosen. The word always goes with the colour.
import type { KeyboardEvent } from 'react';
import './StateRow.css';

/** A state's colour: `danger` red, `safe` green, `spent` blue. */
export type StateTone = 'danger' | 'safe' | 'spent';

export interface StateOption<T extends string> {
  value: T;
  label: string;
  tone: StateTone;
}

/** `value` null: not known yet, so none is marked. `onPick` gets the tapped button, for a pop-up that says why not. */
export function StateRow<T extends string>({ label, options, value, onPick }: { label: string; options: readonly StateOption<T>[]; value: T | null; onPick: (value: T, button: HTMLButtonElement) => void }) {
  // The radio group's keys, as StockToggle's: one stop in the tab order (the state it is in, else the first); the arrow
  // keys move without choosing, because a choice acts at once.
  const stop = options.some((o) => o.value === value) ? value : options[0]?.value;
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const states = [...event.currentTarget.querySelectorAll('button')];
    states[(states.findIndex((s) => s === document.activeElement) + step + states.length) % states.length]?.focus();
  };
  return (
    <div className="state-row" role="radiogroup" aria-label={label} onKeyDown={move}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === stop ? 0 : -1} className={`state-row__state state-row__state--${o.tone}`} onClick={(event) => onPick(o.value, event.currentTarget)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
