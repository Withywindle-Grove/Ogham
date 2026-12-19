// Radio rows (ff-7; page 94, frames 94-7C and 94-P3, approved 2026-12-18): a one-of-several choice drawn as a list,
// one row an option. Each row: a round mark, the option's name, and a muted word at the right (what the place holds).
// The rows are ruled apart; the chosen row has the Selected wash, the accent edge at its start and a filled mark.
// One tap acts: there is no Done. A row that cannot be chosen stays tappable and its tap explains (hard rule 10);
// the row decides that through `onPick`. First use: the item sheet's Move to (F-069).
import { useId, type ReactNode } from 'react';
import './RadioRows.css';

/** The group: its children are `RadioRow`s. Named by the label it points at (`labelledBy`, an element's id). */
export function RadioRows({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <div className="radio-rows" role="radiogroup" aria-labelledby={labelledBy}>
      {children}
    </div>
  );
}

/**
 * One row. `aside`: the muted word at the right ("3 things", "empty"); the row's name is `name` alone, and a screen
 * reader hears `aside` as its description.
 * `onPick` gets the tapped row, so a refusal can open its pop-up from it.
 */
export function RadioRow({ name, aside, checked, busy = false, onPick }: { name: string; aside?: string; checked: boolean; busy?: boolean; onPick: (row: HTMLButtonElement) => void }) {
  const asideId = useId();
  return (
    <button
      type="button"
      role="radio"
      className="radio-row"
      aria-checked={checked}
      aria-busy={busy}
      aria-label={name}
      aria-describedby={aside ? asideId : undefined}
      onClick={(event) => onPick(event.currentTarget)}
    >
      <span className="radio-row__mark" aria-hidden="true" />
      <span className="radio-row__name">{name}</span>
      {aside && (
        <span className="radio-row__aside" id={asideId}>
          {aside}
        </span>
      )}
    </button>
  );
}
