// Start expedition in a town, the GM's pop-up (#2254, #2255; docs/specs/town.md, TWN14; twn-17, twn-39, twn-41; mockups
// M70 to M73 and M137, approved 2026-12-28): the place, who goes, and Fast travel with its travel time on a known road.
// The place is picked in the tree of places, not in M70's columns with their search (Francis, 2026-12-29: `usePlaceTree`). The way of exploring is asked only where the pack marks none, with no words before it.
//   * Everybody goes at first; who is not picked stays where they are in their town, and their hirelings with them.
//   * Out of a town the Scene's own sheet stays as it is (`StartExpedition`); what a place says about a start is one hook.
//   * It changes nothing itself: `onStart` sends the one command.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { EXPLORING_CHOICES, type ExploringChoice } from '../modules/expedition/exploringChoice.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import { KNOWN_MOST } from '../modules/expedition/endPlaces.ts';
import { loadRecentPlaceRows, type Place } from '../modules/expedition/placePlay.ts';
import { ancestorsOf, canBeAt, holdersOfLocations, keyedName, placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { departAreaName } from '../modules/expedition/sceneTop.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useOnline } from '../ui/creation.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { useKeyboardCover } from '../ui/keyboardCover.ts';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { ButtonRow, SkeletonRows, Switch } from '../ui/parts.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { NewPlaceField, PlaceTile, transitWords, TRANSIT_DAYS_MAX, useLongList } from './EndExpedition.tsx';
import { circleInitials } from './partyCircles.ts';
import { PartyCircle } from './PartyCircle.tsx';
import { levelOf, usePlaceTree, WORLD_NAME } from './PlaceTree.tsx';
import { PlacesNotRead, START_EXPEDITION, useStartWhere, type StartPick } from './StartExpedition.tsx';
import './TownStart.css';
import { OFFLINE_AGAIN } from './shopRows.ts';
import { usePhone } from './useWide.ts';

export const TOWN_START_WORDS = {
  pickPlace: { title: 'Pick a Location first', why: 'An expedition starts at a Location.' },
  pickWho: { title: 'Nobody goes yet', why: 'Pick at least one character.' },
  noTown: { title: 'No town to stay in', why: 'Only a character in a town can stay behind.' },
  cant: "Can't start yet",
  typed: { title: 'Pick a listed place', why: 'Fast travel goes to a place that is there already.' },
  offline: { title: OFFLINE_AGAIN, why: '' },
} as const;

/** A character in play, as its circle shows it. */
export interface Goer {
  id: string;
  name: string;
  portraitAssetId: string | null;
  /** Whether they are in a town, so they can stay there. */
  inTown: boolean;
}

/** What Start starts here. `who`: null when everybody goes; `days`: the time on a known road, null without Fast travel. */
export interface TownStartPick extends StartPick {
  who: string[] | null;
  days: number | null;
}

export interface TownStartProps {
  db: Db;
  campaignId: string;
  /** The setting's modes; null until the campaign's rules are read. */
  modes: readonly Mode[] | null;
  /** The campaign's places at hand, newest first: Recently visited, and all there is until more are read, and offline. */
  recent: readonly Place[];
  /** The town that the party leaves, by its place in the campaign. */
  townId: string | null;
  people: readonly Goer[];
  /** The place picked already, by its id: the one a player suggested. */
  firstId?: string | null;
  onReadRules: () => void;
  /** Answers when the start is saved, or refused. */
  onStart: (pick: TownStartPick) => Promise<void>;
  onClose: () => void;
}

const NONE: readonly PackPlace[] = [];

export function TownStart({ db, campaignId, modes, recent, townId, people, firstId = null, onReadRules, onStart, onClose }: TownStartProps) {
  /** The GM's own pick; undefined until a tap. */
  const [chosen, setPlace] = useState<StartPick['place'] | null>();
  /** The campaign's places; null until read. */
  const [read, setRead] = useState<readonly Place[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadRecentPlaceRows(db, campaignId, KNOWN_MOST)
      .catch(() => [])
      .then((rows) => live && setRead(rows));
    return () => {
      live = false;
    };
  }, [db, campaignId]);
  const known = read?.length ? read : recent;
  const town = known.find((p) => p.id === townId) ?? null;
  const first = known.find((p) => p.id === firstId) ?? null;
  const place: StartPick['place'] | null = chosen === undefined ? first && { kind: 'place', place: first } : chosen;
  /** The GM's own tap on a way of exploring; a place picked after it starts the row again. */
  const [tapped, setTapped] = useState<ExploringChoice | null>(null);
  const [staying, setStaying] = useState<ReadonlySet<string>>(new Set());
  const [fast, setFast] = useState(false);
  const [days, setDays] = useState(1);
  const sending = useRef(false);
  const phone = usePhone();
  const online = useOnline();
  const blocked = useBlockedSheet();
  const list = useRef<HTMLDivElement>(null);
  const long = useLongList(list);
  useKeyboardCover();
  const { places, from, way, marked, failed, again, pick } = useStartWhere({ db, campaignId, modes, place, tapped, onReadRules });

  const waits = places === null || read === null;
  const all = waits ? NONE : places;
  const packOf = (p: Place | null) => (p?.pack ? placeOf(all, p.pack.packId, p.pack.entryId) : undefined);
  /** The place typed under New place; null while it is a button. */
  const typed = place?.kind === 'other' ? place.name : null;
  const choose = (picked: StartPick['place']) => {
    setPlace(picked);
    setTapped(null);
  };
  /** One place, however it was picked: the pack's, or the campaign's own made from it. */
  const isPicked = (one: StartPick['place']) => {
    if (!place || one.kind === 'other' || place.kind === 'other') return false;
    const pack = one.kind === 'pack' ? one.place : packOf(one.place);
    return pack ? pack === from : one.kind === 'place' && place.kind === 'place' && one.place.id === place.place.id;
  };
  // It opens on the places round the town, or round the one a player suggested; nothing is picked but by a tap.
  const tree = usePlaceTree({
    places: all,
    known: waits ? [] : known,
    here: { pack: packOf(town) ?? null, id: town?.id ?? null },
    opensAt: waits ? null : levelOf(all, packOf(first ?? town)),
    isPicked,
    onPick: choose,
  });
  // Not the town, nor a place in it, nor an Area that only holds Locations: the party leaves for none of them.
  const holders = useMemo(() => holdersOfLocations(all), [all]);
  const visited = recent.filter((p) => {
    const pack = packOf(p);
    return p.id !== townId && (!pack || (canBeAt(pack, holders) && !ancestorsOf(all, pack).some((over) => over === packOf(town))));
  });

  const initials = useMemo(() => circleInitials(people), [people]);
  const going = people.filter((p) => !staying.has(p.id));
  const change = (person: Goer, button: Element) => {
    if (!staying.has(person.id) && !person.inTown) return blocked.explain(TOWN_START_WORDS.noTown.title, TOWN_START_WORDS.noTown.why, button);
    setStaying((now) => {
      const next = new Set(now);
      if (!next.delete(person.id)) next.add(person.id);
      return next;
    });
  };

  const begin = (button: Element) => {
    if (sending.current) return;
    const stop = ({ title, why }: { title: string; why: string }) => blocked.explain(title, why, button);
    const picked = typed !== null && !typed.trim() ? null : pick();
    if (!picked) return stop(TOWN_START_WORDS.pickPlace);
    if (people.length > 0 && going.length === 0) return stop(TOWN_START_WORDS.pickWho);
    if (fast && typed !== null) return stop(TOWN_START_WORDS.typed);
    if (!online) return stop(TOWN_START_WORDS.offline);
    if ('why' in picked) return stop({ title: TOWN_START_WORDS.cant, why: picked.why });
    sending.current = true;
    void onStart({ ...picked, who: going.length < people.length ? going.map((p) => p.id) : null, days: fast ? days : null }).finally(() => {
      sending.current = false;
    });
  };

  const travelTime = fast && (
    <div className="town-start__time">
      <span className="town-start__name" aria-hidden="true">
        Travel time
      </span>
      <LimitStepper
        label="Travel time"
        value={days}
        min={0}
        max={TRANSIT_DAYS_MAX}
        figure={transitWords(days)}
        onChange={setDays}
        atLeast={{ title: 'No time is the least.' }}
        atMost={{ title: `${TRANSIT_DAYS_MAX} days at most.` }}
      />
    </div>
  );
  // Beside the switch; on a phone a row of its own over it.
  const beside = !phone;

  return (
    <>
      <BookFacesScope.Provider value>
        <SheetScope.Provider value>
          <Dialog label={START_EXPEDITION} firstRow={<TreeHead path={tree.path} level={tree.level} />} onClose={onClose}>
            <div className="town-start book-faces">
              <div className={`town-start__list${long ? ' town-start__list--long' : ''}${tree.path ? '' : ' town-start__list--world'}`} ref={list}>
                {failed && <PlacesNotRead onAgain={again} />}
                {waits && !failed && <SkeletonRows rows={5} label="Loading the places" />}
                {tree.level}
                {!waits && visited.length > 0 && (
                  <section aria-label="Recently visited">
                    <SectionHeading level={3}>Recently visited</SectionHeading>
                    <div className="end-list__tiles">
                      {visited.map((p) => {
                        const pack = packOf(p);
                        const one = { kind: 'place', place: p } as const;
                        return <PlaceTile key={p.id} name={pack ? keyedName(pack.key, pack.name) : p.name} line={pack ? (departAreaName(all, pack) ?? '') : p.pack ? '' : 'Added by you'} picked={isPicked(one)} onPick={() => choose(one)} />;
                      })}
                    </div>
                  </section>
                )}
                {!waits &&
                  (typed !== null ? (
                    <NewPlaceField value={typed} focus onChange={(name) => choose({ kind: 'other', name })} />
                  ) : (
                    <button type="button" className="end-place tile-surface" onClick={() => choose({ kind: 'other', name: '' })}>
                      <span className="end-place__words end-place__name">New place</span>
                      <Icon name="plus" size={24} />
                    </button>
                  ))}
                {way && !marked && (typed === null || typed.trim()) && <ButtonRow label="Way of exploring" options={EXPLORING_CHOICES} value={way} onChange={setTapped} />}
              </div>
              {people.length > 0 && (
                <div className="town-start__who" role="group" aria-label="Who goes">
                  {people.map((p) => (
                    <WhoGoes key={p.id} db={db} campaignId={campaignId} person={p} initials={initials.get(p.id) ?? ''} goes={!staying.has(p.id)} onChange={change} />
                  ))}
                </div>
              )}
              {!beside && travelTime}
            </div>
            <div className="dialog__actions dialog__actions--switch">
              <div className="town-start__fast">
                <Switch on={fast} label="Fast travel" onChange={setFast} />
                {beside && travelTime}
              </div>
              <button type="button" className="button-primary" onClick={(event) => begin(event.currentTarget)}>
                <Icon name="campfire" size={24} />
                Start
              </button>
            </div>
          </Dialog>
        </SheetScope.Provider>
        {blocked.sheet}
      </BookFacesScope.Provider>
    </>
  );
}

/** The tree's path in the pop-up's first row; while World is open, its name (`start-world`). */
export const TreeHead = ({ path, level }: { path: ReactNode; level: ReactNode }) => path ?? (level ? <SectionHeading level={3}>{WORLD_NAME}</SectionHeading> : <span />);

function WhoGoes({ db, campaignId, person, initials, goes, onChange }: { db: Db; campaignId: string; person: Goer; initials: string; goes: boolean; onChange: (person: Goer, button: Element) => void }) {
  const circle = useRef<HTMLSpanElement>(null);
  return (
    <span ref={circle} className="town-start__person">
      <PartyCircle
        db={db}
        campaignId={campaignId}
        name={person.name}
        initials={initials}
        portraitAssetId={person.portraitAssetId}
        light={null}
        label={person.name}
        toggle={{ chosen: goes }}
        onOpen={() => onChange(person, circle.current!)}
      />
    </span>
  );
}
