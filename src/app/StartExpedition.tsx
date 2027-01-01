// Start expedition, the GM's sheet (scene-build SB2, scn-9; #1695; page 97, frames 97-G55 and 97-H17, approved
// 2026-12-22; on a marked place no Way of exploring row; no title, #1745). It asks Where, and the way of exploring only
// where neither the place nor one above it has the pack's mark. That row has four choices and no words before it (#2296,
// approved 2026-12-27); it starts on what the place says (`startWayOf`), so Start needs no answer to it. The row is not
// shown, and Start says so, until the campaign's rules, the packs' places, the GM's earlier choices and, where they decide,
// the place's ways on are read (#1227): never a guess. "Who goes" comes with the settlement loop (SM2).
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { EXPLORING_CHOICES, type ExploringChoice } from '../modules/expedition/exploringChoice.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import { hasWayOn } from '../modules/expedition/moveOnWays.ts';
import { loadPackPlaces, type Place } from '../modules/expedition/placePlay.ts';
import { keyedName, placeOf, wordsFor, type PackPlace } from '../modules/expedition/placeTree.ts';
import { departAreaName } from '../modules/expedition/sceneTop.ts';
import { loadKnownWays, startModeOf, startWayOf, type KnownWays } from '../modules/expedition/startWhere.ts';
import type { WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon, StepIcon } from '../ui/icons.tsx';
import { ButtonRow, Note } from '../ui/parts.tsx';
import type { StartPlace } from './firstPlace.ts';
import { PlacePicker } from './PlacePicker.tsx';
import './StartExpedition.css';

export const START_EXPEDITION = 'Start expedition';

/** What Start starts: "unnamed" is never picked here. */
export interface StartPick {
  place: StartPlace;
  /** The place's words, as the toast and the heading say them. */
  words: string;
  mode: Mode;
  /** The GM's tap on a way of exploring, kept for the place in the same request; null with no tap, for Point to point (the mode says it), or where the pack's mark covers it. */
  exploration: WayOfExploring | null;
}

type Read = { places: readonly PackPlace[]; ways: KnownWays };

export interface StartExpeditionProps {
  db: Db;
  campaignId: string;
  /** The setting's modes; null until the campaign's rules are read. */
  modes: readonly Mode[] | null;
  /** The campaign's places, newest first. */
  recent: readonly Place[];
  /** The place picked already, on a new campaign's first Scene (#2381). */
  first?: StartPick['place'] | null;
  /** Asks for the campaign's rules again: Start was tapped before they are read. */
  onReadRules: () => void;
  onStart: (pick: StartPick) => void;
  onClose: () => void;
}

/**
 * What a picked place says about a start: its words, and the way of exploring and the mode it starts in. Start
 * expedition's sheet and a new campaign's first Scene (#2381) both read it here. `tapped`: the GM's own tap on a way.
 */
export function useStartWhere({ db, campaignId, modes, place, tapped, onReadRules }: Pick<StartExpeditionProps, 'db' | 'campaignId' | 'modes' | 'onReadRules'> & { place: StartPick['place'] | null; tapped: ExploringChoice | null }) {
  const [read, setRead] = useState<Read | null | 'failed'>(null);
  /** Whether the place `of` has a way on; null: it couldn't be read. */
  const [waysOn, setWaysOn] = useState<{ of: string; has: boolean | null } | null>(null);
  const [tries, setTries] = useState(0);

  const load = useCallback(
    () => Promise.all([loadPackPlaces(db, campaignId), loadKnownWays(db, campaignId)]).then(([places, ways]): Read | 'failed' => (places && ways ? { places, ways } : 'failed')),
    [db, campaignId],
  );
  useEffect(() => {
    let live = true;
    void load().then((found) => live && setRead(found));
    return () => {
      live = false;
    };
  }, [load]);

  const known = read === 'failed' ? null : read;
  const places = known?.places ?? [];
  const from = !place || place.kind === 'other' ? undefined : place.kind === 'pack' ? place.place : place.place.pack ? placeOf(places, place.place.pack.packId, place.place.pack.entryId) : undefined;
  const shown = !place ? null : from ? { name: keyedName(from.key, from.name), area: departAreaName(places, from) } : { name: place.kind === 'other' ? place.name : place.place.name, area: null };
  const start = place && known && modes ? startWayOf(place.kind === 'pack' ? { pack: place.place } : place.kind === 'place' ? { placeId: place.place.id } : { typed: place.name }, places, known.ways) : null;
  // Where the place's ways on decide, they are read for it; the row waits for them.
  const leaving = start?.waysOn ?? null;
  const leavingKey = leaving && JSON.stringify([leaving.packId, leaving.entryId, leaving.placeId]);
  useEffect(() => {
    if (!leavingKey) return;
    const [packId, entryId, placeId] = JSON.parse(leavingKey) as [string, string, string | null];
    let live = true;
    void hasWayOn(db, campaignId, { packId, entryId, placeId })
      .catch(() => null)
      .then((has) => live && setWaysOn({ of: leavingKey, has }));
    return () => {
      live = false;
    };
  }, [db, campaignId, leavingKey, tries]);
  const found = leavingKey && waysOn?.of === leavingKey ? waysOn : null;
  const failed = read === 'failed' || found?.has === null;
  const startsOn = !start ? null : !leaving ? start.way : found?.has ? 'pointToPoint' : found?.has === false ? start.way : null;
  const way = startsOn && (tapped ?? startsOn);

  /** What Start starts; or, while something is not read, why it can't (it asks for the campaign's rules again). */
  const pick = (): StartPick | { why: string } | null => {
    if (!place) return null;
    if (!start || !way || !modes) {
      if (!modes) onReadRules();
      return { why: failed ? "The places couldn't be read. Try again above." : `The campaign's ${modes ? 'places' : 'rules'} aren't read yet. Try again in a moment.` };
    }
    return { place, words: from ? wordsFor(places, from) : shown!.name, mode: startModeOf(modes, { ...start, way }), exploration: start.marked || tapped === 'pointToPoint' ? null : tapped };
  };
  const again = () => {
    setWaysOn(null);
    setTries((n) => n + 1);
    if (read !== 'failed') return;
    setRead(null);
    void load().then(setRead);
  };
  return { places: known && known.places, from, shown, way, marked: !!start?.marked, failed, again, pick };
}

