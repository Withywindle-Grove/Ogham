// End expedition, the GM's pop-up away from a town (#2496; docs/specs/town.md, TWN6; the drawing `near-and-tree`,
// approved 2026-12-29, in place of page 87's frame 87-D1): where the party ends up, and the days the way there took. The
// nearest place is picked as it opens (`nearToEnd`); the path over the list opens a level of the packs' places under it.
// In a town there is no pop-up: it ends there at once. What follows the end (the end card) is the screen's.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Db } from '../core/supabase.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { endPlaceLine, loadEndPlaces, type EndPlaces } from '../modules/expedition/endPlaces.ts';
import { isSettlement, type Place } from '../modules/expedition/placePlay.ts';
import { placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { PLACE_NAME_MAX } from '../modules/expedition/play.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { useKeyboardCover } from '../ui/keyboardCover.ts';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { Note, SkeletonRows } from '../ui/parts.tsx';
import { searchDone } from '../ui/searchDone.ts';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { bareName } from './FindPlace.tsx';
import type { PickedPlace } from './PlacePicker.tsx';
import { usePlaceTree } from './PlaceTree.tsx';
import './EndExpedition.css';

export const END_EXPEDITION = 'End expedition';
export const WHERE_TO_END = 'Where does the party end up?';

/** The most days on the way; a longer one is Advance time's. */
export const TRANSIT_DAYS_MAX = 99;
/** "No time" at 0, "1 day", "2 days". */
export const transitWords = (days: number): string => (days === 0 ? 'No time' : days === 1 ? '1 day' : `${days} days`);
/** End expedition tapped with no place picked. */
export const PICK_WHERE_FIRST = { title: 'Pick a place first', words: 'The expedition ends at a place.' } as const;

/** "unnamed" is never picked here. */
export type EndPlace = Exclude<PickedPlace, { kind: 'unnamed' }>;

export interface EndExpeditionProps {
  db: Db;
  campaignId: string;
  /** The campaign's places at hand, newest first: Recently visited until more are read, and offline. */
  recent: readonly Place[];
  /** Where the party is now. */
  current: Place | null;
  /** The setting's time lengths, for the shortest way. */
  units: TimeUnits;
  /** The picked place, and the days on the way. */
  onEnd: (place: EndPlace, days: number) => void;
  onClose: () => void;
}

/** Recently visited has two rows at most. */
const RECENT_MOST = 2;
/** A longer name is never tried on the main button. */
const BUTTON_NAME_MAX = 24;

/** Whether the list holds more than it shows, so it takes the hair line under it. */
export function useLongList(list: RefObject<HTMLElement | null>): boolean {
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1);
    measure();
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    size?.observe(el);
    for (const part of el.children) size?.observe(part);
    return () => size?.disconnect();
  });
  return long;
}

/** The main button's words: the picked place's name, until it is seen to break in two lines there. */
function useEndWords(button: RefObject<HTMLElement | null>, name: string | null): string {
  const [tried, setTried] = useState<{ name: string | null; lines: number } | null>(null);
  const breaks = tried !== null && tried.name === name && tried.lines > 1;
  const words = name && name.length <= BUTTON_NAME_MAX && !breaks ? `End at ${name}` : END_EXPEDITION;
  useLayoutEffect(() => {
    const text = [...(button.current?.childNodes ?? [])].find((node) => node.nodeType === Node.TEXT_NODE);
    if (!text || words === END_EXPEDITION) return;
    const measure = () => {
      const line = document.createRange();
      line.selectNodeContents(text);
      setTried({ name, lines: line.getClientRects?.().length ?? 1 });
    };
    measure();
  }, [button, name, words]);
  return words;
}

