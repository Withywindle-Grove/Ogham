// The players' town (loop 5b piece K1, TC14; ticket #278; spec docs/specs/town-rest.md, "Piece K"; page 54, frames
// 54-1, 54-3, 54-3b, 54-3c, 54-4, 54-5, 54-6, approved 2026-11-29 with findings 1 and 2, l5b-5; trb-2; trk-1).
//   "Places you know", in the town's own card at the left (l5b-3), with no count (finding 2): a row for each place the GM
//     has shown, its map number and name, its first shown line, the chevron; "Closed today." on a closed place's row. A
//     setting's shop or lodging is a plain row, its name and its kind, no chevron, no tap (trb-2). Eight rows, then
//     "N more places. Show all M", on a phone too. Empty: "Your GM hasn't shown any places here yet." Loading: still
//     bars. A failed read keeps what was there, then "Couldn't load the places you know." and Try again (page 52's line).
//   A row's tap opens the place in piece G's sheet (the Wide card; fx3-7), as a player sees it: the town's name over the
//     heading, the heading as the GM's, "Closed today." under it (finding 1), the picture at the left where shown, the
//     description and each shown part at the right in the book's format; one column with no picture. No keeper's box and
//     no person (l5-3). "Opening…", "Nothing of it is shown to you now.", and a failed read with Try again, the sheet
//     staying open (54-6).
// Hidden means hidden: every word comes from the players' reads (public.scene_town, public.scene_town_pieces,
// public.scene_town_pictures), which send only what the group was shown; nothing here filters hidden data. They are read
// again with every log line or group signal (a piece shown or hidden, a row shown or hidden), so a piece shown arrives and
// one hidden goes; once the group leaves the town they send nothing, and nothing is kept. A player's own Scene (perf
// P3c, #733) takes the town and its pieces from the campaign store and reads the pictures outside it (⚑ 14), again with
// each answer of the store; the GM's view as the player keeps its own reads (⚑ 17).
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { leadWords } from '../modules/expedition/placeFacts.ts';
import { placesYouKnow, shownPictureOf, shownPiecesOf, type KnownTownPlace } from '../modules/expedition/playersTown.ts';
import { closedWords, openFirst, peopleWords, type PersonAt } from '../modules/expedition/settlementPlaces.ts';
import type { TownGroup, TownRules } from '../modules/expedition/town.ts';
import { loadSceneTownParts, loadSceneTownPictures, type SceneTownPicture, type SceneTownPiece } from '../modules/expedition/townParts.ts';
import { loadSceneTowns, type SceneTown } from '../modules/expedition/townPlaces.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { CircleMark } from '../ui/CircleMark.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ListRow, RowList, SkeletonRows } from '../ui/parts.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { ClosedNow, PeopleMarks } from './GmTownParts.tsx';
import { PictureFailed, PlacePicture } from './PlaceCard.tsx';
import './PlayersTown.css';
import { sheetTitle } from './TownPlaceSheet.tsx';
import './TownPlaceSheet.css';
import { usePlayersScene } from './useCampaignStore.ts';

/** Rows before "N more places. Show all M" (54-5 D), on a phone too (l5b-5). */
export const KNOWN_ROWS = 8;

export const PLACES_UNREAD = 'Couldn’t load the places you know.';
export const PLACE_UNREAD = 'Couldn’t open what you know of this place.';

/** What a player reads of the towns their groups are in: the shown places, and their shown pieces and pictures. */
export interface PlayersTownRead {
  towns: ReadonlyMap<number, SceneTown>;
  pieces: readonly SceneTownPiece[];
  pictures: readonly SceneTownPicture[];
}

/**
 * The town's pieces and pictures: on the campaign store (perf P3c) the pieces as its answer holds them and the pictures
 * read outside it (⚑ 14); off it, both read. Null if a read failed.
 */
async function readTownParts(db: Db, campaignId: string, asPlayer: string | undefined, storedPieces: readonly SceneTownPiece[] | undefined) {
  if (!storedPieces) return loadSceneTownParts(db, campaignId, asPlayer);
  const pictures = await loadSceneTownPictures(db, campaignId);
  return pictures && { pieces: [...storedPieces], pictures };
}

