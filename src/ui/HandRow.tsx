// The Player tab's row for a pinned thing (docs/specs/player-tab.md, PLT3; #1835; page 99, 99-P1, P2, Q2): the icon of
// its kind, its name, one quiet line, its marks and its own button. One shape for a spell, an ability and an item. The
// words are the caller's; a tap on them opens the thing's pop-up, and the button does the act at once.
import type { ReactNode } from 'react';
import './HandRow.css';
import { Icon, type IconName } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import { StackedButton, WarningLine } from './parts.tsx';

export interface HandRowAct {
  icon: IconName | SetIconName | null;
  /** The word on the button ("Cast"). */
  word: string;
  /** Its spoken name, the word and the thing ("Cast Marsh light"). */
  name: string;
  onAct: () => void;
  /** The tap opens a pop-up rather than doing the act. */
  opens?: boolean;
}

/** `tone`: a spell's icon is blue, every other kind's is quiet. `said`: heard after the name, for the marks. */
export function HandRow({
  icon,
  tone = 'quiet',
  name,
  line = null,
  warning = null,
  marks = null,
  said = '',
  act = null,
  onOpen,
}: {
  icon: IconName | SetIconName;
  tone?: 'spell' | 'quiet';
  name: ReactNode;
  line?: ReactNode;
  /** A line of its own with the warning sign ("Not allowed"). */
  warning?: string | null;
  marks?: ReactNode;
  said?: string;
  /** Its own button; null for a thing with nothing to do. Never disabled: the act says why it can't (hard rule 10). */
  act?: HandRowAct | null;
  onOpen: () => void;
}) {
  return (
    <div className="tile-surface hand-row">
      <button type="button" className="hand-row__open" aria-haspopup="dialog" onClick={onOpen}>
        <span className={`hand-row__icon hand-row__icon--${tone}`}>
          <Icon name={icon} size={28} />
        </span>
        <span className="hand-row__words">
          <span className="hand-row__name">
            {name}
            {said && <span className="visually-hidden">, {said}</span>}
          </span>{' '}
          {warning && (
            <span className="hand-row__line">
              <WarningLine>{warning}</WarningLine>{' '}
            </span>
          )}
          {line && <span className="hand-row__line">{line}</span>}
        </span>
      </button>
      {(marks || act) && (
        <span className="hand-row__end">
          {marks}
          {act && <StackedButton icon={act.icon} label={act.word} aria-label={act.name} className="hand-row__act" onClick={act.onAct} {...(act.opens ? { 'aria-haspopup': 'dialog' as const } : {})} />}
        </span>
      )}
    </div>
  );
}
