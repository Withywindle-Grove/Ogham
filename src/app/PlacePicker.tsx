// The place picker (docs/06 Components "Place picker"; M8b slice 0; #2503, the drawing `place-tree`, approved 2026-12-29).
// One body for Start expedition's Where, a new campaign's first Scene, the GM's Somewhere else ("Where now?") and the
// Travel card's Place. From the top:
//   * the tree of places (`usePlaceTree`): the path as links, World first, and the level that is open under it. Start
//     opens the level of the place picked, else of the place last played, else World; the others show the path of the
//     party's place alone, or World where the party is at no pack's place;
//   * Near here (the party's place's own places, then its neighbours), not on Start;
//   * Recently visited (the campaign's places, newest first);
//   * New place: a typed name on a step of its own, with Move on, unnamed where the caller allows it.
// Locations only (p2p-2): an Area or a Region that holds Locations is never a row to pick; an Area that names an arrival
// place has Arrive (EB2, elb-1). A tap picks at once: the caller closes the picker, and there is no main button. The
// packs' places are a few fields of each entry, read once per campaign (the GM's device alone reads them).
// States: loading, no pack with places, offline, not read.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadPackPlaces, type Place } from '../modules/expedition/placePlay.ts';
import { PLACE_NAME_MAX } from '../modules/expedition/play.ts';
import { countUnder, holdersOfLocations, keyedName, listedPlaces, nearHere, placeLine, placeOf, wordsFor, type PackPlace } from '../modules/expedition/placeTree.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { Note, SkeletonRows } from '../ui/parts.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { PlaceTile, useLongList } from './EndExpedition.tsx';
import { bareName } from './FindPlace.tsx';
import { ADDED_BY_YOU, levelOf, TreeHead, usePlaceTree, type TreePlace } from './PlaceTree.tsx';
import './PlacePicker.css';

/** Behind the ⓘ when no pack lists places (#1133 C-61). */
export const PLACES_HOW = 'Type one, or attach an adventure or a region in the Rules library.';

/** What the picker gives back: a place the campaign has, a pack's place (to make or find), a typed name, or unnamed. */
export type PickedPlace = { kind: 'place'; place: Place } | { kind: 'pack'; place: PackPlace } | { kind: 'other'; name: string } | { kind: 'unnamed' };

/** The words for a campaign place: a pack place's words, or the typed name. */
export function placeWords(place: Pick<Place, 'name' | 'pack'>, packPlaces: readonly PackPlace[] | null): string {
  const from = place.pack && packPlaces ? placeOf(packPlaces, place.pack.packId, place.pack.entryId) : undefined;
  return from ? wordsFor(packPlaces!, from) : place.name;
}

export interface PlacePickerProps {
  /** The attached packs' places; null while loading; 'error' when they couldn't be read. */
  places: readonly PackPlace[] | null | 'error';
  /** The campaign's places named or picked before, newest first. */
  recent: readonly Place[];
  /** Where the group is now: its path shows, and Near here comes from it. */
  current: Place | null;
  /** It asks where to start: a level is open at once, the place picked is ticked, and there is no Near here. */
  start?: boolean;
  /** The place picked already (Start). */
  picked?: PackPlace | null;
  /** The device is offline (a pack's list needs a connection the first time). */
  offline?: boolean;
  /** The caller allows "Move on, unnamed" (Where now?). */
  allowUnnamed?: boolean;
  onPick: (picked: PickedPlace) => void;
}

const NONE: readonly PackPlace[] = [];

/**
 * The picker's two parts: `path` stands in the pop-up's first row or under its title, `body` under it. `reset` puts
 * the picker back as it opens, for a pop-up that stays when the picker goes.
 */