/** The players' Scene from the store for `storeUser` (null: off the store), and the key its own reads go again on. */
function useTownStore(db: Db, campaignId: string, storeUser: string | null) {
  const logVersion = useLogVersion();
  const fromStore = usePlayersScene(db, storeUser, campaignId);
  const onStore = storeUser !== null;
  return {
    onStore,
    stored: onStore ? fromStore.value : null,
    // Refused, or no answer before anything was read: the list's failed line.
    empty: onStore && !fromStore.value && (fromStore.status === 'refused' || fromStore.failed),
    readKey: onStore ? 0 : logVersion,
    storeRetry: fromStore.retry,
  };
}

/**
 * A player's town, read now and again with every log line or group signal. `read` is null until the first read comes,
 * and keeps the last good read after a failure (`failed`), so a network blip never empties the list. Nothing for the GM.
 * `storeUser`: the signed-in player reading their own Scene, on the campaign store (perf P3c); null: own reads.
 */
export function usePlayersTown(db: Db, campaignId: string, asPlayer?: string, storeUser: string | null = null): { read: PlayersTownRead | null; failed: boolean; retry: () => void } {
  const { onStore, stored, empty, readKey, storeRetry } = useTownStore(db, campaignId, storeUser);
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<{ read: PlayersTownRead | null; failed: boolean }>({ read: null, failed: false });
  useEffect(() => {
    if (onStore && !stored) return;
    let live = true;
    const failed = () => live && setState((was) => ({ read: was.read, failed: true }));
    void Promise.all([stored ? stored.towns : loadSceneTowns(db, campaignId, asPlayer), readTownParts(db, campaignId, asPlayer, stored?.townPieces)]).then(([towns, parts]) => {
      if (!live) return;
      // Where the towns were read and the pieces were not, the towns still count: a group that has left holds nothing.
      if (towns && !parts) return setState((was) => ({ read: was.read && { ...was.read, towns }, failed: true }));
      if (!towns || !parts) return failed();
      setState({ read: { towns, pieces: parts.pieces, pictures: parts.pictures }, failed: false });
    }, failed);
    return () => {
      live = false;
    };
  }, [db, campaignId, asPlayer, readKey, tries, onStore, stored]);
  return {
    read: state.read,
    failed: state.failed || empty,
    retry: () => {
      setTries((n) => n + 1);
      if (onStore) storeRetry();
    },
  };
}

/** The place a row opened: what its sheet needs to stay open while the list changes under it. */
interface Opened {
  group: number;
  place: KnownTownPlace;
}

/**
 * "Places you know" in the town's card (l5b-3; 54-1, 54-4, 54-5), and the sheet a row opens (54-3, 54-6). Mount it
 * keyed by the town's place, so a move to another town reads afresh.
 */
