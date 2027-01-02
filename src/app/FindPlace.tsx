// Areas, Locations and reading ahead (scene-build SB5, #1676; page 97, frames 97-G35, 97-G36, 97-G37 and the phone's,
// approved 2026-12-21; the line over a sheet's title is gone, #1745): the trail over a place's name, the sheet a name in
// it opens, and the two buttons over a place read ahead. Pure: the page gives the places and says what a tap does. The
// places given are the whole of what can be found here, so the players' page (#1688) gives only those visited.
import { useMemo, useState } from 'react';
import { ancestorsOf, holdersOfLocations, nameWithoutKey, placesInside, type PackPlace } from '../modules/expedition/placeTree.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon, StepIcon } from '../ui/icons.tsx';
import { PlaceRow, PlaceRows } from '../ui/PlaceRows.tsx';
import './FindPlace.css';

/** What the trail reads of a place. */
type Named = Pick<PackPlace, 'entryId' | 'name' | 'key'>;

/** A place's name with no map number (97-G1's trail); the number itself for a place named by it alone. */
export const bareName = (p: Named) => nameWithoutKey(p.key ?? '', p.name) || p.name;

/**
 * The places up from the one shown, outermost first, each a link; the place itself is the heading under them. `inPlace`:
 * a name opens its places on the same card (End expedition), not in a sheet.
 */
export function PlaceTrail<P extends Named>({ up, inPlace = false, onOpen }: { up: readonly P[]; inPlace?: boolean | ((place: P) => boolean); onOpen: (place: P) => void }) {
  if (up.length === 0) return null;
  return (
    <nav className="place-trail" aria-label="Where it sits">
      <ol>
        {up.map((p, at) => (
          <li key={p.entryId}>
            {at > 0 && <Icon name="chevron" size={16} />}
            <button type="button" className="place-trail__link" aria-haspopup={(typeof inPlace === 'function' ? inPlace(p) : inPlace) ? undefined : 'dialog'} onClick={() => onOpen(p)}>
              {bareName(p)}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The places inside `of`, by map number: "Areas" for a Region, else "Locations". A place that holds places opens them
 * under its own row, one at a time on each level; any other is read ahead. A place that holds places and where the
 * party can stand too (a floor with rooms) is the first of them. The row of the party's place, and of each place it is
 * in, says "Party here". Nothing here moves the party.
 */
export function PlacesSheet({ of, places, partyAt, readable, onRead, onClose }: {
  of: PackPlace;
  places: readonly PackPlace[];
  partyAt: PackPlace | null;
  /** The players' (#1688): which places holding others have words of their own to read, those visited. */
  readable?: (place: PackPlace) => boolean;
  onRead: (place: PackPlace) => void;
  onClose: () => void;
}) {
  // The opened row on each level, by its entry id.
  const [path, setPath] = useState<readonly string[]>([]);
  const holders = useMemo(() => holdersOfLocations(places), [places]);
  const partyIn = new Set(partyAt ? [partyAt, ...ancestorsOf(places, partyAt)] : []);
  const title = of.type === 'region' ? 'Areas' : 'Locations';

  const rowsOf = (holder: PackPlace, level: number) => (
    <PlaceRows inside={level > 0}>
      {(readable ? readable(holder) : !holders.has(holder)) && <PlaceRow number={holder.key} name={nameWithoutKey(holder.key ?? '', holder.name)} here={holder === partyAt} onOpen={() => onRead(holder)} />}
      {placesInside(places, holder).map((p) => {
        const row = { number: p.key, name: nameWithoutKey(p.key ?? '', p.name), here: partyIn.has(p) };
        if (!places.some((q) => q.packId === p.packId && q.parentId === p.entryId)) return <PlaceRow key={p.entryId} {...row} onOpen={() => onRead(p)} />;
        const open = path[level] === p.entryId;
        return (
          <PlaceRow key={p.entryId} {...row} open={open} onOpen={() => setPath([...path.slice(0, level), ...(open ? [] : [p.entryId])])}>
            {open && rowsOf(p, level + 1)}
          </PlaceRow>
        );
      })}
    </PlaceRows>
  );

  return (
    <SheetScope.Provider value>
      <Dialog label={title} over={bareName(of)} firstRow={<h2 className="dialog__title">{title}</h2>} onClose={onClose}>
        <div className="places-sheet">{rowsOf(of, 0)}</div>
      </Dialog>
    </SheetScope.Provider>
  );
}

const BACK = 'Back to the Scene'; // words: names

/**
 * Over a place read ahead (97-G37). `partyAt`: said to a screen reader alone, for the two buttons show it. `relocate`:
 * the second button's words, which name the group when the party is split, its tap, and
 * whether it is the page's one red button (#2387; mbm-2). A player reads a place visited
 * again and moves nobody (97-P22): the way back alone, the row's width.
 */
export function ReadAheadBar({ partyAt, relocate, onBack }: { partyAt: string; relocate?: { words: string; accent: boolean; onTap: () => void }; onBack: () => void }) {
  return (
    <>
      <p className="visually-hidden" role="status">{`Reading ${relocate ? 'ahead' : 'again'}. The party is at ${partyAt}.`}</p>
      <ButtonGroup className="read-ahead">
        <button type="button" className="button-secondary" onClick={onBack}>
          <Icon name="players" size={24} />
          {BACK}
        </button>
        {relocate && (
          <button type="button" className={relocate.accent ? 'button-primary' : 'button-secondary'} onClick={relocate.onTap}>
            <StepIcon name="travel" size={24} />
            {relocate.words}
          </button>
        )}
      </ButtonGroup>
    </>
  );
}
