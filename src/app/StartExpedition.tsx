// Start expedition, the GM's sheet (scene-build SB2, scn-9; #1695; page 97, frames 97-G55 and 97-H17, approved
// 2026-12-22; on a marked place no Way of exploring row; no title, #1745). It asks Where, and the way of exploring only
// where neither the place nor one above it has the pack's mark. That row has four choices and no words before it (#2296,
// approved 2026-12-27); it starts on what the place says (`startWayOf`), so Start needs no answer to it. The row is not
// shown, and Start says so, until the campaign's rules, the packs' places, the GM's earlier choices and, where they decide,
// the place's ways on are read (#1227): never a guess. "Who goes" comes with the settlement loop (SM2).
import { useCallback, useEffect, useState } from 'react';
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
import { PlacePicker, type PickedPlace } from './PlacePicker.tsx';
import './StartExpedition.css';

export const START_EXPEDITION = 'Start expedition';

/** What Start starts: "unnamed" is never picked here. */
export interface StartPick {
  place: Exclude<PickedPlace, { kind: 'unnamed' }>;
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
  /** Asks for the campaign's rules again: Start was tapped before they are read. */
  onReadRules: () => void;
  onStart: (pick: StartPick) => void;
  onClose: () => void;
}

/** Where, as Start and End expedition ask it: a tile with the picked place, its Area under it, that opens the picker. `none`: its words before a pick. */
export function WhereTile({ shown, none, onOpen }: { shown: { name: string; area: string | null } | null; none: string; onOpen: () => void }) {
  return (
    <button type="button" className="start-expedition__where tile-surface" aria-label={`Where: ${shown ? [shown.name, shown.area].filter(Boolean).join(', ') : none}`} onClick={onOpen}>
      <StepIcon name="travel" size={24} />
      <span className="start-expedition__words">
        <span className="start-expedition__name">{shown?.name ?? none}</span>
        {shown?.area && <span className="start-expedition__area">{shown.area}</span>}
      </span>
      <Icon name="chevron" size={20} />
    </button>
  );
}

export function StartExpedition({ db, campaignId, modes, recent, onReadRules, onStart, onClose }: StartExpeditionProps) {
  const [read, setRead] = useState<Read | null | 'failed'>(null);
  const [place, setPlace] = useState<StartPick['place'] | null>(null);
  /** The GM's own tap on the row; a place picked after it starts the row again. */
  const [tapped, setTapped] = useState<ExploringChoice | null>(null);
  /** Whether the place `of` has a way on; null: it couldn't be read. */
  const [waysOn, setWaysOn] = useState<{ of: string; has: boolean | null } | null>(null);
  const [tries, setTries] = useState(0);
  const [picking, setPicking] = useState(false);
  const blocked = useBlockedSheet();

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

  const begin = (button: Element) => {
    if (!place) return blocked.explain('Pick a Location first', 'An expedition starts at a Location.', button);
    if (!start || !way || !modes) {
      if (!modes) onReadRules();
      return blocked.explain("Can't start yet", failed ? "The places couldn't be read. Try again above." : `The campaign's ${modes ? 'places' : 'rules'} aren't read yet. Try again in a moment.`, button);
    }
    onStart({ place, words: from ? wordsFor(places, from) : shown!.name, mode: startModeOf(modes, { ...start, way }), exploration: start.marked || tapped === 'pointToPoint' ? null : tapped });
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
              <WhereTile shown={shown} none="Pick a Location" onOpen={() => setPicking(true)} />
              {failed && (
                <Note tone="warning">
                  The places couldn't be read. Check your connection.{' '}
                  <button
                    type="button"
                    className="button-secondary button-secondary--small"
                    onClick={() => {
                      setWaysOn(null);
                      setTries((n) => n + 1);
                      if (read !== 'failed') return;
                      setRead(null);
                      void load().then(setRead);
                    }}
                  >
                    Try again
                  </button>
                </Note>
              )}
              {way && !start?.marked && <ButtonRow label="Way of exploring" options={EXPLORING_CHOICES} value={way} onChange={setTapped} />}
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