export function PlacesYouKnow({
  db,
  campaignId,
  group,
  townName,
  rules,
  asPlayer,
  storeUser = null,
  tile = false,
  people,
}: {
  db: Db;
  campaignId: string;
  /** The group whose town it lists; null: the reader's group in the town named `townName` (else their first in a town). */
  group: number | null;
  /** The town's name, over the sheet's heading. */
  townName: string;
  rules: TownRules | null;
  asPlayer?: string;
  /** The signed-in player reading their own Scene: the town from the campaign store (perf P3c). Null: own reads. */
  storeUser?: string | null;
  /**
   * The **Settlement tile** variant (STL6, #1144; 87-A1, 87-P1): the Places tile of the player's Settlement tab. The
   * label "Places" and "N known" at its head; each row its map number in a ring, its name, its line, the letters of the
   * characters there and the pin on the reader's own place; closed places at the foot in the folded group, each row
   * unavailable and still a tap that says why (ts-29; hard rule 10). No "N more places" cap.
   */
  tile?: boolean;
  /** Who is at each place (the town entry's key), for the tile's letters and pin. */
  people?: ReadonlyMap<string, readonly PersonAt[]>;
}) {
  // Its own read: mounted only in a town's card (keyed by the town), so nothing is kept once the group leaves.
  const town = usePlayersTown(db, campaignId, asPlayer, storeUser);
  const [all, setAll] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);
  const blocked = useBlockedSheet();
  const towns = town.read?.towns;
  const shownGroup = group ?? (towns ? ([...towns.values()].find((t) => t.name === townName) ?? [...towns.values()].sort((a, b) => a.group - b.group)[0])?.group : undefined);
  const allKnown = town.read && shownGroup !== undefined ? placesYouKnow(town.read.towns.get(shownGroup), town.read.pieces, rules) : [];
  // The tile (87-A1; ts-29): closed places leave the list for the folded group at its foot, and nothing is capped.
  const split = tile ? openFirst(allKnown, (p) => !p.closed) : null;
  const known = split ? split.open : allKnown;
  const rows = tile || all || known.length <= KNOWN_ROWS ? known : known.slice(0, KNOWN_ROWS);
  const more = known.length - rows.length;
  const row = (place: KnownTownPlace) => {
    const here = people?.get(place.key) ?? [];
    const mine = here.some((p) => p.own);
    const title = tile ? place.name : place.title;
    const parts = {
      title: tile && mine ? <TitleWithPin name={title} /> : title,
      sub: <RowLine place={place} />,
      ...(tile && place.mapNumber ? { start: <CircleMark mark={place.mapNumber} /> } : {}),
      ...(here.length > 0 ? { value: <PeopleMarks people={here} /> } : {}),
    };
    const said = [title, mine ? 'where you are' : '', peopleWords(here)].filter(Boolean).join(', ');
    if (tile && place.closed) {
      const why = closedWords(place.name);
      return <ListRow key={place.key} {...parts} unavailable openLabel={`${said}, closed`} onOpen={() => blocked.explain(why.title, why.why)} />;
    }
    return place.opens && shownGroup !== undefined ? (
      <ListRow key={place.key} {...parts} openLabel={`Open ${said}`} onOpen={() => setOpened({ group: shownGroup, place })} />
    ) : (
      <ListRow key={place.key} {...parts} chevron={false} />
    );
  };
  return (
    <div className={tile ? 'players-town settlement-places' : 'players-town'} role="group" aria-label={tile ? 'Places' : 'Places you know'}>
      {blocked.sheet}
      {tile ? (
        <div className="gm-town__head">
          <span className="tile__label">Places</span>
          {allKnown.length > 0 && <span className="tile__label">{`${allKnown.length} known`}</span>}
        </div>
      ) : (
        <h4 className="players-page__heading">Places you know</h4>
      )}
      {town.read === null && !town.failed ? (
        <SkeletonRows rows={3} label="Loading the places you know" />
      ) : (
        <>
          {rows.length > 0 && <RowList dotted>{rows.map(row)}</RowList>}
          {more > 0 && (
            <p className="players-town__more">
              {`${more === 1 ? '1 more place' : `${more} more places`}. `}
              <button type="button" className="button-quiet button-quiet--inline" onClick={() => setAll(true)}>
                {`Show all ${known.length}`}
              </button>
            </p>
          )}
          {split && split.closed.length > 0 && <ClosedNow rows={split.closed.map(row)} />}
          {allKnown.length === 0 && !town.failed && <p className="players-town__none">Your GM hasn’t shown any places here yet.</p>}
          {town.failed && <PictureFailed words={PLACES_UNREAD} onRetry={town.retry} />}
        </>
      )}
      {/* The sheet stands outside the list, so it stays open while its row leaves the read (rp-8). */}
      {opened && <PlayersTownPlaceSheet db={db} campaignId={campaignId} townName={townName} opened={opened} town={town} asPlayer={asPlayer} storeUser={storeUser} onClose={() => setOpened(null)} />}
    </div>
  );
}

/** A place's name with the pin of the reader's own place after it (ts-31; 87-A1). The row's words say "where you are". */
function TitleWithPin({ name }: { name: string }) {
  return (
    <>
      {name}
      <span className="settlement-places__pin" aria-hidden="true">
        <Icon name="pin" size={20} />
      </span>
    </>
  );
}

/**
 * A row's line: its first shown line (or a setting's kind), cut to one line as the Area card's rows are (ppf-4), and
 * "Closed today." in bold after it, outside the cut, so it always shows. The sheet holds the whole words.
 */
function RowLine({ place }: { place: KnownTownPlace }) {
  if (!place.line && !place.closed) return null;
  return (
    <span className="players-town__line">
      {place.line && <span className="players-town__words">{place.line}</span>}
      {place.closed && <strong className="players-town__closed">Closed today.</strong>}
    </span>
  );
}

