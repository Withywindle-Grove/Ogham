// A full tile of a town's page (#2246; twn-7; M58 to M62): a person, a group or a boxed rule in the book's box colour, its
// icon and name in the head, its eye at the right, its words under it. With two or more the head folds the words; one alone
// has no fold. Words in, taps out; the wiring is src/app/PlaceBook.tsx.
// A player's tile (#2248; src/app/PlayersPlaceCard.tsx) has no `kind`, so no icon: what a box stands for is the GM's to know
// (a person who is a creature). One of which only the name may be read is its head alone.
import { useId, type ReactNode } from 'react';
import type { BookTileKind } from '../modules/expedition/bookTiles.ts';
import { Icon } from './icons.tsx';
import './BookTile.css';

export const TILE_KIND_ICON = { person: 'dwarf-face', group: 'domino-mask', rule: 'open-book' } as const satisfies Record<BookTileKind, string>;

export interface BookTileProps {
  kind?: BookTileKind;
  title: string;
  eye?: ReactNode;
  open: boolean;
  /** Left out: it stands open and nothing folds it. */
  onToggle?: () => void;
  /** The reveal glow of a player's tile, with its space before it; else ''. */
  className?: string;
  children?: ReactNode;
}

export function BookTile({ kind, title, eye, open, onToggle, className = '', children }: BookTileProps) {
  const words = useId();
  const head = (
    <>
      {kind && (
        <span className={`book-tile__icon book-tile__icon--${kind}`}>
          <Icon name={TILE_KIND_ICON[kind]} size={24} />
        </span>
      )}
      <span className="book-tile__title">{title}</span>
    </>
  );
  return (
    <section className={`tile-surface book-tile${className}`} aria-label={title}>
      <div className="book-tile__head">
        <h3 className="book-tile__name">
          {onToggle ? (
            <button type="button" className="book-tile__fold" aria-expanded={open} aria-controls={open ? words : undefined} onClick={onToggle}>
              {head}
            </button>
          ) : (
            <span className="book-tile__fold">{head}</span>
          )}
        </h3>
        {eye}
        {onToggle && (
          // The head's own button says it; this is the drawn arrow, a second place to tap.
          <span className="book-tile__arrow" aria-hidden="true" onClick={onToggle}>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} />
          </span>
        )}
      </div>
      {open && children && (
        <div id={words} className="book-tile__words">
          {children}
        </div>
      )}
    </section>
  );
}

/** The tiles of a place, one under another. */
export const BookTileList = ({ children }: { children: ReactNode }) => <div className="book-tiles">{children}</div>;
