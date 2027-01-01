// The map key's rows (scene-build SB5, #1676; page 97, 97-G35, 97-G36, 97-G38, 97-H8, approved 2026-12-21; the phone by
// Claude): the map number in a disc, the place's name, and "Party here" on the row the party is at. One look for the
// map's key and for the Areas and Locations sheets, whose rows are taps (the key's too: #2387, mbm-1). Pure: the caller gives the order.
import type { ReactNode } from 'react';
import { Icon } from './icons.tsx';
import './PlaceRows.css';

export const PARTY_HERE = 'Party here';

/** The rows' list; `inside`: the places of the row above it, set in from it. */
export function PlaceRows({ inside = false, children }: { inside?: boolean; children: ReactNode }) {
  return <ul className={`place-rows${inside ? ' place-rows--inside' : ''}`}>{children}</ul>;
}

/**
 * One place. Without `onOpen`, words alone. `open` (the row holds places): its arrow points down while
 * they show in `children`, under it; the party's row says "Party here" where the arrow would be. A place with no number
 * keeps the disc's room, so the names stand in one line. `end`: a control at the row's end (the GM's map: the room's eye);
 * with `onOpen` too, the tap is the rest of the row, beside it.
 */
export function PlaceRow({ number, name, here = false, open, onOpen, end, children }: { number: string | null; name: string; here?: boolean; open?: boolean; onOpen?: () => void; end?: ReactNode; children?: ReactNode }) {
  const words = (
    <>
      <span className={`place-row__number${number ? '' : ' place-row__number--none'}`}>{number}</span>{' '}
      <span className="place-row__name">{name}</span>
      {here ? (
        <>
          {' '}
          <span className="place-row__here">{PARTY_HERE}</span>
        </>
      ) : (
        open !== undefined && <Icon name={open ? 'chevron-down' : 'chevron'} size={20} />
      )}
    </>
  );
  const className = `place-row${here ? ' place-row--here' : ''}`;
  return (
    <li>
      {onOpen && end ? (
        <div className={className}>
          <button type="button" className="place-row__tap" aria-expanded={open} onClick={onOpen}>
            {words}
          </button>
          {end}
        </div>
      ) : onOpen ? (
        <button type="button" className={className} aria-expanded={open} onClick={onOpen}>
          {words}
        </button>
      ) : (
        <div className={className}>
          {words}
          {end}
        </div>
      )}
      {children}
    </li>
  );
}
