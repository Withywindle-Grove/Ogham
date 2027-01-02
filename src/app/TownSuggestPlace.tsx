// A player's suggestion of where to go next, from a town (#2255; docs/specs/town.md, TWN14; mockup M74, approved
// 2026-12-28): the places that their group has been at, in the same tree as the GM's Start expedition, and Suggest. In a
// town there is no caller, so it goes to the GM.
//   * The list and the send ask the same question of the database, and neither says why a place is not in it (L12). So
//     there is no field to type a name in, no way of exploring and no word that more exists.
//   * It is read when the pop-up opens, and is not kept.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { loadPlacesToSuggest, type VisitedPlace } from '../modules/expedition/exploration.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { visitedTreeOf } from '../modules/expedition/playersBook.ts';
import { sendSceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { useOnline } from '../ui/creation.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLongList } from './EndExpedition.tsx';
import { levelOf, TreeHead, usePlaceTree } from './PlaceTree.tsx';
import { usePlayerOnly } from './playerOnly.tsx';
import { SUGGEST_WORDS } from './playersSuggestions.ts';
import { registry } from './services.ts';
import { PlacesNotRead } from './StartExpedition.tsx';
import { TOWN_START_WORDS } from './TownStart.tsx';
import { SUGGEST_A_PLACE } from './TownWayOut.tsx';
import './TownStart.css';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';

export const TOWN_SUGGEST_WORDS = {
  pickPlace: { title: 'Pick a place first', why: '' },
  none: 'No places yet.',
} as const;

export interface TownSuggestPlaceProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The character who suggests, and the number of its group. */
  character: CharacterRef;
  group: number;
  /** The town where the character is, by its place in the campaign. */
  townId: string;
  /** The player whose Scene the GM looks at; left out on a person's own. */
  viewed?: string;
  onClose: () => void;
}

/**
 * One group's places as the tree reads them. The tree offers a place that holds others as a pick where the party can be
 * at it: here, where the group has been at it. One that only holds others goes in, whatever it is.
 */
export const treeToSuggest = (visited: readonly VisitedPlace[], group: number): PackPlace[] => {
  const tree = visitedTreeOf(visited.filter((p) => p.group === group));
  return tree.places.map((p) => (tree.placeIdOf(p) === null ? { ...p, type: 'region' } : { ...p, settlement: true }));
};

const NONE: readonly PackPlace[] = [];
const NO_PLACES: readonly Place[] = [];

export function TownSuggestPlace({ db, user, campaignId, character, group, townId, viewed, onClose }: TownSuggestPlaceProps) {
  const [read, setRead] = useState<readonly PackPlace[] | 'failed' | null>(null);
  const [again, setAgain] = useState(0);
  const [picked, setPicked] = useState<PackPlace | null>(null);
  const sending = useRef(false);
  const online = useOnline();
  const show = useToast();
  const playerOnly = usePlayerOnly();
  const blocked = useBlockedSheet();
  const list = useRef<HTMLDivElement>(null);
  const long = useLongList(list);

  useEffect(() => {
    let live = true;
    void loadPlacesToSuggest(db, campaignId, viewed)
      .catch(() => null)
      .then((found) => live && setRead(found ? treeToSuggest(found, group) : 'failed'));
    return () => {
      live = false;
    };
  }, [db, campaignId, viewed, group, again]);

  const places = read === null || read === 'failed' ? NONE : read;
  // The tree picks only what the group has been at, so an entry's id is the place's own in the campaign.
  const tree = usePlaceTree({
    places,
    known: NO_PLACES,
    here: { pack: places.find((p) => p.entryId === townId) ?? null, id: townId },
    opensAt: places.length === 0 ? null : levelOf(places, places.find((p) => p.entryId === townId)),
    isPicked: (one) => one.kind === 'pack' && one.place === picked,
    kinds: false,
    onPick: (one) => setPicked(one.kind === 'pack' ? one.place : null),
  });

  const suggest = (button: Element) => {
    if (playerOnly.blocked('suggest') || sending.current) return;
    if (!picked) return blocked.explain(TOWN_SUGGEST_WORDS.pickPlace.title, TOWN_SUGGEST_WORDS.pickPlace.why, button);
    if (!online) return blocked.explain(TOWN_START_WORDS.offline.title, TOWN_START_WORDS.offline.why, button);
    sending.current = true;
    void runCommand(registry, db, user, sendSceneSuggestion, { character, what: { kind: 'travel', place: picked.entryId } })
      .then((result) => {
        if (!result.ok) return show({ text: result.message, error: true });
        onClose();
        show({
          text: SUGGEST_WORDS.sentTo(SUGGEST_WORDS.theGm),
          onUndo: () =>
            void undoAnswered((on) => undoLatest(registry, db, user, campaignId, sendSceneSuggestion.name, on), answeredRow(result)).then((undone) => {
              const why = whyNotUndone(undone);
              if (why) show({ text: why, error: true });
            }),
        });
      })
      .finally(() => {
        sending.current = false;
      });
  };

  const empty = Array.isArray(read) && read.length === 0;
  return (
    <>
      <BookFacesScope.Provider value>
        <SheetScope.Provider value>
          <Dialog label={SUGGEST_A_PLACE} firstRow={<TreeHead path={tree.path} level={tree.level} />} onClose={onClose}>
            <div className="town-start book-faces">
              <div className={`town-start__list${long ? ' town-start__list--long' : ''}${tree.path ? '' : ' town-start__list--world'}`} ref={list}>
                {read === null && <SkeletonRows rows={5} label="Loading the places" />}
                {read === 'failed' && (
                  <PlacesNotRead
                    onAgain={() => {
                      setRead(null);
                      setAgain((n) => n + 1);
                    }}
                  />
                )}
                {empty ? <p className="town-start__none">{TOWN_SUGGEST_WORDS.none}</p> : tree.level}
              </div>
            </div>
            <div className="dialog__actions">
              <button type="button" className="button-primary" onClick={(event) => suggest(event.currentTarget)}>
                Suggest
              </button>
            </div>
          </Dialog>
        </SheetScope.Provider>
        {blocked.sheet}
      </BookFacesScope.Provider>
      {playerOnly.sheet}
    </>
  );
}
