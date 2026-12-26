// The Pack tab's row for a thing (docs/specs/pack-tab.md, PKT4; #1873; page 100, 100-P1, P3, Q1): the star, the icon of its
// kind, its name and count, one quiet line, and its weight at the right end. The words are the caller's. A tap on the
// row opens the thing's pop-up; the star is a target of its own.
import type { ReactNode } from 'react';
import './ThingRow.css';
import { Icon, type IconName } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import { WarningLine } from './parts.tsx';

/** `tone`: a wand's icon is blue and coin gold, every other kind's is quiet. */
interface ThingWordsProps {
  icon: IconName | SetIconName;
  tone?: 'magic' | 'coin' | 'quiet';
  name: ReactNode;
  /** How many of a stack; null for a single thing. */
  count?: number | null;
  line?: string;
  /** A line of its own with the warning sign ("Not allowed"). */
  warning?: string | null;
}

/** Variant "Words": the row's icon and words alone, for a row whose taps are its own (Divide's circles, 100-P20). */
export function ThingWords({ icon, tone = 'quiet', name, count = null, line = '', warning = null }: ThingWordsProps) {
  return (
    <>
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
      </span>
    </>
  );
}

export function ThingRow({
  star = null,
  weight = null,
  weightWord = 'weight',
  end = null,
  onOpen,
  ...words
}: ThingWordsProps & {
  /** The pin star; without one its room stays, so the names keep one edge. False: no room for it (the Party Stash). */
  star?: ReactNode;
  /** Its weight as a figure; null leaves the right end empty. */
  weight?: string | null;
  /** Heard before the figure. */
  weightWord?: string;
  /** A target of its own at the right end (the Party Stash's plus, 100-P16). */
  end?: ReactNode;
  /** Left out, the row opens nothing. */
  onOpen?: (() => void) | undefined;
}) {
  const inside = (
    <>
      <ThingWords {...words} />{' '}
      {weight !== null && (
        <span className="thing-row__weight">
          <span className="visually-hidden">{weightWord} </span>
          {weight}
        </span>
      )}
    </>
  );
  return (
    <div className={star === false ? 'thing-row thing-row--starless' : 'thing-row'}>
      {star !== false && <span className="thing-row__star">{star}</span>}
      {onOpen ? (
        <button type="button" className="thing-row__open" aria-haspopup="dialog" onClick={onOpen}>
          {inside}
        </button>
      ) : (
        <div className="thing-row__open thing-row__open--still">{inside}</div>
      )}
      {end}
    </div>
  );
}
