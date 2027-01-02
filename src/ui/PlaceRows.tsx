// The map key's rows (scene-build SB5, #1676; page 97, 97-G35, 97-G36, 97-G38, 97-H8, approved 2026-12-21; the phone by
// Claude): the map number in a disc, the place's name, and "Party here" on the row the party is at. One look for the
// map's key and for the Areas and Locations sheets, whose rows are taps (the key's too: #2387, mbm-1). Pure: the caller gives the order.
import type { ReactNode } from 'react';
import { Icon } from './icons.tsx';
import './PlaceRows.css';

export const PARTY_HERE = 'Party here';

/** The rows' list; `inside`: the places of the row above it, set in from it; `tile`: on one raised tile (the key of the GM's dungeon map, #1864). */
export function PlaceRows({ inside = false, tile = false, children }: { inside?: boolean; tile?: boolean; children: ReactNode }) {
  return <ul className={`place-rows${inside ? ' place-rows--inside' : ''}${tile ? ' tile-surface place-rows--tile' : ''}`}>{children}</ul>;
}

/**
 * One place. Without `onOpen`, words alone. `open` (the row holds places): its arrow points down while
 * they show in `children`, under it; the party's row says "Party here" where the arrow would be. A place with no number
 * keeps the disc's room, so the names stand in one line. `end`: a control at the row's end (the GM's map: the room's eye);
 * with `onOpen` too, the tap is the rest of the row, beside it.
 * `icon` stands in the disc's room, for a row that is no place on the map (a town's common shop, #2256).
 * `kind`: what the place is ("Hex", "Small town"), quiet, at the row's end; on a phone under the name (#2503).
 * `beside`: a button of its own on a row that goes in, before the arrow (an Area's Arrive); the row's tap is all the rest of it (#2503).
 * End expedition's rows (#2496): `picked`, given for a row whose tap picks the place, true on the picked one (the Selected
 * wash and a tick, which `tick` false leaves out: a town's key, #2250); `into`, a row whose tap goes in to its own places, so it keeps its arrow beside "Party here".
 */
export function PlaceRow({ number, icon, name, kind, here = false, picked, tick = true, into = false, open, onOpen, end, beside, children }: { number: string | null; icon?: ReactNode; name: string; kind?: string; here?: boolean; picked?: boolean; tick?: boolean; into?: boolean; open?: boolean; onOpen?: (button: Element) => void; end?: ReactNode; beside?: ReactNode; children?: ReactNode }) {
  const words = (
    <>
      {icon ? <span className="place-row__icon">{icon}</span> : <span className={`place-row__number${number ? '' : ' place-row__number--none'}`}>{number}</span>}{' '}
      <span className="place-row__words">
        <span className="place-row__name">{name}</span>
        {kind && (
          <>
            {' '}
            <span className="place-row__kind">{kind}</span>
          </>
        )}
      </span>
      {picked && tick && <Icon name="tick" size={24} />}
      {here ? (
        <>
          {' '}
          <span className="place-row__here">{PARTY_HERE}</span>
          {into && !beside && <Icon name="chevron" size={20} />}
        </>
      ) : (
        (into || open !== undefined) && !beside && <Icon name={open ? 'chevron-down' : 'chevron'} size={20} />
      )}
    </>
  );
  const className = `place-row${here ? ' place-row--here' : ''}${picked ? ' place-row--picked' : ''}`;
  return (
    <li>
      {onOpen && beside ? (
        <div className={`${className} place-row--beside`}>
          <button type="button" className="place-row__tap" onClick={(event) => onOpen(event.currentTarget)}>
            {words}
          </button>
          {beside}
          <Icon name="chevron" size={20} />
        </div>
      ) : onOpen && end ? (
        <div className={className}>
          <button type="button" className="place-row__tap" aria-expanded={open} aria-pressed={picked} onClick={(event) => onOpen(event.currentTarget)}>
            {words}
          </button>
          {end}
        </div>
      ) : onOpen ? (
        <button type="button" className={className} aria-expanded={open} aria-pressed={picked} onClick={(event) => onOpen(event.currentTarget)}>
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
