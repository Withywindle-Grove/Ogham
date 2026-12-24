// Person rows (page 97, 97-G27, approved 2026-12-21; #1672): who gets it, one choice drawn as a list. Each row: the
// person's circle, then the name. Two columns on a tablet, one on a phone. The chosen row has the accent's edge and its
// still glow. A dashed circle marks who is not a character: a hireling, an animal companion, someone else.
import { type ReactNode } from 'react';
import './PersonRows.css';

export function PersonRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="person-rows" role="radiogroup" aria-label={label}>
      {children}
    </div>
  );
}

/** One row. `mark` fills the circle: a portrait, the initials or an icon. `wide`: across both columns (the party as one, 97-G44). */
export function PersonRow({ name, mark, dashed = false, wide = false, checked, onPick }: { name: string; mark: ReactNode; dashed?: boolean; wide?: boolean; checked: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" className={`person-row${wide ? ' person-row--wide' : ''}`} aria-checked={checked} onClick={onPick}>
      <span className={`person-row__circle${dashed ? ' person-row__circle--dashed' : ''}`} aria-hidden="true">
        {mark}
      </span>
      <span className="person-row__name">{name}</span>
    </button>
  );
}
