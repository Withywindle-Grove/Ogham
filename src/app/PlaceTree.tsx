// The tree of places as a picker on one card (#2496; the drawing `near-and-tree`, approved 2026-12-29): the path of a
// place, World first, and under it the level that a name of the path opens. A row that holds places goes in; any other
// is picked. It knows nothing of what the pick is for: the screen that holds it (End expedition is the first) gives the
// places, says what is picked, and puts the path and the open level where it draws them.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Place } from '../modules/expedition/placePlay.ts';
import { ancestorsOf, canBeAt, countUnder, holdersOfLocations, keyedName, kindWord, listedPlaces, nameWithoutKey, packsWithPlaces, parentOf, pathTo, placesInside, rootsOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { arrivalOf } from '../modules/expedition/sceneTop.ts';
import { Icon } from '../ui/icons.tsx';
import { PlaceRow, PlaceRows } from '../ui/PlaceRows.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { bareName, PlaceTrail } from './FindPlace.tsx';
import type { PickedPlace } from './PlacePicker.tsx';
import './PlaceTree.css';

/** What a row of the tree picks: a pack's place, or one of the campaign's own typed by name. */
export type TreePlace = Extract<PickedPlace, { kind: 'pack' | 'place' }>;

/** The tree's top: a holding place for every Region. No pack names its world. */
const WORLD = { entryId: '', name: 'World', key: null } as const;
/** World's name, for a pop-up that draws it in its first row while World is open and there is no path. */
export const WORLD_NAME = WORLD.name;
type Level = PackPlace | typeof WORLD;

/** What a place typed by name says of itself, where a pack's says what it is. */
export const ADDED_BY_YOU = 'Added by you';

/** How many of a level's places show before "Show N more" (hexes come by the hundred), as in the Place picker. */
const PAGE = 40;

export interface PlaceTreeProps {
  /** The packs' places. */
  places: readonly PackPlace[];
  /** The campaign's own places; those typed by name are in no Region, so they stand under World. */
  known: readonly Place[];
  /** The place whose path shows until a level is opened, and which the rows call "Party here"; `pack` null: no pack's. */
  here: { pack: PackPlace | null; id: string | null };
  /** Left out: a tap does its work at once, and no row is a choice that stays. */
  isPicked?: (place: TreePlace) => boolean;
  onPick: (place: TreePlace) => void;
  /** The level open until a tap opens another (#2254): a place's, or World. Left out: none, the path alone (End expedition). */
  opensAt?: PackPlace | 'world' | null;
  /** Given: an Area that names an arrival place has Arrive (EB2, elb-1), on its row and beside its heading; a tap picks that place. */
  onArrive?: (arrival: PackPlace) => void;
  /**
   * Locations only (p2p-2, #2503): an Area or a Region that holds Locations is never a pick, a town neither; any other place
   * that holds places is, a Region too, first in its own level. Left out: End expedition's rule (`canBeAt`).
   */
  locationsOnly?: boolean;
  /** Each row says what its place is (Francis, 2027-01-02, A). False on a player's sheet, whose places come without it. */
  kinds?: boolean;
  /** A level was opened by a tap. */
  onOpen?: () => void;
}

/** What `opensAt` takes to open the level that holds a place; World for none, or for one that no place holds. */
export const levelOf = (places: readonly PackPlace[], place: PackPlace | null | undefined): PackPlace | 'world' => (place && parentOf(places, place)) || 'world';

/** The path and the open level, each null when there is none to draw. */
export function usePlaceTree({ places, known, here, opensAt = null, isPicked, onPick, onArrive, locationsOnly = false, kinds = true, onOpen }: PlaceTreeProps): { path: ReactNode; level: ReactNode; close: () => void } {
  const [tapped, setAt] = useState<Level | null>(null);
  const at: Level | null = tapped ?? (opensAt === 'world' ? WORLD : opensAt);
  const [whole, setWhole] = useState(false);
  const section = useRef<HTMLElement>(null);
  const listed = useMemo(() => listedPlaces(places), [places]);
  const holders = useMemo(() => holdersOfLocations(places), [places]);
  const partyIn = useMemo(() => new Set(here.pack ? [here.pack, ...ancestorsOf(places, here.pack)] : []), [places, here.pack]);

  // A level opens at the top of the list that holds it, and is read out: what was tapped to open it is gone.
  useEffect(() => {
    if (!tapped) return;
    const opened = section.current;
    if (!opened) return;
    if (opened.parentElement) opened.parentElement.scrollTop = 0;
    opened.focus({ preventScroll: true });
  }, [tapped]);

  const open = (next: Level) => {
    onOpen?.();
    setAt(next);
    setWhole(false);
  };
  /** Back to the level it opens on, for a pop-up that stays when the tree goes. */
  const close = () => {
    setAt(null);
    setWhole(false);
  };
  const up: Level[] = at === WORLD ? [] : at ? [WORLD, ...pathTo(places, at as PackPlace)] : [WORLD, ...(here.pack ? pathTo(places, here.pack) : [])];
  const path = listed.length > 0 && up.length > 0 ? <PlaceTrail up={up} inPlace onOpen={open} /> : null;
  if (!at) return { path, level: null, close };

  // World's rows are every pack's outermost places, then the places typed by name; any other level's are the listed places
  // in it, the place itself first where the party can be there too.
  const inside = at === WORLD ? packsWithPlaces(listed).flatMap((pack) => rootsOf(listed, pack.packId)) : placesInside(listed, at as PackPlace);
  const itself = at !== WORLD && (locationsOnly ? !holders.has(at as PackPlace) : canBeAt(at as PackPlace, holders)) ? (at as PackPlace) : null;
  const byName = at === WORLD ? known.filter((p) => !p.pack).sort((a, b) => a.name.localeCompare(b.name)) : [];
  // The picked row is always there to see.
  const shown = whole || inside.slice(PAGE).some((p) => isPicked?.({ kind: 'pack', place: p })) ? inside : inside.slice(0, PAGE);
  const numbered = [itself, ...inside].some((p) => p?.key);
  const long = [itself, ...inside].some((p) => (p?.key?.length ?? 0) > 3);
  /** What a place is; its pack's name too where World has two of one name and kind. */
  const kindOf = (p: PackPlace) => (!kinds ? undefined : inside.some((one) => one.packId !== p.packId && one.name === p.name && kindWord(one) === kindWord(p)) ? `${kindWord(p)}, ${p.packName}` : kindWord(p));
  const arrive = (area: PackPlace) => {
    const to = onArrive && holders.has(area) ? arrivalOf(listed, area) : null;
    return to && (
      <button type="button" className="button-secondary button-secondary--small place-tree__arrive" aria-label={`${area.name}: arrive at ${keyedName(to.key, to.name)}`} onClick={() => onArrive!(to)}>
        <Icon name="journey" size={20} />
        Arrive
      </button>
    );
  };
  const heading = <SectionHeading level={3}>{bareName(at)}</SectionHeading>;
  const arriveHere = at !== WORLD && arrive(at as PackPlace);
  const row = (p: PackPlace) => {
    const place: TreePlace = { kind: 'pack', place: p };
    return <PlaceRow key={`${p.packId} ${p.entryId}`} number={p.key} name={nameWithoutKey(p.key ?? '', p.name)} kind={kindOf(p)} here={p === here.pack} picked={isPicked?.(place)} onOpen={() => onPick(place)} />;
  };
  const level = (
    <section aria-label={bareName(at)} className="place-tree" ref={section} tabIndex={-1}>
      {arriveHere ? (
        <div className="place-tree__head">
          {heading}
          {arriveHere}
        </div>
      ) : (
        heading
      )}
      <div className={`place-tree__level tile-surface${numbered ? '' : ' place-tree__level--plain'}${long ? ' place-tree__level--long' : ''}`}>
        <PlaceRows>
          {itself && row(itself)}
          {shown.map((p) =>
            countUnder(listed, p) > 0 ? <PlaceRow key={`${p.packId} ${p.entryId}`} number={p.key} name={nameWithoutKey(p.key ?? '', p.name)} kind={kindOf(p)} here={partyIn.has(p)} into beside={arrive(p)} onOpen={() => open(p)} /> : row(p),
          )}
          {byName.map((p) => (
            <PlaceRow key={p.id} number={null} name={p.name} kind={ADDED_BY_YOU} here={p.id === here.id} picked={isPicked?.({ kind: 'place', place: p })} onOpen={() => onPick({ kind: 'place', place: p })} />
          ))}
        </PlaceRows>
      </div>
      {inside.length > shown.length && (
        <button type="button" className="button-secondary place-tree__more" onClick={() => setWhole(true)}>
          {`Show ${inside.length - shown.length} more${inside.every((p) => p.hex) ? ' hexes, by map number' : ''}`}
        </button>
      )}
    </section>
  );
  return { path, level, close };
}

/** The tree's path in a pop-up's first row; while World is open, its name (`start-world`). */
export const TreeHead = ({ path, level }: { path: ReactNode; level: ReactNode }) => path ?? (level ? <SectionHeading level={3}>{WORLD_NAME}</SectionHeading> : <span />);
