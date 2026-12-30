// A heading of a place's book text and what it folds (06, Components, "Book rows"; sfm-1, #2038; page 102, 102-G1, 102-G2,
// 102-H1): shut at first, and a shut one says how many of its rows players see. A heading that is a trap's row (#1697)
// has two taps: its name opens the trap, as every trap's name does, and its chevron folds. Drawn by BookRows.tsx.
import { useId, useState, type ReactNode } from 'react';
import { bookRowName } from '../modules/expedition/bookCard.ts';
import type { BookRow } from '../modules/expedition/bookRows.ts';
import { Icon } from './icons.tsx';
import { TextLink } from './LinkInText.tsx';
import './BookRows.css';

export function BookSection({ row, name, eye, shown, small, under, onTrap }: {
  row: BookRow<unknown>;
  /** The heading's words, drawn. */
  name: ReactNode;
  eye: ReactNode;
  /** How many of its rows players see; null while the eyes are unread. */
  shown: number | null;
  /** The address of the picture whose small copy a shut one shows (#2043); it says nothing. */
  small: string | null;
  /** Draws what stands under it; null: nothing does, and the heading is words alone. */
  under: (() => ReactNode) | null;
  /** Opens the trap whose row the heading is; null for any other. */
  onTrap: (() => void) | null;
}) {
  const [open, setOpen] = useState(false);
  const underId = useId();
  const words = bookRowName(row);
  const fold = { type: 'button', 'aria-expanded': open, 'aria-controls': underId, onClick: () => setOpen(!open) } as const;
  const chevron = <Icon name={open ? 'chevron-down' : 'chevron'} />;
  const count = !open && !!shown && (
    <>
      {' '}
      <span className="book-rows__shown">{shown} shown</span>
    </>
  );
  const copy = !open && small && <img className="book-rows__small" src={small} alt="" />;
  return (
    <div className="book-rows__section">
      <div className={`book-rows__row${row.id === null ? '' : ' book-rows__row--eye'} book-rows__head`}>
        <h3 className="book-rows__heading">
          {onTrap ? (
            <span className={`book-rows__fold${under ? '' : ' book-rows__fold--none'}`}>
              {under && (
                <button {...fold} className="book-rows__chevron" aria-label={`What stands under ${words}`}>
                  {chevron}
                </button>
              )}
              <span className="book-rows__fold-name">
                <TextLink className="book-rows__trap" label={`Open the trap: ${words}`} popup onOpen={onTrap}>
                  {name}
                </TextLink>
              </span>
              {count}
              {copy}
            </span>
          ) : under ? (
            <button {...fold} className="book-rows__fold book-rows__fold--tap">
              {chevron}
              <span className="book-rows__fold-name">{name}</span>
              {count}
              {copy}
            </button>
          ) : (
            <span className="book-rows__fold book-rows__fold--none">
              <span className="book-rows__fold-name">{name}</span>
            </span>
          )}
        </h3>
        {eye}
      </div>
      {under && (
        <div id={underId} className="book-rows__under" hidden={!open}>
          {open && under()}
        </div>
      )}
    </div>
  );
}