export function usePlacePicker({ places, recent, current, start = false, picked = null, offline = false, allowUnnamed = false, onPick }: PlacePickerProps): { path: ReactNode; body: ReactNode; reset: () => void } {
  const [typing, setTyping] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const long = useLongList(list);
  const all = places && places !== 'error' ? places : NONE;
  const read = all !== NONE;
  const holders = useMemo(() => holdersOfLocations(all), [all]);
  const packOf = (p: Place | null | undefined) => (p?.pack ? placeOf(all, p.pack.packId, p.pack.entryId) : undefined);
  const here = start ? null : (packOf(current) ?? null);
  const last = picked ?? recent.map(packOf).find((p) => p) ?? null;
  const listed = useMemo(() => listedPlaces(all), [all]);
  const none = read && listed.length === 0;
  /** The place picked holds places (a hex, a town): its row is the first of its own level. */
  const holdsItself = !!picked && !holders.has(picked) && countUnder(listed, picked) > 0;
  const pickPack = (place: PackPlace) => onPick({ kind: 'pack', place });
  const isPicked = (one: TreePlace) => {
    const pack = one.kind === 'pack' ? one.place : packOf(one.place);
    return !!pack && pack.packId === picked?.packId && pack.entryId === picked.entryId;
  };
  const tree = usePlaceTree({
    places: all,
    known: none ? [] : recent,
    here: { pack: here, id: start ? null : (current?.id ?? null) },
    opensAt: !read || none || here ? null : start ? (holdsItself ? picked : levelOf(listed, last)) : 'world',
    ...(start ? { isPicked } : {}),
    onPick,
    onArrive: pickPack,
    locationsOnly: true,
  });

  // Opened again, the ticked row is in the middle of the list, so that the list is seen to go on. Once.
  useEffect(() => {
    if (read) list.current?.querySelector('.place-tree [aria-pressed="true"]')?.scrollIntoView?.({ block: 'center' });
  }, [read]);

  const pickTyped = (typed: PickedPlace) => {
    setTyping(false);
    onPick(typed);
  };
  const reset = () => {
    setTyping(false);
    tree.close();
  };
  if (typing) return { path: start ? <span /> : null, body: <NewPlace allowUnnamed={allowUnnamed} onPick={pickTyped} onBack={() => setTyping(false)} />, reset };

  const near = start ? [] : nearHere(all, here).filter((p) => !holders.has(p));
  // Never an Area or a Region that the party stood at before, where its pack gives Locations.
  const visited = recent.filter((p) => {
    const pack = packOf(p);
    return p.id !== current?.id && !(pack && holders.has(pack));
  });
  const visitedPacks = visited.flatMap((p) => packOf(p) ?? []);
  /** A tile's name; with its map number where another tile of its list reads the same. */
  const named = (tiles: readonly PackPlace[], p: PackPlace) => (tiles.some((one) => one !== p && bareName(one) === bareName(p) && placeLine(all, one, true) === placeLine(all, p, true)) ? keyedName(p.key, p.name) : bareName(p));
  // On Start the rows alone stand there until the packs' places are read: nothing moves under a tap.
  const waiting = start && places === null && !offline;
  return {
    reset,
    path: start ? <TreeHead path={tree.path} level={tree.level} /> : tree.path,
    body: (
      <div className={`place-list book-faces${long ? ' place-list--long' : ''}${start && !tree.path ? ' place-list--world' : ''}`} ref={list}>
        {offline && <Note tone="info">You're offline. Recently visited places and New place still work; a pack's list needs a connection the first time.</Note>}
        {places === null && !offline && <SkeletonRows rows={2} label="Loading your packs' places" />}
        {places === 'error' && <Note tone="warning">Your packs' places couldn't be read. Check your connection and try again.</Note>}
        {none && (
          // #1133 C-61 (Francis, 2026-12-19): the fact stays; how to get places is behind an ⓘ.
          <p className="place-list__none">
            <WithInfo info={<InfoWords title="Places from your packs" words={PLACES_HOW} />}>None of this campaign's packs lists places.</WithInfo>
          </p>
        )}
        {tree.level}
        {near.length > 0 && (
          <section aria-label="Near here">
            <SectionHeading level={3}>Near here</SectionHeading>
            <div className="end-list__tiles">
              {near.map((p) => (
                <PlaceTile key={`${p.packId} ${p.entryId}`} name={named(near, p)} line={placeLine(all, p, true)} onPick={() => pickPack(p)} />
              ))}
            </div>
          </section>
        )}
        {!waiting && visited.length > 0 && (
          <section aria-label="Recently visited">
            <SectionHeading level={3}>Recently visited</SectionHeading>
            <div className="end-list__tiles">
              {visited.map((p) => {
                const pack = packOf(p);
                const one = { kind: 'place', place: p } as const;
                return (
                  <PlaceTile
                    key={p.id}
                    name={pack ? (start ? keyedName(pack.key, pack.name) : named(visitedPacks, pack)) : p.name}
                    line={pack ? placeLine(all, pack, !start) : p.pack ? '' : ADDED_BY_YOU}
                    picked={start ? isPicked(one) : undefined}
                    onPick={() => onPick(one)}
                  />
                );
              })}
            </div>
          </section>
        )}
        {!waiting && (
          <button type="button" className="end-place tile-surface" onClick={() => setTyping(true)}>
            <span className="end-place__words end-place__name">New place</span>
            <Icon name="plus" size={24} />
          </button>
        )}
      </div>
    ),
  };
}

