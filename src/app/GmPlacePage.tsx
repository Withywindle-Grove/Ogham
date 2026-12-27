// The GM's place page (December dec-7 piece 5b; docs/plans/dec-7-5-place-page-and-map.md; rulings mc-31, mc-47,
// mc-50, mc-52, po-1, po-2, po-3; the lead's rulings on 5b's six scope checks, 2026-11-14). Approved pictures (pg-1,
// Francis 2026-11-13): design-december-mockups `11-gm-place-page-todays-parts.html` @ 77acc261, frames 1a, 1b, 2a, 2b,
// 4a to 4c, 5 to 8; `12-move-on-rows-and-waiting-proposals.html` @ 4ce2dba0, MO1 and W1 to W3.
//
// The Location's card redrawn (plan scene-point-to-point B3; rulings p2p-10 to p2p-12, p2p-14, p2p-15; page 23,
// `23-locations-and-reading-ahead.html` on design-p2p-reading-ahead, frames LA1, LA3, LA4, approved 2026-11-18,
// replacing page 11's frame 1b in these parts).
// The trail and reading ahead (scene-build SB5, #1676; page 97, 97-G35 to 97-G37; FindPlace.tsx): a place up the trail
// opens its Areas or Locations, and a row there reads that place ahead: its own card, under "Back to the Scene" and
// "Relocate party"; the tiles, the map and what stands under the card stay the party's. The eyes are drawn (B2),
// and a tap on one (or on any change to the place) explains in a pop-up that the party isn't there: nothing is written
// while reading ahead, but by an eye of the Region sheet on a place the party is in too (ppf-2; rgs-2).
// The page is otherwise the place the party is in. Every part of today's place card has its place:
//   the card (#1671; srp-1): the trail (FindPlace.tsx), the name numbered as the
//   key writes it, Hidden here, then the book's own words alone (PlaceBook.tsx): the read-aloud text, the rows with their
//   eyes, the boxes and tables, the page at the foot. No piece the app rewrote, no book mode, no Notes (they come with
//   the Caller tile, #1677). A box's tap opens what stands behind it today, until #1673 to #1675 and #1678. Under the
//   words, until their own tickets: the calls line where a call of the place's adventure comes from a person there (B19;
//   p2p-15, ⚑ 8), Start encounter (#1678), a town's Overview and watch. No rule icon (pp93-1); Move on and Rules are the
//   page's tiles (#1669, #1742), and a rule's box asks who it caught (WhoSlippedSheet.tsx, #1912). No "Waiting for you"
//   (notices-for-the-gm, 92-1): what waits is behind Notices and the "!" in the Menu bar.
// Round the card, the Scene page (GmScenePage.tsx, #1669; page 97): the two rows of tiles, the map, the marching order;
// under the card, until their own tickets, what no tile opens yet: the place's picture, a day's travel, a town's parts, the dungeon's turn,
// "Spots here" at a place that holds spots (plain rows, no eye and no count: frame 8) and the place's Tables.
// The map (5m-2, 5m-3; the whole Scene's S13): `PlaceMapPart`'s tile, or "+ Map" where the pack names one and the campaign
// has no copy; nothing where no map is named. Left out, as ruled: "People of the harbour" (later), an eye on a spot
// (5s), the facts row (5f), the pack's facts, headed sections and town watch on the card (the sections are in Region,
// under Rules: 97-G68, #1742).
// Drawn in the book's faces (po-3).
// A town (loop 5b piece E, TC1; spec town-rest; l5b-2, trb-1; page 19 TW1, TW1b, approved ap-8, less what l5b-2 leaves
// in Knowledge; page 23 LA1 wins): the same card, during an expedition and between them (where the party stayed).
// "Overview" after the calls line, Safe or Hostile and the cost of living; "About the town" is in Region; the watch's box, reused from the place facts, is the card's last part. Between expeditions Move on and
// every eye open their pop-up and write nothing, and Move on never holds the accent. The
// town's Places in town, Things to do and Safety and encounters stand in the card through `town` (piece F, GmTownParts).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import { readablePlaceEntry, type WholePlaceEntry } from '../modules/expedition/placeFromPack.ts';
import { chainInSettlement } from '../modules/expedition/areas.ts';
import { couldNotRead, isSettlement, loadPackPlaceEntry, loadPackPlaces, loadPackTables, loadPlaceLines, loadStatBlockName, type CouldNotRead, type GroupPlace, type Piece, type Place } from '../modules/expedition/placePlay.ts';
import { townOverview, type TownRules } from '../modules/expedition/town.ts';
import { loadPlaceChain, type ChainEntry, type PlaceRule } from '../modules/expedition/placeRules.ts';
import { ancestorsOf, keyedName, placeOf, placesInside, type PackPlace } from '../modules/expedition/placeTree.ts';
import type { BookTap } from '../modules/expedition/bookRows.ts';
import { mapKeyOf } from '../modules/expedition/mapKey.ts';
import { loadReadAhead, type ReadAhead } from '../modules/expedition/readAhead.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { RegionSheet } from './RegionSheet.tsx';
import { useRegionEyes } from './regionEyes.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { CallsLine, type CallsAt } from './CallsToAdventure.tsx';
import { PlaceMapPart } from './PlaceMap.tsx';
import { TableListItem } from './EncounterTables.tsx';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { levelsAt } from '../modules/expedition/placeLevels.ts';
import { GmSuggestions } from './GmSuggestions.tsx';
import { MoveOnWiring } from './MoveOn.tsx';
import { PlacesSheet, PlaceTrail, ReadAheadBar } from './FindPlace.tsx';
import { DungeonMap } from './DungeonMap.tsx';
import { useBigMapHere } from './useBigMapHere.tsx';
import { markAtRoom } from './DungeonMapWays.tsx';
import { HeldPictures } from './HeldPictures.tsx';
import { CallerAsks } from './CallerAsks.tsx';
import { useHoards } from './HoardSheet.tsx';
import { personIdOf, usePersonThings } from './PersonSheet.tsx';
import { EditPiece, PictureFailed, PictureSection, type DroppedWords } from './PlaceCard.tsx';
import { PlaceBook, type BookEntry } from './PlaceBook.tsx';
import { BookDetailPopUp, type BookDetail } from './BookDetail.tsx';
import { CreatureSheet, type EntrySheetAt } from './EntrySheet.tsx';
import { entryWordsOf, type EntryWords } from './entryWords.ts';
import { LeadText, PlaceWatchBox } from './PlaceFacts.tsx';
import { openedTable, PlaceTableSheet, type OpenedTable, type RowFoes } from './PlaceTableSheet.tsx';
import { WhoSlippedSheet } from './WhoSlippedSheet.tsx';
import { bookReader, useCardLines } from './placeLinesAtHand.ts';
import { entryToMeet, foesToMeet, meetablesAt, type Meetable } from './placeMeet.ts';
import { useMeetAtPlace } from './MeetAtPlace.tsx';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { PlacePicker, type PickedPlace } from './PlacePicker.tsx';
import { usePlaceActions } from './placeActions.ts';
import { useHoldAccent, useStripIsPaused } from './sceneWaiting.tsx';
import { EncounterSheet } from './EncounterSheet.tsx';
import { EncounterStage } from './EncounterStage.tsx';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import { wayOfExploring, type WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { TileGrid } from '../ui/TileGrid.tsx';
import { GmBottomTiles, GmScenePage, GmSceneTime, GmTopTiles, type CallerNow } from './GmScenePage.tsx';
import { NIGHT_WORDS } from './restWords.ts';
import { checkDueFor, ExploringOffer, useGmScenePage, useGmScenePageEncounter, useGmScenePageGroup } from './gmScenePageNow.tsx';
import { GmTurnTile } from './GmTurnTile.tsx';
import { GmHiddenHere } from './HiddenHere.tsx';
import { NEXT_TURN_HELD, useSceneMover, type MoveRequest } from './sceneMove.tsx';
import './PlaceCard.css';
import './GmPlacePage.css';
import { onScreen, tappedButton } from '../ui/onScreen.ts';

/** What Hidden here says of a search, in every way of exploring (#1669). */
export interface SearchParts {
  /** The setting's common player actions (readPlayerActions). */
  actions: readonly PlayerAction[];
  /** The mode's count at a clock ("turn 12"); null where it counts none. */
  stepAt: (seconds: number) => string | null;
  /** A character's name by id. */
  nameOf: (characterId: string) => string | null;
}

/**
 * The page in a Dungeon (DT6, #952; frame 82-1): what its turn's tiles read, from the Scene around it. The page
 * composes the parts built for them: the turn (GmTurnTile, #946; no encounter check tile beside it since pp93-1, gpp-2)
 * and Hidden here (#949).
 */
export interface DungeonTurnParts extends SearchParts {
  /** The mode's name ("Dungeon"), for the turn tile's label. */
  modeName: string;
  /** The time strip's count ("turn 14"); null where it counts none. */
  step: string | null;
  /** The clock's seconds: a new turn reads the turn's marks again. */
  turnAt: number;
  /** The mode's `perStep` movement; null: no turn tile (the pack gives the turn no distance). */
  perStep: PerStepMovement | null;
  /** The group's characters in play with their speeds (loadTurnTravellers). */
  members: readonly Traveller[];
  /** Another group's, for the dungeon map of a split party. */
  membersOf?: (group: number) => readonly Traveller[];
}

export interface GmPlacePageProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /**
   * The expedition under way (Move on reads the ways from where its party is); null in town between expeditions (piece
   * E), where Move on and the eyes open their pop-up and write nothing.
   */
  expeditionId: string | null;
  group: number;
  /** "Group 2" when the party is split, else null. */
  groupLabel: string | null;
  /** The group's current place (null: none yet in this expedition). */
  row: GroupPlace | null;
  /** The campaign's places named or picked before, newest first (the place picker's Recently visited). */
  recent: readonly Place[];
  regionalTables?: Record<string, unknown>;
  /** The ground around the group in a mode that counts travel by the day; null otherwise. */
  terrain?: string | null;
  /** The marching order. */
  marching?: ReactNode;
  /** The expedition's step on the clock, for what is written about the place's treasure. */
  turns?: TurnClock | null;
  /** What the setting says about towns (readTown): a town's Overview reads its cost of living (piece E). */
  townRules?: TownRules | null;
  /** In a town: its Places in town, Things to do and Safety and encounters (piece F, `GmTownParts`), under the card. */
  town?: ReactNode;
  /** What else stands under the card: a day's travel and camp first, the GM's Mentors and Split party last. */
  day?: ReactNode;
  foot?: ReactNode;
  /** In a dungeon mode (DT6; 82-1): the turn's tiles' reads; null elsewhere. */
  dungeon?: DungeonTurnParts | null;
  /** For Hidden here; null between expeditions. */
  searching?: SearchParts | null;
  /** The expedition's method, which says how a place that isn't known is explored; null between expeditions. */
  mode?: Mode | null;
  /** The group's way of exploring as the database says it, the GM's own choice in it (scn-12; #1680): null where it doesn't say, absent while not read. */
  way?: WayOfExploring | null;
  /** The campaign's lengths of time, for the times on Travel's rows; null until its settings are read. */
  units: TimeUnits | null;
  /** The Caller tile: the party's characters and who is the caller. */
  callerNow: CallerNow;
  onChanged: () => void;
}

