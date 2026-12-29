// End expedition, the GM's sheet away from a town (#2251; docs/specs/town.md, TWN6; page 87, frame 87-D1): where the
// party is, picked with the Place picker, and the days the way there took. In a town there is no sheet: it ends there
// at once. What follows the end (the end card) is the screen's. The frame's Asynchronous switch is not built (spec, MT4).
import { useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { keyedName, placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { departAreaName } from '../modules/expedition/sceneTop.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { PlacePicker, type PickedPlace } from './PlacePicker.tsx';
import { WhereTile } from './StartExpedition.tsx';
import './EndExpedition.css';

export const END_EXPEDITION = 'End expedition';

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
  /** The campaign's places, newest first. */
  recent: readonly Place[];
  /** Where the party is now, for the places near it. */
  current: Place | null;
  /** The picked place, and the days on the way. */
  onEnd: (place: EndPlace, days: number) => void;
  onClose: () => void;
}

/** A picked place as the tile says it: a pack's with its key and Area, any other by its name. */
function wordsOf(picked: EndPlace, places: readonly PackPlace[]): { name: string; area: string | null } {
  if (picked.kind === 'other') return { name: picked.name.trim(), area: null };
  const pack = picked.kind === 'pack' ? picked.place : picked.place.pack && placeOf(places, picked.place.pack.packId, picked.place.pack.entryId);
  return pack ? { name: keyedName(pack.key, pack.name), area: departAreaName(places, pack) } : { name: picked.place.name, area: null };
}

export function EndExpedition({ db, campaignId, recent, current, onEnd, onClose }: EndExpeditionProps) {
  const [picked, setPicked] = useState<{ place: EndPlace; words: { name: string; area: string | null } } | null>(null);
  const [days, setDays] = useState(0);
  const [picking, setPicking] = useState(false);
  const blocked = useBlockedSheet();
  return (
    <>
      <BookFacesScope.Provider value>
        <SheetScope.Provider value>
          <Dialog label={END_EXPEDITION} onClose={onClose}>
            <div className="end-expedition book-faces">
              <div>
                <span className="label" aria-hidden="true">
                  Where
                </span>
                <WhereTile shown={picked?.words ?? null} none="Pick a place" onOpen={() => setPicking(true)} />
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
                type="button"
                className="button-primary"
                onClick={(event) => (picked ? onEnd(picked.place, days) : blocked.explain(PICK_WHERE_FIRST.title, PICK_WHERE_FIRST.words, event.currentTarget))}
              >
                <Icon name="exit-door" size={24} />
                {END_EXPEDITION}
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
            recent={recent}
            current={current}
            onClose={() => setPicking(false)}
            onPick={(place, places) => {
              setPicking(false);
              if (place.kind !== 'unnamed') setPicked({ place, words: wordsOf(place, places) });
            }}
          />
        </SheetScope.Provider>
      )}
      {blocked.sheet}
    </>
  );
}
