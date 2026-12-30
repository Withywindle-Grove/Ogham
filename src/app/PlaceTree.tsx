// The tree of places as a picker on one card (#2496; the drawing `near-and-tree`, approved 2026-12-29): the path of a
// place, World first, and under it the level that a name of the path opens. A row that holds places goes in; any other
// is picked. It knows nothing of what the pick is for: the screen that holds it (End expedition is the first) gives the
// places, says what is picked, and puts the path and the open level where it draws them.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Place } from '../modules/expedition/placePlay.ts';
import { ancestorsOf, canBeAt, countUnder, holdersOfLocations, listedPlaces, nameWithoutKey, packsWithPlaces, parentOf, pathTo, placesInside, rootsOf, type PackPlace } from '../modules/expedition/placeTree.ts';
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

/** How many of a level's places show before "Show N more" (hexes come by the hundred), as in the Place picker. */
const PAGE = 40;

export interface PlaceTreeProps {
  /** The packs' places. */
  places: readonly PackPlace[];
  /** The campaign's own places; those typed by name are in no Region, so they stand under World. */
  known: readonly Place[];
  /** The place whose path shows until a level is opened, and which the rows call "Party here"; `pack` null: no pack's. */
  here: { pack: PackPlace | null; id: string | null };
  isPicked: (place: TreePlace) => boolean;
  onPick: (place: TreePlace) => void;
  /** The level open until a tap opens another (#2254): a place's, or World. Left out: none, the path alone (End expedition). */
  opensAt?: PackPlace | 'world' | null;
  /** A level was opened by a tap. */
  onOpen?: () => void;
}

/** What `opensAt` takes to open the level that holds a place; World for none, or for one that no place holds. */
export const levelOf = (places: readonly PackPlace[], place: PackPlace | null | undefined): PackPlace | 'world' => (place && parentOf(places, place)) || 'world';

/** The path and the open level, each null when there is none to draw. */
export function usePlaceTree({ places, known, here, opensAt = null, isPicked, onPick, onOpen }: PlaceTreeProps): { path: ReactNode; level: ReactNode } {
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
  const up: Level[] = at === WORLD ? [] : at ? [WORLD, ...pathTo(places, at as PackPlace)] : [WORLD, ...(here.pack ? pathTo(places, here.pack) : [])];
  const path = listed.length > 0 && up.length > 0 ? <PlaceTrail up={up} inPlace onOpen={open} /> : null;
  if (!at) return { path, level: null };

  // World's rows are every pack's outermost places, then the places typed by name; any other level's are the places in
  // it, the place itself first where the party can be there too.
  const inside = at === WORLD ? packsWithPlaces(listed).flatMap((pack) => rootsOf(listed, pack.packId)) : placesInside(places, at as PackPlace);
  const itself = at !== WORLD && canBeAt(at as PackPlace, holders) ? (at as PackPlace) : null;
  const byName = at === WORLD ? known.filter((p) => !p.pack).sort((a, b) => a.name.localeCompare(b.name)) : [];
  const shown = whole ? inside : inside.slice(0, PAGE);
  const numbered = [itself, ...inside].some((p) => p?.key);
  const row = (p: PackPlace) => {
    const place: TreePlace = { kind: 'pack', place: p };
    return <PlaceRow key={`${p.packId} ${p.entryId}`} number={p.key} name={nameWithoutKey(p.key ?? '', p.name)} here={p === here.pack} picked={isPicked(place)} onOpen={() => onPick(place)} />;
  };
  const level = (
    <section aria-label={bareName(at)} className="place-tree" ref={section} tabIndex={-1}>
      <SectionHeading level={3}>{bareName(at)}</SectionHeading>
      <div className={`place-tree__level tile-surface${numbered ? '' : ' place-tree__level--plain'}`}>
        <PlaceRows>
          {itself && row(itself)}
          {shown.map((p) =>
            countUnder(places, p) > 0 ? <PlaceRow key={`${p.packId} ${p.entryId}`} number={p.key} name={nameWithoutKey(p.key ?? '', p.name)} here={partyIn.has(p)} into onOpen={() => open(p)} /> : row(p),
          )}
          {byName.map((p) => (
            <PlaceRow key={p.id} number={null} name={p.name} here={p.id === here.id} picked={isPicked({ kind: 'place', place: p })} onOpen={() => onPick({ kind: 'place', place: p })} />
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
  return { path, level };
}