/**
 * A place's name with its key in front, the number and a full stop (p2p-3, 2026-11-18: "1. The Jetty"); a name that
 * already starts with its key ("1 The Jetty", "1. The Jetty") is not doubled. The full stop is the app's; the name's
 * capitals are the pack's.
 */
export function numberedName(key: string | null, name: string): string {
  return keyedName(key, name);
}

const NO_CHAIN: ChainEntry[] = [];

/**
 * The pop-up a tap on an eye (or on any change to the place) opens while reading ahead (the driver's ruling "A",
 * 2026-11-19: never a disabled button; the blocked action's pattern in 06: a short title, why, the way forward). The
 * words are a ⚑ for Francis.
 */
export const NOT_HERE = { title: "The party isn't here", why: "You're reading ahead. Show and change what is here once the party arrives." } as const;

/**
 * In town between expeditions (piece E, TC1; story 8): Move on and an eye stay tappable and open these pop-ups, which
 * write nothing (the database refuses a show while no expedition is under way). The words are a ⚑ for Francis.
 */
export const NOT_UNDER_WAY = { title: 'No expedition under way', why: 'The party is in town. Move on works on an expedition: open ⋯ and tap Start expedition.' } as const;
/** The Encounter tile's tap between expeditions: no check runs. */
const NO_CHECKS_BETWEEN = 'Encounter checks run during an expedition: open ⋯ and tap Start expedition.';
/** Relocate's tap between expeditions. */
const NO_RELOCATE_BETWEEN = 'The party can be relocated during an expedition: open ⋯ and tap Start expedition.';
/** A rule's box's tap between expeditions. */
const NO_HITS_BETWEEN = 'A place’s rules catch people during an expedition: open ⋯ and tap Start expedition.';
/** A trap's state tapped between expeditions. */
const NO_TRAPS_BETWEEN = 'A trap changes during an expedition: open ⋯ and tap Start expedition.';
/** A Danger box's tap between expeditions. */
const NO_ENCOUNTERS_BETWEEN = 'Encounters start during an expedition: open ⋯ and tap Start expedition.';
/** A box that names what no attached pack has, and a hoard with nothing to hand out. */
const NOT_IN_PACKS = 'That isn’t in your packs.';
const NO_FIND = 'There is nothing to hand out here.';
export const BOOK_UNREAD = 'Couldn’t read this place’s book text.';
/** The Region tile's tap at a place added by hand, or at none. */
export const NO_REGION = { title: 'Nothing about this region', why: 'Knowledge and Rules come with a place from a pack.' } as const;
/** The Notes tile's tap where the group is at no place (#1677): notes are a place's. */
const NO_PLACE_FOR_NOTES = { title: 'No place yet', why: 'Notes are kept with a place. Set one first.' } as const;
/** The warning lines for a read of the pack that failed (#969): said so, never shown as "nothing". */
export const LINES_UNREAD = 'Couldn’t load the places’ lines.';
export const TABLES_UNREAD = 'Couldn’t load the tables.';
export const WATCH_UNREAD = 'Couldn’t load the watch’s stat block.';
export const NOT_SHOWN_YET = { title: 'Not shown yet', why: 'Players are shown things during an expedition: open ⋯ and tap Start expedition.' } as const;

