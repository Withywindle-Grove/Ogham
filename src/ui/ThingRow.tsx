// The Pack tab's row for a thing (docs/specs/pack-tab.md, PKT4; #1873; page 100, 100-P1, P3, Q1): the star, the icon of its
// kind, its name and count, one quiet line, and its weight at the right end. The words are the caller's. A tap on the
// row opens the thing's pop-up; the star is a target of its own.
import type { ReactNode } from 'react';
import './ThingRow.css';
import { Icon, type IconName } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import { WarningLine } from './parts.tsx';

/** `tone`: a wand's icon is blue, every other kind's is quiet. */
export function ThingRow({
  star = null,
  icon,
  tone = 'quiet',
  name,
  count = null,
  line = '',
  warning = null,
  weight = null,
  weightWord = 'weight',
  end,
  onOpen,
}: {
  /** The pin star; without one its room stays, so the names keep one edge. */
  star?: ReactNode;
  icon: IconName | SetIconName;
  tone?: 'magic' | 'quiet';
  name: ReactNode;
  /** How many of a stack; null for a single thing. */
  count?: number | null;
  line?: string;
  /** A line of its own with the warning sign ("Not allowed"). */
  warning?: string | null;
  /** Its weight as a figure; null leaves the right end empty. */
  weight?: string | null;
  /** Heard before the figure. */
  weightWord?: string;
  /** Variant "With a control" (100-P21): it stands at the row's right end, in place of the star and the weight; the line stands beside the name. */
  end?: ReactNode;
  onOpen: () => void;
}) {
  return (
    <div className={end === undefined ? 'thing-row' : 'thing-row thing-row--control'}>
      {end === undefined && <span className="thing-row__star">{star}</span>}
      <button type="button" className="thing-row__open" aria-haspopup="dialog" onClick={onOpen}>
        <span className={`thing-row__icon thing-row__icon--${tone}`}>
          <Icon name={icon} size={26} />
        </span>
        <span className="thing-row__words">
          <span className="thing-row__name">
            {name}
            {count !== null && <span className="thing-row__count"> ×{count.toLocaleString('en')}</span>}
          </span>{' '}
          {warning && (
            <span className="thing-row__line">
              <WarningLine>{warning}</WarningLine>{' '}
            </span>
          )}
          {line && <span className="thing-row__line">{line}</span>}
        </span>{' '}
        {weight !== null && (
          <span className="thing-row__weight">
            <span className="visually-hidden">{weightWord} </span>
            {weight}
          </span>
        )}
      </button>
      {end}
    </div>
  );
}
