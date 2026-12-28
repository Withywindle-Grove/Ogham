// The row to pick (page 105, 105-6, approved 2026-12-27; std-16, prt-5; #2325; first page 97, 97-G27, #1672): one choice
// drawn as a list of raised tiles. Each row: a circle, then the name and, where there is one, a quiet second line. Two
// columns on a tablet, one on a phone. The picked row has the wash and a 2 px edge, and lies flat: no shadow, no glow.
// A dashed circle marks who is not a character: a hireling, an animal companion, someone else.
import { type ReactNode } from 'react';
import './PersonRows.css';

export function PersonRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="person-rows" role="radiogroup" aria-label={label}>
      {children}
    </div>
  );
}

/** One row. `mark` fills the circle: a portrait, the initials or an icon. `line`: the quiet second line. `wide`: across both columns (the party as one, 97-G44).
 * With no `mark` the row is words alone, for a thing with no face (a month; #2381). */
export function PersonRow({ name, line, mark, dashed = false, wide = false, checked, onPick }: { name: string; line?: string; mark?: ReactNode; dashed?: boolean; wide?: boolean; checked: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" className={`person-row tile-surface${wide ? ' person-row--wide' : ''}`} aria-checked={checked} onClick={onPick}>
      {mark !== undefined && (
        <span className={`person-row__circle${dashed ? ' person-row__circle--dashed' : ''}`} aria-hidden="true">
          {mark}
        </span>
      )}
      <span className="person-row__words">
        <span className="person-row__name">{name}</span>
        {/* The space keeps the two apart where a screen reader joins them into one name. */}
        {line && ' '}
        {line && <span className="person-row__line">{line}</span>}
      </span>
    </button>
  );
}