/** The same place of the same pack. */
const samePlace = (a: Pick<PackPlace, 'packId' | 'entryId'> | null | undefined, b: Pick<PackPlace, 'packId' | 'entryId'> | null | undefined): boolean => !!a && !!b && a.packId === b.packId && a.entryId === b.entryId;

/** The pieces in the book's order (p2p-10): the description once, first (a long one the pack split keeps its parts in order), then the rest as they stand. */
const bookOrder = (pieces: readonly Piece[]): Piece[] => [...pieces.filter((p) => p.kind === 'description'), ...pieces.filter((p) => p.kind !== 'description')];

export function GmPlacePage({ db, user, campaign, expeditionId, group, groupLabel, row, recent, regionalTables, terrain = null, marching = null, turns = null, townRules = null, town = null, day = null, foot = null, dungeon = null, searching = dungeon, mode = null, way, units, callerNow, onChanged }: GmPlacePageProps) {
  const place = row?.place ?? null;
  const pieces = row?.pieces ?? [];
  const picture = row?.picture ?? null;

  // The pack's places (the trail, the spots, the place's kind and pack).
  const [packPlaces, setPackPlaces] = useState<readonly PackPlace[] | null>(null);
  const fromPack = !!place?.pack;
  useEffect(() => {
    if (!fromPack) return;
    let live = true;
    void loadPackPlaces(db, campaign.id).then((found) => live && setPackPlaces(found));
    return () => {
      live = false;
    };
  }, [db, campaign.id, fromPack]);
  const current = place?.pack && packPlaces ? (placeOf(packPlaces, place.pack.packId, place.pack.entryId) ?? null) : null;
  const spots = current && packPlaces ? placesInside(packPlaces, current) : [];

  // The place whose Areas or Locations are open, and the place read ahead (SB5). Reading ahead holds while the party stays
  // where it was when the GM opened it: the party moving (here or on another device) ends it, and an Undo that takes the
  // party back does not open it again.
  const [finding, setFinding] = useState<PackPlace | null>(null);
  const [aheadAt, setAheadAt] = useState<{ at: PackPlace; from: string } | null>(null);
  if (aheadAt && place && aheadAt.from !== place.id) setAheadAt(null);
  const relocating = useRef(false);
  const reading = aheadAt && current && place && aheadAt.from === place.id && !samePlace(aheadAt.at, current) ? aheadAt.at : null;
  // The card's own place: the one read ahead, else the party's.
  const shown = reading ?? current;
  const trail = shown && packPlaces ? ancestorsOf(packPlaces, shown).reverse() : [];
  const readAhead = (at: PackPlace) => {
    setFinding(null);
    relocating.current = false;
    if (place) setAheadAt(samePlace(at, current) ? null : { at, from: place.id });
  };
  const blocked = useBlockedSheet();
  const notHere = () => blocked.explain(NOT_HERE.title, NOT_HERE.why);
  // In town between expeditions (piece E): nothing on the card shows or moves anything.
  const between = expeditionId === null;
  const notYet = () => blocked.explain(NOT_SHOWN_YET.title, NOT_SHOWN_YET.why);

  // The place read ahead: its pack entry, and its page (the campaign's place for it, else composed from the pack).
  const aheadKey = reading ? `${reading.packId}/${reading.entryId}` : '';
  const [aheadTry, setAheadTry] = useState(0);
  const [ahead, setAhead] = useState<{ key: string; entry: WholePlaceEntry | null; page: ReadAhead | null } | null>(null);
  useEffect(() => {
    if (!reading) return;
    let live = true;
    void (async () => {
      const found = await loadPackPlaceEntry(db, reading.packId, reading.entryId);
      // The page is composed from what players may read, as a place made from it is; the card shows the GM the whole entry.
      const page = found ? await loadReadAhead(db, campaign.id, readablePlaceEntry(found)) : null;
      if (live) setAhead({ key: `${aheadKey}#${aheadTry}`, entry: found, page });
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry; a try reads it again
  }, [db, campaign.id, aheadKey, aheadTry]);
  const aheadNow = reading && ahead?.key === `${aheadKey}#${aheadTry}` ? ahead : null;

  // A read of the pack's lines, tables or watch that failed says so with Try again (#969): each try reads them again.
  const [packTry, setPackTry] = useState(0);
  const retryPack = () => setPackTry((n) => n + 1);
  // The map (S13): a spot no map names shows the map of the place it is in, named over the pop-up's title.
  const upTrail = (entryId: string) => {
    const at = packPlaces && current ? placeOf(packPlaces, current.packId, entryId) : undefined;
    return at && packPlaces ? [entryId, ...ancestorsOf(packPlaces, at).map((p) => p.entryId)] : [entryId];
  };
  const nameOf = (entryId: string) => (packPlaces && current ? (placeOf(packPlaces, current.packId, entryId)?.name ?? null) : null);
  // The GM's map key (FX3-6): the numbered places under the map's own place, by the GM's names.
  const keyOf = (entryId: string) => (packPlaces && current ? mapKeyOf(packPlaces, current.packId, entryId, current) : []);

  // The pack's entry: the place's line, its Knowledge, its tables, its page.
  const packKey = place?.pack ? `${place.pack.packId}/${place.pack.entryId}` : '';
  const [entry, setEntry] = useState<{ key: string; entry: WholePlaceEntry | null } | null>(null);
  useEffect(() => {
    if (!packKey || !place?.pack) return;
    let live = true;
    void loadPackPlaceEntry(db, place.pack.packId, place.pack.entryId).then((found) => live && setEntry({ key: packKey, entry: found }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry; a try reads it again
  }, [db, packKey, packTry]);
  const readEntry = entry?.key === packKey ? entry.entry : null;
  const facts = readEntry ? readPlaceFacts(readEntry.data) : null;

  // The place's tables (the Tables card).
  const tableKey = facts && place?.pack ? `${place.pack.packId}:${facts.tableIds.join(',')}#${packTry}` : '';
  const [tables, setTables] = useState<{ key: string; tables: Map<string, ReadTable> | CouldNotRead } | null>(null);
  useEffect(() => {
    if (!tableKey || !facts || !place?.pack) return;
    let live = true;
    void loadPackTables(db, place.pack.packId, facts.tableIds).then((found) => live && setTables({ key: tableKey, tables: found }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack, the tables and the try
  }, [db, tableKey]);
  const tablesRead = tables?.key === tableKey ? tables.tables : null;
  const loadedTables = couldNotRead(tablesRead) ? null : tablesRead;

  // The watch's stat block by name (trb-1: the box as the place facts draw it), for a town's card.
  const watchKey = facts?.watch?.statBlockId && place?.pack ? `${place.pack.packId}:${facts.watch.statBlockId}#${packTry}` : '';
  const [watchName, setWatchName] = useState<{ key: string; name: string | CouldNotRead } | null>(null);
  useEffect(() => {
    if (!watchKey || !facts?.watch || !place?.pack) return;
    let live = true;
    // A read that throws reads as one that failed: the box without the stat block's name and the warning line, never
    // waiting for it.
    void loadStatBlockName(db, place.pack.packId, facts.watch.statBlockId).then(
      (name) => live && setWatchName({ key: watchKey, name }),
      () => live && setWatchName({ key: watchKey, name: { kind: 'couldNotRead' } }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack, the stat block and the try
  }, [db, watchKey]);
  /** The rule whose box asks who it caught, at the place it was opened at. */
  const [hitting, setHitting] = useState<{ placeId: string; entryId: string; rule: PlaceRule } | null>(null);
  const [openTable, setOpenTable] = useState<(OpenedTable & { ahead: boolean }) | null>(null);

  // Each spot's one line ("Spots here").
  const spotKey = current && spots.length > 0 ? `${current.packId}:${spots.map((s) => s.entryId).join(',')}#${packTry}` : '';
  const [spotLines, setSpotLines] = useState<{ key: string; lines: Map<string, string> | CouldNotRead } | null>(null);
  useEffect(() => {
    if (!spotKey || !current) return;
    let live = true;
    void loadPlaceLines(
      db,
      current.packId,
      spots.map((s) => s.entryId),
    ).then((found) => live && setSpotLines({ key: spotKey, lines: found }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack, the spots and the try
  }, [db, spotKey]);
  const spotRead = spotLines?.key === spotKey ? spotLines.lines : null;
  const lines = couldNotRead(spotRead) ? null : spotRead;

  // The place's rules and its own check, and those of the places it sits in (rg-4, mc-51): the card's own place, so
  // reading ahead shows the read place's Rules.
  const chainOf = reading ? { packId: reading.packId, entryId: reading.entryId } : place?.pack ? { packId: place.pack.packId, entryId: place.pack.entryId } : null;
  const chainKey = chainOf ? `${chainOf.packId}/${chainOf.entryId}` : '';
  const [chains, setChains] = useState<Readonly<Record<string, ChainEntry[] | null>>>({});
  useEffect(() => {
    if (!chainKey || !chainOf) return;
    let live = true;
    void loadPlaceChain(db, chainOf.packId, chainOf.entryId).then((found) => live && setChains((had) => ({ ...had, [chainKey]: found })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry
  }, [db, chainKey]);
  // The party's own place too, for the ⋯ menu's Exploration row: while the card reads ahead, and again as its pop-up opens
  // or shuts where the read failed (null).
  const exploringOpen = !!useGmScenePage()?.exploringOpen;
  useEffect(() => {
    if (!place?.pack || chains[packKey] || (packKey === chainKey && chains[packKey] === undefined)) return;
    let live = true;
    void loadPlaceChain(db, place.pack.packId, place.pack.entryId).then((found) => live && setChains((had) => ({ ...had, [packKey]: found })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the keys name the places; the pop-up's opening tries again
  }, [db, packKey, chainKey, exploringOpen]);
  const placeChain = chains[chainKey] ?? NO_CHAIN;
  // The party's own place, whatever the card reads: in a Dungeon the Light tile takes the weather's place (SB6), and the
  // turn's parts stand on the page.
  const exploring = mode === null ? (way ?? null) : wayOfExploring({ chain: chains[packKey] ?? NO_CHAIN, known: way, method: mode });
  const inTheDark = exploring === 'dungeon';
  const atSettlement = isSettlement(place) || (place?.pack ? (chains[packKey] ? chainInSettlement(chains[packKey]) : null) : false);
  // A change from Hidden here: the Scene reads again.
  const changed = onChanged;

  const actions = usePlaceActions({ db, user, campaign, group, groupLabel, regionalTables, onChanged, explain: blocked.explain });
  const { editing, setEditing, who } = actions;
  // sf-16 (page 44, EP1 E): the words "Changes dropped." left, for its Undo to open that piece's form with them again.
  // Every other way in (the arrow, a find sheet's edit row) opens the form from the piece's own words.
  const [kept, setKept] = useState<(DroppedWords & { pieceId: string }) | null>(null);
  const editPiece = (piece: Piece) => {
    setKept(null);
    setEditing(piece);
  };
  // Read by the Undo when it is tapped, not when the toast was shown (set below, once the find sheets are known).
  const now = useRef({ busy: editing !== null, pieces });
  /**
   * "Changes dropped."'s Undo: the piece's form again, as typed. A form or find sheet open by then stays as it is (a
   * form keeps its words); a piece gone, nothing.
   */
  const reopen = (pieceId: string, words: DroppedWords) => {
    if (now.current.busy) return;
    const piece = now.current.pieces.find((p) => p.id === pieceId);
    if (!piece) return;
    setKept({ ...words, pieceId });
    setEditing(piece);
  };
  // B15 (page 30; #1672): a hoard's box opens Treasure here; a magic item's eye also names the item wherever it is held.
  const hoards = useHoards({ db, user, campaign, row, place: readEntry?.data ?? null, from: readEntry?.from ?? null, turns, onEdit: editPiece, onChanged });
  // A person's box, and a creature's stat line, open the sheet of that entry (#1673; 97-G29, 97-G32).
  const [creature, setCreature] = useState<{ words: EntryWords; at: EntrySheetAt; onFight: (button: Element) => void } | null>(null);
  const person = usePersonThings({
    db,
    user,
    campaign,
    row,
    pieces,
    placePack: place?.pack?.packId ?? null,
    turns,
    keyOf: (packId, entryId) => (packPlaces ? (placeOf(packPlaces, packId, entryId)?.key ?? null) : null),
    onEdit: editPiece,
    onChanged,
  });
  useEffect(() => {
    now.current = { busy: editing !== null || hoards.isOpen || person.isOpen || creature !== null, pieces };
  });

  const [regionOpen, setRegionOpen] = useState(false);
  // The Region sheet's eyes (rgs-2). Reading ahead, an eye works on a place the party is in (ppf-2: the Area both places
  // sit in) and explains on any other; between expeditions a section can't be shared (the database refuses it).
  const partyIsIn = (owner: ChainEntry) => samePlace(owner, current) || (!!current && !!packPlaces && ancestorsOf(packPlaces, current).some((p) => samePlace(p, owner)));
  const regionEyes = useRegionEyes({
    db,
    user,
    campaignId: campaign.id,
    group,
    chain: placeChain,
    open: regionOpen,
    refused: (owner, what) => (between && what === 'section' ? NOT_SHOWN_YET : reading && !partyIsIn(owner) ? NOT_HERE : null),
  });
  // The thing a box of the book's text opened.
  const [bookEntry, setBookEntry] = useState<BookDetail | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [elsewhere, setElsewhere] = useState(false);

  // The page holds the Scene's accent (Move on), so the strip's advance is plain (5b).
  useHoldAccent(!between);
  const paused = useStripIsPaused();
  // One accent (st-2; notices-for-the-gm, "Move on", mc-27 as changed): Move on, whatever waits behind Notices and the
  // "!" (no waiting item takes it), except while no session runs (Start or Resume session), while Treasure here, a creature's or a person's sheet or Edit
  // piece is open (its own button, page 44, TR1's note), and in town between expeditions, where Move on can't act
  // (piece E; TW1; Start expedition is the ⋯ menu's, #1670).
  const moveOnAccent = !between && !paused && !editing && !hoards.isOpen && !person.isOpen && !creature;

  const name = place ? numberedName(current?.key ?? null, place.name) : 'Where are we?';
  // The pieces in the book's order (p2p-10): not drawn on the card any more (#1671); who the party can meet, and a find or
  // a person a box opens, are still read from them.
  const ordered = useMemo(() => bookOrder(pieces), [pieces]);
  // The party's place in its pack, for who can be met there; and the campaign's entries, for what a box opens.
  const packData = readEntry?.data ?? null;
  const linesPackId = place?.pack?.packId ?? null;
  const linesEntryId = place?.pack?.entryId ?? null;
  const linesPlace = useMemo(
    () => (linesPackId !== null && linesEntryId !== null ? { packId: linesPackId, entryId: linesEntryId, data: packData ?? {} } : null),
    [linesPackId, linesEntryId, packData],
  );
  const cardLines = useCardLines(db, campaign.id);
  // Who the party can meet where it is, for the Encounter tile's sheet (EN5; #1678), during an expedition.
  const here = useMemo(() => (!between && cardLines ? { meetables: meetablesAt(ordered, linesPlace, cardLines.read), read: cardLines.read } : null), [between, cardLines, ordered, linesPlace]);
  const [encounterOpen, setEncounterOpen] = useState(false);
  const inDungeon = dungeon !== null && !between && inTheDark;
  const meeting = useMeetAtPlace({ db, user, campaignId: campaign.id, placeId: place?.id ?? null, group: groupLabel ? group : null });
  // The big map (dungeon-maps DM4, #957): on a level that keeps a grid, the map tile and Move on open it.
  const { opens: bigHere, doorsSent } = useBigMapHere(db, user, campaign.id, place, inDungeon && !!row && !!expeditionId);
  const [bigOpen, setBigOpen] = useState(false);

  // The card's own place while reading ahead (B2): its name and its entry. The party's stand as they are for the tiles,
  // the map and the line that says where the party is.
  const cardName = reading ? numberedName(reading.key, reading.name) : name;
  const cardEntry = reading ? (aheadNow?.entry ?? null) : readEntry;
  // The Link in text (pw-5; 55-8 A): a name a fact or a watch lead marks opens its book entry, read from the card's
  // own pack (the read place's, reading ahead); plain words until the campaign's entries are read.
  const linksPack = reading ? reading.packId : linesPackId;
  const factLinks = cardLines ? (link: LinkMark) => cardLines.linkDetail(link, linksPack) : undefined;

  // With no units read, a way's time can't be said: it says so, never a tap with no answer.
  const openTravel = () => (units ? setMoveOpen(true) : blocked.explain("The campaign's rules can't be read just now. Try again in a moment.", ''));
  const strip = useGmScenePage()?.now ?? null;
  const night = strip?.nights.includes(group) === true;
  const travelOn = () => (night ? blocked.explain(NIGHT_WORDS.open, '') : between ? blocked.explain(NOT_UNDER_WAY.title, NOT_UNDER_WAY.why) : bigHere ? setBigOpen(true) : place?.pack ? openTravel() : setElsewhere(true));
  /** A way with no time (SB10), from Travel or from the caller's ask (`ask`, #2288): the lock first, then the party is there. */
  const moveNoTime = async (to: MoveRequest['to'], openLock: () => Promise<boolean>, ask: string | null = null): Promise<boolean> => {
    if (night) {
      blocked.explain(NIGHT_WORDS.open, '');
      return false;
    }
    const far = placeOf(packPlaces ?? [], to.packId, to.entryId);
    if (!far) {
      setMoveOpen(false);
      blocked.explain(packPlaces ? "That place isn't in an attached pack any more." : 'Still reading the pack…', '');
      return false;
    }
    if (!(await openLock())) return false;
    setMoveOpen(false);
    return actions.move({ kind: 'pack', place: far }, markRoom, ask);
  };
  // The place's map (S13): the page's map tile. It waits for the pack's places, so a spot finds the map of the place it
  // is in.
  const mapPart = place && (!place.pack || packPlaces) && (
    <PlaceMapPart key={place.id} db={db} user={user} campaignId={campaign.id} place={place} upTrail={upTrail} nameOf={nameOf} keyOf={keyOf} {...(bigHere ? { onOpen: () => setBigOpen(true) } : {})} />
  );

  const spotsCard = spots.length > 0 && (
    <section className="place-page__box" aria-label="Locations">
      {/* p2p-1: "Spots here" reads "Locations". */}
      <h3 className="place-page__heading">Locations</h3>
      <ul className="place-page__rows">
        {spots.map((s) => (
          <li key={s.entryId} className="place-page__spot">
            <span className="place-page__spot-name">{numberedName(s.key, s.name)}</span>
            {lines?.get(s.entryId) && <span className="place-page__spot-line">{lines.get(s.entryId)}</span>}
          </li>
        ))}
      </ul>
      {couldNotRead(spotRead) && <PictureFailed words={LINES_UNREAD} onRetry={retryPack} />}
    </section>
  );

  const found = loadedTables && facts ? facts.tableIds.flatMap((id) => (loadedTables.get(id) ? [loadedTables.get(id)!] : [])) : [];
  const tablesCard = facts && facts.tableIds.length > 0 && (
    <section className="place-page__box" aria-label="Tables">
      <h3 className="place-page__heading">Tables</h3>
      {couldNotRead(tablesRead) ? (
        <PictureFailed words={TABLES_UNREAD} onRetry={retryPack} />
      ) : loadedTables === null ? (
        <SkeletonRows rows={Math.min(3, facts.tableIds.length)} label="Loading the tables" />
      ) : found.length === 0 ? (
        <p className="place-page__hint">The tables it names aren't in your packs.</p>
      ) : (
        <div className="table-list">
          {found.map((t) => (
            <TableListItem key={t.id} page table={t} tag={t.die ?? ''} onOpen={() => openRows(t.id, false, tappedButton())} />
          ))}
        </div>
      )}
    </section>
  );

  const head = (
    <>
      <PlaceTrail up={trail} onOpen={setFinding} />
      <div className="place-page__title-row">
        <div className="place-page__title-words">
          {/* No line under the name (p2p-10; the description is the first piece, shown once). */}
          <h2 className="place-page__name">{cardName}</h2>
          {terrain && !reading && <p className="place-page__around">{`Around them: ${terrain}`}</p>}
        </div>
      </div>
    </>
  );

  // After a move onto a dungeon level with a grid, the marker stands at the room's number (#960; 82-9).
  const markRoom = (p: PickedPlace) => {
    const pack = p.kind === 'pack' ? { packId: p.place.packId, entryId: p.place.entryId } : p.kind === 'place' ? p.place.pack : null;
    return pack ? markAtRoom(db, user, campaign.id, group, pack) : Promise.resolve(null);
  };

  // Reading ahead (97-G37): the way back, and Relocate, the GM's quickest way to put the party anywhere, out of a dungeon
  // too. It is Where now?'s own move: at once, no time passes, the arrival step runs, and its Undo is the log's.
  const relocate = async () => {
    if (!reading || relocating.current) return;
    if (between) return blocked.explain(NOT_UNDER_WAY.title, NO_RELOCATE_BETWEEN);
    // Held until the page reads the party's new place, which ends the reading.
    relocating.current = true;
    const moved = await actions.move({ kind: 'pack', place: reading }, markRoom);
    if (!moved) relocating.current = false;
  };
  // Region, under the Rules tile (#1742; 97-G67, 97-G68): of the card's own place, at a place from a pack or one read
  // ahead.
  const openRegion = (tile: Element) => {
    if (!reading && !place?.pack) return blocked.explain(NO_REGION.title, NO_REGION.why, tile);
    if (placeChain.length > 0) return setRegionOpen(true);
    blocked.explain(chains[chainKey] === undefined ? 'Still reading the pack…' : cardEntry ? 'Couldn’t load this region.' : "This place isn't in an attached pack any more.", '', tile);
  };
  // What a box of the book's text opens until its own ticket (#1673 to #1675, #1678): what stands behind it today. Reading
  // ahead, a sheet that hands something out or starts an encounter says that the party isn't here; an entry still reads.
  const tapBox = (tap: BookTap<BookEntry>, button: Element) => {
    switch (tap.kind) {
      case 'fight': {
        if (reading) return notHere();
        return void meetFoes(tap.foes, button);
      }
      case 'npc':
        return openEntry('npc', tap.id, button);
      case 'item': {
        // Treasure still here is given or destroyed from its own sheet (#1674); any other item is read.
        const open = reading ? null : hoards.itemNamed(tap.entry?.packEntryId ?? tap.id);
        return open ? open() : readBookEntry(tap.id, button);
      }
      case 'rule':
        return openHits(tap.rule, button);
      case 'hoard': {
        if (reading) return notHere();
        const open = hoards.hoardNamed(tap.name);
        return open ? open() : blocked.explain(NO_FIND, '', button);
      }
    }
  };
  /** Asks who a rule's box caught (97-G33); for a rule of the party's own place, as `rule.hit` takes it. */
  function openHits(rule: PlaceRule | null, button: Element) {
    if (!rule) return blocked.explain(NOT_IN_PACKS, '', button);
    if (reading) return notHere();
    if (between) return blocked.explain(NOT_UNDER_WAY.title, NO_HITS_BETWEEN, button);
    if (place?.pack) setHitting({ placeId: place.id, entryId: placeChain[0]?.entryId ?? place.pack.entryId, rule });
  }
  /** Opens the encounter panel with who a Danger box or a table's row names; false when it says why not. */
  function meetFoes(named: RowFoes, button: Element | null): boolean {
    return meetWho(foesToMeet(named), button);
  }
  function meetWho(foes: Meetable[], button: Element | null): boolean {
    if (between) blocked.explain(NOT_UNDER_WAY.title, NO_ENCOUNTERS_BETWEEN, button);
    else if (foes.length === 0) blocked.explain(NOT_IN_PACKS, '', button);
    else meeting.meet(foes, button, false);
    return !between && foes.length > 0;
  }
  /** A table's rows (97-G34), from the card's words (`ahead` at a place read ahead) or from Tables, the party's. */
  function openRows(tableId: string, ahead: boolean, button: Element | null) {
    if (!cardLines) return blocked.explain('Still reading the pack…', '', button);
    const opened = openedTable(cardLines.read, ahead ? linksPack : linesPackId, tableId);
    if (opened) setOpenTable({ ...opened, ahead });
    else blocked.explain(NOT_IN_PACKS, '', button);
  }
  /** A creature's or a person's sheet, from the card's pack first. Its Fight closes it, unless it says why not. */
  function openEntry(kind: 'statBlock' | 'npc', id: string, button: Element, box?: RowFoes) {
    if (!cardLines) return blocked.explain('Still reading the pack…', '', button);
    const words = entryWordsOf(cardLines.read, linksPack, kind, id);
    const who = entryToMeet(cardLines.read, linksPack, cardEntry?.data ?? {}, kind, id, box);
    if (!words) return blocked.explain(NOT_IN_PACKS, '', button);
    const held = reading ? (from: Element | null) => blocked.explain(NOT_HERE.title, NOT_HERE.why, from) : null;
    const eyeHeld = held ?? (between ? (from: Element | null) => blocked.explain(NOT_SHOWN_YET.title, NOT_SHOWN_YET.why, from) : null);
    const at = { db, user, campaignId: campaign.id, group, explain: blocked.explain, held, eyeHeld };
    const fight = (close: () => void) => (from: Element) => {
      if (held) held(from);
      else if (meetWho(who, from)) close();
    };
    if (kind === 'statBlock') return setCreature({ words, at, onFight: fight(() => setCreature(null)) });
    const piece = reading ? null : (pieces.find((p) => personIdOf(p) === id) ?? null);
    person.open({ words, piece, at, onFight: fight(person.close) });
  }
  /** An item's own words, from the card's pack first; the pop-up from the box where no attached pack has it. */
  function readBookEntry(id: string, button: Element) {
    if (!cardLines) return blocked.explain('Still reading the pack…', '', button);
    const detail = bookReader(cardLines.read, linksPack).lineOf(`item/${id}`)?.detail;
    if (detail) setBookEntry(detail);
    else blocked.explain(NOT_IN_PACKS, '', button);
  }
  const bookOf = (data: Record<string, unknown>, packId: string) => (
    <PlaceBook
      key={reading ? `ahead:${aheadKey}` : `${place?.id ?? ''}:${group}`}
      db={db}
      user={user}
      campaignId={campaign.id}
      data={data}
      packId={packId}
      read={cardLines?.read ?? null}
      eyes={reading ? { blocked: notHere, group } : between || !place ? { blocked: notYet, group } : { placeId: place.id, group }}
      explain={blocked.explain}
      onTap={tapBox}
      onCreature={(id, button, box) => openEntry('statBlock', id, button, box)}
      onTable={(id, button) => openRows(id, !!reading, button)}
      traps={{ group, placeId: reading ? null : (place?.id ?? null), party: callerNow.people, held: reading ? NOT_HERE : between ? { title: NOT_UNDER_WAY.title, why: NO_TRAPS_BETWEEN } : null, onDone: onChanged }}
    />
  );

  // The book's own words, nothing the app rewrote (#1671; srp-1): no pieces, no book mode. A place made by hand has none.
  const bookPart =
    place?.pack &&
    (entry?.key !== packKey ? (
      <SkeletonRows rows={3} label="Reading the place" />
    ) : readEntry ? (
      bookOf(readEntry.data, place.pack.packId)
    ) : (
      <PictureFailed words={BOOK_UNREAD} onRetry={retryPack} />
    ));
  // The place's picture, under the card: page 97 gives it no place yet.
  const picturePart = place && row && picture && (
    <section className="place-page__box" aria-label="Picture">
      <ul className="place-page__rows place-page__pieces">
        <PictureSection key={`picture:${place.id}`} db={db} user={user} campaign={campaign} place={place} row={row} picture={picture} onChanged={onChanged} onEyeBlocked={between ? notYet : undefined} />
      </ul>
    </section>
  );
  // A piece's edit, its sheet while it is open (sf-16), from a find's or a person's sheet.
  const editSheet = place && editing && (
    <EditPiece
      key={`edit:${editing.id}:${editing.version}`}
      editing={editing}
      who={who}
      onSave={(kind, text) => actions.edit(editing, kind, text)}
      onRemove={() => void actions.remove(editing)}
      kept={kept?.pieceId === editing.id ? kept : undefined}
      onReopen={(words) => reopen(editing.id, words)}
      onClose={() => setEditing(null)}
    />
  );

  // The place read ahead (B2; LA3): its words as the party's place has them, every eye shut (a show belongs to a visit,
  // and this place has none). A tap on an eye, or a send or a give in the Calls sheet, explains in a pop-up (the driver's
  // ruling "A", 2026-11-19, and the local review of #1044): nothing is written. The rules and the calls stay readable;
  // Region's own eyes: regionEyes.tsx.
  const aheadPart =
    reading &&
    (aheadNow === null ? (
      <SkeletonRows rows={3} label="Reading the place" />
    ) : aheadNow.entry === null ? (
      <PictureFailed words={BOOK_UNREAD} onRetry={() => setAheadTry((n) => n + 1)} />
    ) : (
      bookOf(aheadNow.entry.data, reading.packId)
    ));

  // Calls to adventure (B19; p2p-15, ⚑ 8): in a settlement always; at a place from a pack only where one of its calls
  // comes from a person there (CallsLine decides, from the hooks); never at a place typed by hand. Reading ahead, the
  // same rule for the place read.
  const callsAt: CallsAt | null = reading
    ? reading.settlement
      ? { settlement: true }
      : { settlement: false, packId: reading.packId, key: reading.key, name: reading.name }
    : !place
      ? null
      : isSettlement(place)
        ? { settlement: true }
        : current
          ? { settlement: false, packId: current.packId, key: current.key, name: current.name }
          : null;
  const callsName = reading ? aheadNow?.page?.place.playersName || reading.name : place?.playersName || place?.name || '';

  // A town (piece E; TW1): "Overview" where TW1 has the facts, and the watch's box last (trb-1). The party's own town
  // only: reading ahead, the card is the read place's, as before.
  const inTown = !reading && isSettlement(place);
  const overview = inTown ? townOverview(place?.safety, townRules) : '';
  const overviewPart = overview && (
    <div className="place-facts__facts" role="group" aria-label="Overview">
      <LeadText line={{ lead: 'Overview', text: overview }} />
    </div>
  );
  const watch = inTown ? (facts?.watch ?? null) : null;
  const watchRead = watchName?.key === watchKey ? watchName.name : '';
  const watchPart = watch && (
    <>
      <PlaceWatchBox watch={watch} fightsAs={couldNotRead(watchRead) ? '' : watchRead} links={factLinks} />
      {couldNotRead(watchRead) && <PictureFailed words={WATCH_UNREAD} onRetry={retryPack} />}
    </>
  );

  // A Dungeon (DT6; frame 82-1). In the card under the head, Hidden here (#949), then the book's words, those read aloud
  // first (story 49; #1671). Under the card the turn (GmTurnTile, #946) with its distance and
  // Familiar ground, and no encounter check tile (pp93-1, gpp-2). What a character does is said aloud (pts-1).
  const turn = inDungeon ? dungeon : null;
  const sceneMover = useSceneMover();
  // Held with no session: the pop-up from Next turn while it is on the page (92-8), else centred (the band's sheet closed).
  const nextTurn = (event?: { currentTarget: Element }) => {
    const mover = sceneMover();
    if (mover) return mover.next(event?.currentTarget);
    blocked.explain(NEXT_TURN_HELD, '', onScreen(event?.currentTarget) ? event.currentTarget : null);
    return false;
  };
  // The turn tile with Familiar ground runs across the card's whole width, not half (gpp-9).
  const turnTiles = turn && !reading && turn.perStep && (
    <TileGrid label="The turn">
      {/* The map has the same Familiar ground switch: the tile reads its mark again once the map closes. */}
      <GmTurnTile key={bigOpen ? 'map' : 'page'} db={db} user={user} campaignId={campaign.id} group={group} modeName={turn.modeName} step={turn.step} perStep={turn.perStep} members={turn.members} turnAt={turn.turnAt} cols={4} />
    </TileGrid>
  );
  const hiddenHere = searching && !between && !reading && row && place?.pack && (
    <div className="place-page__meet">
      <GmHiddenHere db={db} user={user} campaignId={campaign.id} row={row} setting={searching.actions} nameOf={searching.nameOf} stepAt={searching.stepAt} onlyWhereHidden={!inDungeon} onChanged={changed} />
    </div>
  );
  useGmScenePageGroup(group);
  const openEncounter = useCallback(() => {
    if (!sceneMover()?.openCheckWithNoTable(group)) setEncounterOpen(true);
  }, [sceneMover, group]);
  useGmScenePageEncounter(openEncounter);
  const checkDue = !between && checkDueFor(strip?.checks ?? [], group) !== null;
  const top = (
    <GmTopTiles
      db={db}
      user={user}
      campaignId={campaign.id}
      group={group}
      callerNow={callerNow}
      notesOn={reading ? null : place}
      onNoNotes={(tile) => {
        const why = reading ? NOT_HERE : NO_PLACE_FOR_NOTES;
        blocked.explain(why.title, why.why, tile);
      }}
      dungeon={inTheDark}
      weather={strip?.weather ?? null}
      onWeather={() => sceneMover()?.weather()}
      checkDue={checkDue}
      onEncounter={(tile) => (between ? blocked.explain(NOT_UNDER_WAY.title, NO_CHECKS_BETWEEN, tile) : openEncounter())}
    />
  );
  const bottom = (
    <GmBottomTiles
      db={db}
      user={user}
      campaignId={campaign.id}
      party={callerNow.people}
      onRegion={(tile) => openRegion(tile)}
      accent={moveOnAccent}
      step={between ? null : (strip?.step ?? null)}
      onStep={(tile) => nextTurn({ currentTarget: tile })}
      travel={place ? 'Travel' : 'Set place'}
      onTravel={travelOn}
    />
  );

  // The card: the trail and the head, Hidden here, the book's words, then what waits for its own ticket. Reading ahead (LA3): the line first, then the read place's own card; the tiles, the map and
  // what stands under the card stay the party's.
  const card = (
    <section className="place-page__card" aria-label={reading ? `Reading ahead: ${cardName}` : `Where ${who} is`}>
      {reading && <ReadAheadBar partyAt={name} relocate={{ words: `Relocate ${groupLabel ?? 'party'}`, onTap: () => void relocate() }} onBack={() => setAheadAt(null)} />}
      {head}
      {hiddenHere}
      {reading ? aheadPart : bookPart}
      {callsAt && <CallsLine db={db} user={user} campaign={campaign} placeName={callsName} at={callsAt} onBlocked={reading ? notHere : undefined} />}
      {overviewPart}
      {watchPart}
    </section>
  );

  // Under the card, until their own tickets: a town's parts and its time, a day's travel, the dungeon's turn, the place's
  // Locations and Tables.
  const under = (
    <>
      {inTown && town && (
        <section className="place-page__box" aria-label="In town">
          {town}
        </section>
      )}
      <GmSceneTime />
      {picturePart}
      {day}
      {turnTiles}
      {spotsCard}
      {tablesCard}
      {foot}
    </>
  );

  return (
    <BookFaces>
      <GmScenePage
        top={top}
        bottom={bottom}
        marching={marching}
        card={
          <>
            {/* A waiting encounter's panel is over the place's card, which is shrunk under it (SB7, 97-G13; #1679). */}
            <EncounterStage place={card} name={cardName || 'the place'} />
            {under}
          </>
        }
        map={mapPart}
      />
      {finding && packPlaces && <PlacesSheet of={finding} places={packPlaces} partyAt={current} onRead={readAhead} onClose={() => setFinding(null)} />}
      {blocked.sheet}
      {encounterOpen && <EncounterSheet group={group} here={here} onMeet={(picked, button) => meeting.meet(picked, button, true)} onClose={() => setEncounterOpen(false)} />}
      {meeting.sheet}
      {editSheet}
      {bookEntry && <BookDetailPopUp detail={bookEntry} onClose={() => setBookEntry(null)} />}
      {/* What the players suggest (SB16, #1690): a line of the GM's notices. */}
      {expeditionId && <GmSuggestions db={db} user={user} campaignId={campaign.id} group={group} night={night} onTravel={travelOn} onRest={(length) => sceneMover()?.rest(group, length)} />}
      {/* The caller's ask (sl-1, #911; 81-3 C): an item of Notices, Move making the GM's move as built. */}
      <CallerAsks db={db} user={user} campaignId={campaign.id} expeditionId={expeditionId} group={group} onNoTime={moveNoTime} />
      <ExploringOffer now={!between && way === undefined ? null : { placeId: place?.id ?? null, way: between ? null : (exploring ?? 'wilderness'), groupLabel, expeditionId, settlement: atSettlement }} />
      {hoards.sheets}
      {person.sheets}
      {creature && <CreatureSheet {...creature} onClose={() => setCreature(null)} />}
      {regionOpen && <RegionSheet levels={levelsAt(placeChain)} eyes={regionEyes} links={factLinks} onClose={() => setRegionOpen(false)} />}
      {openTable && <PlaceTableSheet db={db} user={user} campaignId={campaign.id} opened={openTable} held={openTable.ahead ? notHere : null} onFoes={meetFoes} explain={blocked.explain} onClose={() => setOpenTable(null)} />}
      {hitting && hitting.placeId === place?.id && !reading && !between && (
        <WhoSlippedSheet db={db} user={user} campaignId={campaign.id} group={group} {...hitting} explain={blocked.explain} onDone={onChanged} onClose={() => setHitting(null)} />
      )}
      {moveOpen && place?.pack && expeditionId && units && (
        <MoveOnWiring
          db={db}
          user={user}
          campaignId={campaign.id}
          expeditionId={expeditionId}
          onClose={() => setMoveOpen(false)}
          group={group}
          mode={exploring ?? 'wilderness'}
          units={units}
          callerNow={callerNow}
          onNoTime={(to, openLock) => void moveNoTime(to, openLock)}
          onBlocked={(words) => {
            // A refusal (92-8); Move on's sheet has closed, so the centred pop-up (#1344's carried line).
            setMoveOpen(false);
            blocked.explain(words, '');
          }}
          onMoved={() => setMoveOpen(false)}
          onElsewhere={() => {
            setMoveOpen(false);
            setElsewhere(true);
          }}
        />
      )}
      {/* Kept open once opened: a move to another level changes the place, and bigHere reads again (#960). */}
      {bigOpen && dungeon && place && (
        <DungeonMap
          db={db}
          user={user}
          campaignId={campaign.id}
          place={place}
          group={group}
          perStep={dungeon.perStep}
          members={dungeon.members}
          membersOf={dungeon.membersOf}
          turnAt={dungeon.turnAt}
          party={callerNow.people}
          keyOf={keyOf}
          {...(strip?.step ? { nextLabel: strip.step } : {})}
          onNextTurn={(button) => nextTurn({ currentTarget: button })}
          onClose={() => setBigOpen(false)}
          onChanged={changed}
          regionalTables={regionalTables}
        />
      )}
      {/* The players' pictures held back are made from here too (#1910); while the big map is open, it makes them. */}
      {doorsSent && !bigOpen && <HeldPictures key={`${doorsSent.dungeon.packId}:${doorsSent.dungeon.levels[0]?.entryId}`} db={db} user={user} campaignId={campaign.id} {...doorsSent} />}
      {elsewhere && (
        <PlacePicker
          db={db}
          campaignId={campaign.id}
          title={place ? 'Where now?' : 'Where are we?'}
          recent={recent}
          current={place}
          allowUnnamed
          onPick={(picked) => {
            setElsewhere(false);
            void actions.move(picked, markRoom);
          }}
          onClose={() => setElsewhere(false)}
        />
      )}
    </BookFaces>
  );
}