/** A question's raised tile: its mark, the answer over a quiet line, and the chevron; a tap opens what changes it. */
export function AskTile({ mark, time = false, said, name, under, onOpen }: { mark: ReactNode; /** It asks when, not where. */ time?: boolean; said: string; name: string; under?: string | null; onOpen: () => void }) {
  return (
    <button type="button" className={`start-expedition__where${time ? ' start-expedition__where--time' : ''} tile-surface`} aria-label={said} onClick={onOpen}>
      {mark}
      <span className="start-expedition__words">
        <span className="start-expedition__name">{name}</span>
        {under && <span className="start-expedition__area">{under}</span>}
      </span>
      <Icon name="chevron" size={20} />
    </button>
  );
}

/** The box that says where, and opens the picker. `hint`: the quiet words under it while nothing is picked; `pin`: a pin for its mark. */
export function WhereBox({ shown, hint, pin = false, onOpen }: { shown: { name: string; area: string | null } | null; hint?: string; pin?: boolean; onOpen: () => void }) {
  return (
    <AskTile
      mark={pin ? <Icon name="pin" size={24} /> : <StepIcon name="travel" size={24} />}
      said={`Where: ${shown ? [shown.name, shown.area].filter(Boolean).join(', ') : 'Pick a Location'}`}
      name={shown?.name ?? 'Pick a Location'}
      under={shown ? shown.area : hint}
      onOpen={onOpen}
    />
  );
}

/** The places couldn't be read, with Try again. */
export function PlacesNotRead({ onAgain }: { onAgain: () => void }) {
  return (
    <Note tone="warning">
      The places couldn't be read. Check your connection.{' '}
      <button type="button" className="button-secondary button-secondary--small" onClick={onAgain}>
        Try again
      </button>
    </Note>
  );
}

export function StartExpedition({ db, campaignId, modes, recent, first = null, onReadRules, onStart, onClose }: StartExpeditionProps) {
  const [place, setPlace] = useState<StartPick['place'] | null>(first);
  /** The GM's own tap on the row; a place picked after it starts the row again. */
  const [tapped, setTapped] = useState<ExploringChoice | null>(null);
  const [picking, setPicking] = useState(false);
  const blocked = useBlockedSheet();
  const { from, shown, way, marked, failed, again, pick } = useStartWhere({ db, campaignId, modes, place, tapped, onReadRules });

  const begin = (button: Element) => {
    const picked = pick();
    if (!picked) return blocked.explain('Pick a Location first', 'An expedition starts at a Location.', button);
    if ('why' in picked) return blocked.explain("Can't start yet", picked.why, button);
    onStart(picked);
  };

  return (
    <>
      <BookFacesScope.Provider value>
        <SheetScope.Provider value>
          <Dialog
            label={START_EXPEDITION}
            firstRow={
              <span className="label" aria-hidden="true">
                Where
              </span>
            }
            onClose={onClose}
          >
            <div className="start-expedition book-faces">
              <WhereBox shown={shown} onOpen={() => setPicking(true)} />
              {failed && <PlacesNotRead onAgain={again} />}
              {way && !marked && <ButtonRow label="Way of exploring" options={EXPLORING_CHOICES} value={way} onChange={setTapped} />}
            </div>
            <div className="dialog__actions">
              <button type="button" className="button-primary" onClick={(event) => begin(event.currentTarget)}>
                <Icon name="campfire" size={24} />
                Start
              </button>
            </div>
          </Dialog>
        </SheetScope.Provider>
      </BookFacesScope.Provider>
      {picking && (
        // The picker keeps its own Wide pop-up (docs/06, Place picker), not the sheet it opens from (#864's review).
        <SheetScope.Provider value={false}>
          <PlacePicker
            db={db}
            campaignId={campaignId}
            title="Where?"
            locations
            picked={from ?? null}
            recent={recent}
            current={null}
            onClose={() => setPicking(false)}
            onPick={(picked) => {
              setPicking(false);
              if (picked.kind === 'unnamed') return;
              setPlace(picked);
              setTapped(null);
            }}
          />
        </SheetScope.Provider>
      )}
      {blocked.sheet}
    </>
  );
}