/** New place's field: kept in view while the keyboard comes up. `focus`: the GM's own tap opened it. */
export function NewPlaceField({ value, focus, onChange }: { value: string; focus: boolean; onChange: (name: string) => void }) {
  const field = useRef<HTMLLabelElement>(null);
  useEffect(() => {
    const seen = window.visualViewport;
    const show = () => field.current?.contains(document.activeElement) && field.current.scrollIntoView?.({ block: 'nearest' });
    if (focus) field.current?.querySelector('input')?.focus();
    show();
    seen?.addEventListener('resize', show);
    return () => seen?.removeEventListener('resize', show);
  }, [focus]);
  return (
    <label className="end-list__field" ref={field}>
      <span className="label">New place</span>
      <input className="field__input" {...searchDone} autoComplete="off" maxLength={PLACE_NAME_MAX} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

/** A place to pick, one tile: its name over what it is and its Region. */
export function PlaceTile({ name, line, picked, onPick }: { name: string; line: string; picked?: boolean | undefined; onPick: () => void }) {
  return (
    <button type="button" className="end-place tile-surface" aria-pressed={picked} onClick={onPick}>
      <span className="end-place__words">
        <span className="end-place__name">{name}</span> {line && <span className="end-place__line">{line}</span>}
      </span>
      {picked && <Icon name="tick" size={24} />}
    </button>
  );
}

export function EndExpedition({ db, campaignId, recent, current, units, onEnd, onClose }: EndExpeditionProps) {
  const [read, setRead] = useState<EndPlaces | null | 'failed'>(null);
  /** The GM's own tap; until then the nearest place is the pick. */
  const [tapped, setTapped] = useState<EndPlace | null>(null);
  /** The name typed under New place; null while it is a button. */
  const [typed, setTyped] = useState<string | null>(null);
  const [days, setDays] = useState(0);
  /** The list's height as the GM first used it, when the places came only after that: no button moves under the finger. */
  const [kept, setKept] = useState<number | null>(null);
  const used = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const blocked = useBlockedSheet();
  useKeyboardCover();

  const [packId, entryId] = [current?.pack?.packId, current?.pack?.entryId];
  // The setting's lengths as the pop-up opened: a new copy of them on each draw of the Scene reads nothing again.
  const [lengths] = useState(units);
  useEffect(() => {
    let live = true;
    void loadEndPlaces(db, campaignId, packId && entryId ? { packId, entryId } : null, lengths).then((found) => {
      if (!live) return;
      if (used.current) setKept((height) => height ?? list.current?.offsetHeight ?? null);
      setRead(found ?? 'failed');
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, packId, entryId, lengths]);

  const found = read === 'failed' ? null : read;
  const all = useMemo(() => found?.places ?? [], [found]);
  const here = packId && entryId ? (placeOf(all, packId, entryId) ?? null) : null;
  const near = found?.near.places ?? [];
  const known = found?.known.length ? found.known : recent;

  const packPlaceOf = (place: Place) => (place.pack ? placeOf(all, place.pack.packId, place.pack.entryId) : undefined);
  /** One key for one place, however it was picked: a pack's place, the campaign's place made from it, or a typed one. */
  const keyOf = (place: EndPlace) => {
    if (place.kind === 'other') return null;
    const pack = place.kind === 'pack' ? place.place : (packPlaceOf(place.place) ?? place.place.pack);
    return pack ? `${pack.packId}\n${pack.entryId}` : place.kind === 'place' ? place.place.id : null;
  };
  const nameOf = (place: EndPlace) => {
    if (place.kind === 'other') return place.name;
    const pack = place.kind === 'pack' ? place.place : packPlaceOf(place.place);
    return pack ? bareName(pack) : place.place.name;
  };
  const asPack = (place: PackPlace): EndPlace => ({ kind: 'pack', place });
  const asPlace = (place: Place): EndPlace => ({ kind: 'place', place });

  const name = typed?.trim();
  const nearest = found?.near.pick ? asPack(found.near.pick) : null;
  const place: EndPlace | null = name ? { kind: 'other', name } : (tapped ?? nearest);
  const words = useEndWords(button, place && nameOf(place));
  const pickedKey = place && keyOf(place);
  const isPicked = (one: EndPlace) => pickedKey !== null && keyOf(one) === pickedKey;
  const pick = (one: EndPlace) => {
    used.current = true;
    setTapped(one);
    setTyped(null);
  };
  const type = (words: string) => {
    used.current = true;
    setTyped(words);
  };

  const nearKeys = new Set(near.map((p) => keyOf(asPack(p))));
  // The campaign's own rows do not say that the pack marks a place a settlement: the pack's place does.
  const isTown = (p: Place) => isSettlement(p) || !!packPlaceOf(p)?.settlement;
  const visited = known.filter((p) => p.id !== current?.id && (isTown(p) || !p.pack) && !nearKeys.has(keyOf(asPlace(p)))).slice(0, RECENT_MOST);
  const lineOf = (p: Place) => {
    const pack = packPlaceOf(p);
    return pack ? endPlaceLine(all, pack) : p.pack ? (p.settlement?.size ?? '') : 'Added by you';
  };

  const tree = usePlaceTree({ places: all, known, here: { pack: here, id: current?.id ?? null }, isPicked, onPick: pick, onOpen: () => (used.current = true) });

  // With nothing to pick from, New place is a field from the start.
  const nothing = read !== null && near.length === 0 && visited.length === 0 && !tree.level;
  const long = useLongList(list);
  return (
    <>
      <BookFacesScope.Provider value>
        <SheetScope.Provider value>
          <Dialog label={WHERE_TO_END} onClose={onClose}>
            <div className="end-expedition book-faces">
              {tree.path}
              <div className={`end-list${long ? ' end-list--long' : ''}`} ref={list} style={kept === null ? undefined : { blockSize: `${kept}px` }}>
                {read === 'failed' && <Note tone="warning">Your packs' places couldn't be read. Check your connection and try again.</Note>}
                {tree.level}
                {(near.length > 0 || (read === null && packId)) && (
                  <section aria-label="Near here">
                    <SectionHeading level={3}>Near here</SectionHeading>
                    <div className="end-list__tiles">
                      {read === null ? (
                        <div className="end-list__waiting">
                          <SkeletonRows rows={2} label="Loading the places near here" />
                        </div>
                      ) : (
                        near.map((p) => <PlaceTile key={p.entryId} name={bareName(p)} line={endPlaceLine(all, p)} picked={isPicked(asPack(p))} onPick={() => pick(asPack(p))} />)
                      )}
                    </div>
                  </section>
                )}
                {visited.length > 0 && (
                  <section aria-label="Recently visited">
                    <SectionHeading level={3}>Recently visited</SectionHeading>
                    <div className="end-list__tiles">
                      {visited.map((p) => (
                        <PlaceTile key={p.id} name={nameOf(asPlace(p))} line={lineOf(p)} picked={isPicked(asPlace(p))} onPick={() => pick(asPlace(p))} />
                      ))}
                    </div>
                  </section>
                )}
                {typed !== null || nothing ? (
                  <NewPlaceField value={typed ?? ''} focus={typed !== null} onChange={type} />
                ) : (
                  <button type="button" className="end-place tile-surface" onClick={() => type('')}>
                    <span className="end-place__words end-place__name">New place</span>
                    <Icon name="plus" size={24} />
                  </button>
                )}
              </div>
              <div className="end-expedition__transit">
                <span className="end-expedition__name" aria-hidden="true">
                  Transit time
                </span>
                <LimitStepper
                  label="Transit time"
                  value={days}
                  min={0}
                  max={TRANSIT_DAYS_MAX}
                  figure={transitWords(days)}
                  onChange={setDays}
                  atLeast={{ title: 'No time is the least.' }}
                  atMost={{ title: `${TRANSIT_DAYS_MAX} days at most.`, why: 'Use Advance time for a longer way.' }}
                />
              </div>
            </div>
            <div className="dialog__actions">
              <button type="button" className="button-secondary" onClick={onClose}>
                <Icon name="cancel" size={24} />
                Cancel
              </button>
              <button
                ref={button}
                type="button"
                className="button-primary"
                onClick={(event) => (place ? onEnd(place, days) : blocked.explain(PICK_WHERE_FIRST.title, PICK_WHERE_FIRST.words, event.currentTarget))}
              >
                <Icon name="exit-door" size={24} />
                {words}
              </button>
            </div>
          </Dialog>
        </SheetScope.Provider>
      </BookFacesScope.Provider>
      {blocked.sheet}
    </>
  );
}