/** The picker's two parts, one over the other (the gallery's specimen). */
export function PlacePickerBody(props: PlacePickerProps) {
  const { path, body } = usePlacePicker(props);
  return (
    <>
      {path}
      {body}
    </>
  );
}

/** New place's own step: a typed name, Set place (or Move on, unnamed where allowed), and the way back to the list. */
function NewPlace({ allowUnnamed, onPick, onBack }: { allowUnnamed: boolean; onPick: (picked: PickedPlace) => void; onBack: () => void }) {
  const [other, setOther] = useState('');
  const field = useId();
  const name = other.trim();
  // With no name typed (and no "Move on, unnamed"), Set place stays a button and says why (hard rule 7; the audit's finding 3).
  const blocked = useBlockedSheet();
  const set = () => {
    if (name) onPick({ kind: 'other', name });
    else if (allowUnnamed) onPick({ kind: 'unnamed' });
    else blocked.explain("Can't set the place", 'Type a name first.');
  };
  return (
    <div className="place-pick">
      <label className="field" htmlFor={field}>
        <span className="label">A place that isn't listed</span>
        <input id={field} className="field__input place-pick__field" aria-label="A place that isn't listed" value={other} maxLength={PLACE_NAME_MAX} autoComplete="off" onChange={(e) => setOther(e.target.value)} />
      </label>
      <div className="dialog__actions">
        {/* #1133 C-20 (Francis, 2026-12-19): the back arrow and the pin at the left of the words. */}
        <button type="button" className="button-secondary" onClick={onBack}>
          <Icon name="back" size={20} />
          Back to the list
        </button>
        <button type="button" className="button-primary" onClick={set}>
          <Icon name="pin" size={20} />
          {name ? 'Set place' : allowUnnamed ? 'Move on, unnamed' : 'Set place'}
        </button>
      </div>
      {blocked.sheet}
    </div>
  );
}

/**
 * The picker as a pop-up of its own, which reads the attached packs' places once per campaign. `title`: "Where are we?"
 * (Set place) or "Where now?"; on Start it is the spoken name alone, and the path stands in its place (std-34).
 */
export function PlacePicker({ db, campaignId, title, ...rest }: Omit<PlacePickerProps, 'places' | 'offline'> & { db: Db; campaignId: string; title: string; onClose: () => void }) {
  const { onClose, ...asks } = rest;
  const [places, setPlaces] = useState<PlacePickerProps['places']>(null);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  useEffect(() => {
    let live = true;
    void loadPackPlaces(db, campaignId).then((found) => live && setPlaces(found ?? 'error'));
    return () => {
      live = false;
    };
  }, [db, campaignId]);
  const { path, body } = usePlacePicker({ ...asks, places, offline: offline && places === null });
  return (
    <BookFacesScope.Provider value>
      <Dialog label={title} firstRow={asks.start ? path : undefined} onClose={onClose} wide>
        {!asks.start && path}
        {body}
      </Dialog>
    </BookFacesScope.Provider>
  );
}
