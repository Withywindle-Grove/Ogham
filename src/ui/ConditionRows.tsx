// The conditions of a thing as rows (docs/specs/pack-tab.md, PKT6; #1877; page 100, 100-P9, P10, Q9, Q10, approved
// 2026-12-22): the warning sign, the name, its words, and one button at the row's end. In the thing's pop-up that button
// is the way back, under the words on a phone; in the list of Alter condition (`list`) it is "Added" or a plus, and stays
// at the end on a phone too. A quality in the custom item's list (#2229, 100-P36) has no sign. A tap on a row with `onOpen` opens the whole rule. The caller has the words and the acts.
import type { ReactNode } from 'react';
import { Icon } from './icons.tsx';
import { WarningSign } from './parts.tsx';
import './ConditionRows.css';

export function ConditionRows({ label, list = false, children }: { label: string; list?: boolean; children: ReactNode }) {
  return (
    <ul className={list ? 'tile-surface condition-rows condition-rows--list' : 'tile-surface condition-rows'} aria-label={label}>
      {children}
    </ul>
  );
}

export function ConditionRow({ name, words, sign = true, stopsWorking = false, onOpen, end }: {
  name: string;
  words: string;
  /** The warning sign before the name; none for what is no trouble. */
  sign?: boolean;
  /** The thing does not work while it has this: the sign is red. */
  stopsWorking?: boolean;
  /** Opens the whole rule; left out, the row is words alone and shows all of them. */
  onOpen?: (() => void) | undefined;
  end?: ReactNode;
}) {
  const body = (
    <>
      {sign && (
        <span className={stopsWorking ? 'condition-row__sign condition-row__sign--red' : 'condition-row__sign'}>
          <WarningSign size={24} />
        </span>
      )}
      <span className="condition-row__words">
        <b className="condition-row__name">{name}</b> {words && <span className="condition-row__note">{words}</span>}
        {stopsWorking && <span className="visually-hidden"> The thing does not work.</span>}
      </span>
    </>
  );
  return (
    <li className="condition-row">
      {onOpen ? (
        <button type="button" className="condition-row__body condition-row__body--open" aria-haspopup="dialog" onClick={onOpen}>
          {body}
        </button>
      ) : (
        <div className="condition-row__body">{body}</div>
      )}
      {end && <div className="condition-row__end">{end}</div>}
    </li>
  );
}

/** The list's plus: puts the condition on the thing. */
export function ConditionPlus({ name, busy, onAdd }: { name: string; busy: boolean; onAdd: () => void }) {
  return (
    <button type="button" className="condition-row__plus" aria-label={`Add: ${name}`} aria-busy={busy} onClick={onAdd}>
      <Icon name="plus" size={24} />
    </button>
  );
}