/**
 * A place in town as a player sees it (54-3, 54-3b, 54-3c, 54-6): piece G's sheet (the Wide card), with only what the
 * players' reads send. Its own read when it opens (the list's may be older), and again with every log line; a failed
 * read keeps what was there, or says so with Try again and stays open.
 */
function PlayersTownPlaceSheet({
  db,
  campaignId,
  townName,
  opened,
  town,
  asPlayer,
  storeUser,
  onClose,
}: {
  db: Db;
  campaignId: string;
  townName: string;
  opened: Opened;
  town: { read: PlayersTownRead | null };
  asPlayer?: string;
  storeUser: string | null;
  onClose: () => void;
}) {
  const { onStore, stored, readKey, storeRetry } = useTownStore(db, campaignId, storeUser);
  const [tries, setTries] = useState(0);
  const [kept, setRead] = useState<{ pieces: readonly SceneTownPiece[]; pictures: readonly SceneTownPicture[] } | 'failed' | null>(null);
  const [failedNow, setFailedNow] = useState(false);
  useEffect(() => {
    if (onStore && !stored) return;
    let live = true;
    void readTownParts(db, campaignId, asPlayer, stored?.townPieces).then(
      (parts) => {
        if (!live) return;
        setFailedNow(!parts);
        setRead((was) => parts ?? (was && was !== 'failed' ? was : 'failed'));
      },
      () => {
        if (!live) return;
        setFailedNow(true);
        setRead((was) => (was && was !== 'failed' ? was : 'failed'));
      },
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, asPlayer, readKey, tries, onStore, stored]);
  const { group, place } = opened;
  // A failed read keeps what was there only while the group still holds the town (the list's read says so); once it
  // has left, nothing of the place is kept (l.358): the failed line.
  const holds = town.read === null || town.read.towns.has(group);
  const read = failedNow && !holds ? 'failed' : kept;
  // The row as the list reads it now (open or closed today); the one tapped once it has left the list.
  const now = town.read?.towns.get(group)?.places.find((p) => p.key === place.key);
  const closed = now ? !now.open : place.closed;
  const pieces = read && read !== 'failed' ? shownPiecesOf(read.pieces, group, place.key) : [];
  const picture = read && read !== 'failed' ? shownPictureOf(read.pictures, group, place.key) : null;
  // The heading as the GM's sheet reads it: the numbered name, and "(Shop)" where the GM's list stores a shop. The kind
  // is the GM's list's own word (scene_town sends it as stored), so it is one of TownGroup's.
  const title = sheetTitle({ kind: 'town', place: { key: place.key, name: place.name, group: place.kind as TownGroup, words: '', note: '', mapNumber: place.mapNumber } });
  return (
    <SheetScope.Provider value>
      <Dialog wide bookHeading label={title} over={townName} onClose={onClose}>
        {/* A pop-up opened from the sheet (the picture opened large) keeps its own form. */}
        <SheetScope.Provider value={false}>
          {closed && <p className="players-town__sheet-closed">Closed today.</p>}
          {/* One column at the reading width with no picture (l.356, 54-3b). */}
          <div className={`town-sheet ${picture ? 'town-sheet--two' : 'town-sheet--reading'}`}>
            {picture && (
              <div className="town-sheet__left">
                <PlacePicture db={db} campaignId={campaignId} assetId={picture} name={title} />
              </div>
            )}
            <div className="town-sheet__right">
              {read === null ? (
                <p className="place-page__hint" role="status">
                  Opening…
                </p>
              ) : read === 'failed' ? (
                <PictureFailed
                  words={PLACE_UNREAD}
                  onRetry={() => {
                    setTries((n) => n + 1);
                    if (onStore) storeRetry();
                  }}
                  stacked
                />
              ) : pieces.length > 0 ? (
                <ul className="town-sheet__parts">
                  {pieces.map((piece) => (
                    <li key={piece.id} className="town-sheet__part">
                      {piece.lead && <strong className="town-sheet__lead">{`${leadWords(piece.lead)} `}</strong>}
                      {piece.text}
                    </li>
                  ))}
                </ul>
              ) : picture ? null : (
                <p className="place-page__hint">Nothing of it is shown to you now.</p>
              )}
            </div>
          </div>
        </SheetScope.Provider>
      </Dialog>
    </SheetScope.Provider>
  );
}
