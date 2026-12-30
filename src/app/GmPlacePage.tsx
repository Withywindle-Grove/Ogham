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
//   the Caller tile, #1677). What a box's tap opens, and the pack's reads: placeBookHere.tsx (#2303). Under the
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
import { couldNotRead, isSettlement, loadPackPlaces, loadPlaceLines, loadStatBlockName, type CouldNotRead, type GroupPlace, type Piece, type Place } from '../modules/expedition/placePlay.ts';
import { chainInSettlement } from '../modules/expedition/areas.ts';
import { townOverview, type TownRules } from '../modules/expedition/town.ts';
import type { ChainEntry } from '../modules/expedition/placeRules.ts';
import { isComing } from '../modules/expedition/placeTaps.ts';
import { ancestorsOf, keyedName, placeOf, placesInside, type PackPlace } from '../modules/expedition/placeTree.ts';
import { mapKeyOf } from '../modules/expedition/mapKey.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { RegionSheet } from './RegionSheet.tsx';
import { useRegionEyes } from './regionEyes.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { peopleNamed } from './bookItemTap.tsx';
import { CallsLine, type CallsAt } from './CallsToAdventure.tsx';
import { PlaceMapPart } from './PlaceMap.tsx';
import { useMapRoom } from './placeMapRoom.ts';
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
import { usePersonThings } from './PersonSheet.tsx';
import { EditPiece, PictureFailed, PictureSection, type DroppedWords } from './PlaceCard.tsx';
import { PlaceBook } from './PlaceBook.tsx';
import { NOT_HERE, NOT_SHOWN_YET, NOT_UNDER_WAY, refusedAt, sheetHeld, STILL_SAVING, useBookTaps, usePlaceReads, type Standing } from './placeBookHere.tsx';
import { LeadText, PlaceWatchBox } from './PlaceFacts.tsx';
import { useCardLines } from './placeLinesAtHand.ts';
import { useTravelAhead } from './travelAhead.ts';
import { meetablesAt } from './placeMeet.ts';
import { lineToEdit } from '../modules/expedition/shownBefore.ts';
import { NO_WAY_YET } from './Exploration.tsx';
import { useShownBefore, type ShownBefore } from './useShownBefore.ts';
import { useMeetAtPlace } from './MeetAtPlace.tsx';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { PlacePicker, type PickedPlace } from './PlacePicker.tsx';
import { usePlaceActions } from './placeActions.ts';
import { useHoldAccent, useStripIsPaused } from './sceneWaiting.tsx';
import { EncounterSheet } from './EncounterSheet.tsx';
import { EncounterStage } from './EncounterStage.tsx';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import { skyOf, wayOfExploring, type WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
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
  /** The way that the group's weather goes by, as the database says it (#2438); null where it doesn't say. */
  sky?: WayOfExploring | null;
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

export { NOT_HERE, NOT_SHOWN_YET, NOT_UNDER_WAY };

/** The Encounter tile's tap between expeditions: no check runs. */
const NO_CHECKS_BETWEEN = 'Encounter checks run during an expedition: open ⋯ and tap Start expedition.';
/** Relocate's tap between expeditions. */
const NO_RELOCATE_BETWEEN = 'The party can be relocated during an expedition: open ⋯ and tap Start expedition.';
export const BOOK_UNREAD = 'Couldn’t read this place’s book text.';
/** The Region tile's tap at a place added by hand, or at none. */
export const NO_REGION = { title: 'Nothing about this region', why: 'Knowledge and Rules come with a place from a pack.' } as const;
/** The Notes tile's tap where the group is at no place (#1677): notes are a place's. */
const NO_PLACE_FOR_NOTES = { title: 'No place yet', why: 'Notes are kept with a place. Set one first.' } as const;
/** The warning lines for a read of the pack that failed (#969): said so, never shown as "nothing". */
export const LINES_UNREAD = 'Couldn’t load the places’ lines.';
export const TABLES_UNREAD = 'Couldn’t load the tables.';
export const WATCH_UNREAD = 'Couldn’t load the watch’s stat block.';

/** No pieces: one list, so that what is worked out from it is kept. */
const NO_PIECES: Piece[] = [];

/** The same place of the same pack. */
const samePlace = (a: Pick<PackPlace, 'packId' | 'entryId'> | null | undefined, b: Pick<PackPlace, 'packId' | 'entryId'> | null | undefined): boolean => !!a && !!b && a.packId === b.packId && a.entryId === b.entryId;

/** The pieces in the book's order (p2p-10): the description once, first (a long one the pack split keeps its parts in order), then the rest as they stand. */
const bookOrder = (pieces: readonly Piece[]): Piece[] => [...pieces.filter((p) => p.kind === 'description'), ...pieces.filter((p) => p.kind !== 'description')];

export function GmPlacePage({ db, user, campaign, expeditionId, group, groupLabel, row, recent, regionalTables, terrain = null, marching = null, turns = null, townRules = null, town = null, day = null, foot = null, dungeon = null, searching = dungeon, mode = null, way, sky = null, units, callerNow, onChanged }: GmPlacePageProps) {
  const place = row?.place ?? null;
  const pieces = row?.pieces ?? NO_PIECES;
  const picture = row?.picture ?? null;
  // The move is shown and its answer is not in (#2302): the place's words show, and nothing of the visit may be read by
  // its row or changed until then.
  const coming = isComing(row);
  const visited = coming ? null : row;
  // The place the party is at, by its pack's entry where it has one: the same before and after the database makes it.
  const placeKey = place?.pack ? `${place.pack.packId}/${place.pack.entryId}` : (place?.id ?? '');

  // The pack's places (the trail, the spots, the place's kind and pack).
  const [packPlaces, setPackPlaces] = useState<readonly PackPlace[] | null>(null);
  const [packPlacesTried, setPackPlacesTried] = useState(false);
  const fromPack = !!place?.pack;
  useEffect(() => {
    if (!fromPack) return;
    let live = true;
    void loadPackPlaces(db, campaign.id).then((found) => {
      if (!live) return;
      setPackPlaces(found);
      setPackPlacesTried(true);
    });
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
  if (aheadAt && place && aheadAt.from !== placeKey) setAheadAt(null);
  const relocating = useRef(false);
  const reading = aheadAt && current && place && aheadAt.from === placeKey && !samePlace(aheadAt.at, current) ? aheadAt.at : null;
  // The card's own place: the one read ahead, else the party's.
  const shown = reading ?? current;
  const trail = shown && packPlaces ? ancestorsOf(packPlaces, shown).reverse() : [];
  const readAhead = (at: PackPlace) => {
    setFinding(null);
    relocating.current = false;
    if (place) setAheadAt(samePlace(at, current) ? null : { at, from: placeKey });
  };
  const blocked = useBlockedSheet();
  const notHere = () => blocked.explain(NOT_HERE.title, NOT_HERE.why);
  // In town between expeditions (piece E): nothing on the card shows or moves anything.
  const between = expeditionId === null;
  const standing: Standing = { ahead: reading !== null, underWay: !between, coming };
  const stillSaving = (tile?: Element) => blocked.explain(STILL_SAVING.title, STILL_SAVING.why, tile);
  const eyeRefused = refusedAt(standing, 'eye');
  const eyeBlocked = eyeRefused && (() => blocked.explain(eyeRefused.title, eyeRefused.why));

  // The pack's words (placeBookHere.tsx): the party's place's entry and tables, the card's own place's chain, and the place
  // read ahead.
  const reads = usePlaceReads({ db, userId: user.id, campaignId: campaign.id, party: place?.pack ?? null, reading, again: !!useGmScenePage()?.exploringOpen });
  const aheadNow = reads.ahead;
  const readEntry = reads.entry;
  const facts = reads.facts;
  // A read of the pack's lines, tables or watch that failed says so with Try again (#969): each try reads them again.
  const { tries: packTry, retry: retryPack } = reads;
  // The map (S13): a spot no map names shows the map of the place it is in, named over the pop-up's title.
  const upTrail = (entryId: string) => {
    const at = packPlaces && current ? placeOf(packPlaces, current.packId, entryId) : undefined;
    return at && packPlaces ? [entryId, ...ancestorsOf(packPlaces, at).map((p) => p.entryId)] : [entryId];
  };
  const nameOf = (entryId: string) => (packPlaces && current ? (placeOf(packPlaces, current.packId, entryId)?.name ?? null) : null);
  // The GM's map key (FX3-6): the numbered places under the map's own place, by the GM's names.
  const keyOf = (entryId: string) => (packPlaces && current ? mapKeyOf(packPlaces, current.packId, entryId, current) : []);

  // The place's tables (the Tables card).
  const tablesRead = reads.tables;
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

  // The party's own place, whatever the card reads: in a Dungeon there is no Weather tile (SB6), and the
  // turn's parts stand on the page.
  const exploring = mode === null ? (way ?? null) : wayOfExploring({ chain: reads.partyChain, known: way, method: mode });
  const inTheDark = exploring === 'dungeon';
  // Outdoors, a place played as a Dungeon has the day's weather too; indoors no place has it (tsr-12, #2438).
  const noSky = exploring !== null && skyOf({ chain: reads.partyChain, known: sky, way: exploring }) === 'dungeon';
  const atSettlement = isSettlement(place) || (place?.pack ? (reads.partyChainRead ? chainInSettlement(reads.partyChainRead) : null) : false);
  // A change from Hidden here: the Scene reads again.
  const changed = onChanged;

  const actions = usePlaceActions({ db, user, campaign, group, groupLabel, regionalTables, onChanged, explain: blocked.explain });
  const { editing, setEditing, who } = actions;
  // sf-16 (page 44, EP1 E): the words "Changes dropped." left, for its Undo to open that piece's form with them again.
  // Every other way in (the arrow, a find sheet's edit row) opens the form from the piece's own words.
  const [kept, setKept] = useState<(DroppedWords & { pieceId: string }) | null>(null);
  // Of two lines of one person or hoard, the one players see or were shown before (#2672, #2673). While that is read, or when it can't be, the tap says so.
  const editPiece = (piece: Piece): boolean => {
    const { shownBefore } = now.current;
    const line = lineToEdit(piece, now.current.pieces, shownBefore?.lines ?? null);
    if (!line) {
      shownBefore?.retry();
      blocked.explain(NO_WAY_YET.notRead.title, NO_WAY_YET.notRead.why, tappedButton());
      return false;
    }
    setKept(null);
    setEditing(line);
    return true;
  };
  // Read by the Undo when it is tapped, not when the toast was shown (set below, once the find sheets are known).
  const now = useRef<{ busy: boolean; pieces: readonly Piece[]; shownBefore: ShownBefore | null }>({ busy: editing !== null, pieces, shownBefore: null });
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
  const hoards = useHoards({ db, user, campaign, row: visited, place: readEntry?.data ?? null, from: readEntry?.from ?? null, turns, onEdit: editPiece, onChanged });
  // A person's box opens the sheet of that entry (#1673; 97-G29, 97-G32).
  const person = usePersonThings({
    db,
    user,
    campaign,
    row: visited,
    named: peopleNamed(readEntry?.data ?? null, pieces),
    hands: sheetHeld(standing, blocked.explain),
    placePack: place?.pack?.packId ?? null,
    turns,
    keyOf: (packId, entryId) => (packPlaces ? (placeOf(packPlaces, packId, entryId)?.key ?? null) : null),
    onEdit: editPiece,
    onChanged,
  });
  const cardLines = useCardLines(db, campaign.id);
  const meeting = useMeetAtPlace({ db, user, campaignId: campaign.id, placeId: visited?.place?.id ?? null, group: groupLabel ? group : null });
  // The card's own entry and pack: the read place's, reading ahead; the party's stand as they are for the tiles, the map
  // and the line that says where the party is.
  const cardEntry = reading ? (aheadNow?.entry ?? null) : readEntry;
  const linesPackId = place?.pack?.packId ?? null;
  const linksPack = reading ? reading.packId : linesPackId;
  const taps = useBookTaps({
    db,
    user,
    campaignId: campaign.id,
    group,
    standing,
    place,
    pieces,
    chain: reads.chain,
    read: cardLines?.read ?? null,
    packs: { card: linksPack, party: linesPackId },
    linked: { places: packPlaces, shown, onPlace: readAhead },
    cardData: cardEntry?.data ?? null,
    hoards,
    person,
    meeting,
    explain: blocked.explain,
    onChanged,
  });
  const [encounterOpen, setEncounterOpen] = useState(false);
  const shownBefore = useShownBefore(db, pieces, hoards.isOpen || person.isOpen || encounterOpen);
  useEffect(() => {
    now.current = { busy: editing !== null || hoards.isOpen || person.isOpen || taps.creatureOpen, pieces, shownBefore };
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
    chain: reads.chain,
    open: regionOpen,
    refused: (owner, what) => refusedAt({ ahead: reading !== null && !partyIsIn(owner), underWay: !between, coming }, what === 'section' ? 'section' : 'region'),
  });
  const [moveOpen, setMoveOpen] = useState(false);
  const [elsewhere, setElsewhere] = useState(false);

  // The page holds the Scene's accent (Move on), so the strip's advance is plain (5b).
  useHoldAccent(!between);
  const paused = useStripIsPaused();
  // One accent (st-2; notices-for-the-gm, "Move on", mc-27 as changed): Move on, whatever waits behind Notices and the
  // "!" (no waiting item takes it), except while no session runs (Start or Resume session), while Treasure here, a creature's or a person's sheet or Edit
  // piece is open (its own button, page 44, TR1's note), and in town between expeditions, where Move on can't act
  // (piece E; TW1; Start expedition is the ⋯ menu's, #1670).
  const moveOnAccent = !between && !paused && !editing && !hoards.isOpen && !person.isOpen && !taps.creatureOpen;

  const name = place ? numberedName(current?.key ?? null, place.name) : 'Where are we?';
  // The pieces in the book's order (p2p-10): not drawn on the card any more (#1671); who the party can meet, and a find or
  // a person a box opens, are still read from them.
  const ordered = useMemo(() => bookOrder(pieces), [pieces]);
  // The party's place in its pack, for who can be met there; and the campaign's entries, for what a box opens.
  const packData = readEntry?.data ?? null;
  const linesEntryId = place?.pack?.entryId ?? null;
  const linesPlace = useMemo(
    () => (linesPackId !== null && linesEntryId !== null ? { packId: linesPackId, entryId: linesEntryId, data: packData ?? {} } : null),
    [linesPackId, linesEntryId, packData],
  );
  // Who the party can meet where it is, for the Encounter tile's sheet (EN5; #1678), during an expedition.
  const meetable = useMemo(() => (!between && cardLines ? { meetables: meetablesAt(ordered, linesPlace, cardLines.read, shownBefore.lines ?? undefined), read: cardLines.read } : null), [between, cardLines, ordered, linesPlace, shownBefore.lines]);
  const here = coming || shownBefore.reading ? null : meetable;
  const inDungeon = dungeon !== null && !between && inTheDark;
  // The big map (dungeon-maps DM4, #957): on a level that keeps a grid, the map tile and Move on open it.
  const { opens: bigHere, doorsSent } = useBigMapHere(db, user, campaign.id, place, inDungeon && !!row && !!expeditionId);
  const [bigOpen, setBigOpen] = useState(false);
  // Travel's list, read ahead of the tap (#2314), where Travel opens the list and not the big map.
  const travel = useTravelAhead({ db, userId: user.id, campaignId: campaign.id, expeditionId, placeId: visited && place?.pack && !bigHere ? place.id : null, entries: cardLines?.read ?? null });

  // The card's own place while reading ahead (B2): its name.
  const cardName = reading ? numberedName(reading.key, reading.name) : name;
  // The Link in text (pw-5; 55-8 A): a name a fact or a watch lead marks opens its book entry, read from the card's
  // own pack (the read place's, reading ahead); plain words until the campaign's entries are read.
  const factLinks = cardLines ? (link: LinkMark) => cardLines.linkDetail(link, linksPack) : undefined;

  // With no units read, a way's time can't be said: it says so, never a tap with no answer.
  const openTravel = () => (units ? setMoveOpen(true) : blocked.explain("The campaign's rules can't be read just now. Try again in a moment.", ''));
  const strip = useGmScenePage()?.now ?? null;
  const night = strip?.nights.includes(group) === true;
  const travelOn = () => (night ? blocked.explain(NIGHT_WORDS.open, '') : coming ? stillSaving() : between ? blocked.explain(NOT_UNDER_WAY.title, NOT_UNDER_WAY.why) : bigHere ? setBigOpen(true) : place?.pack ? openTravel() : setElsewhere(true));
  /** A way with no time (SB10), from Travel or from the caller's ask (`ask`, #2288): the lock first, then the party is there. */
  const moveNoTime = async (to: MoveRequest['to'], openLock: () => Promise<boolean>, ask: string | null = null): Promise<boolean> => {
    if (night) {
      blocked.explain(NIGHT_WORDS.open, '');
      return false;
    }
    if (coming) {
      stillSaving();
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
  // is in. While a move is saved, the last place's map keeps its room (#2345).
  const mapRoom = useMapRoom(place, coming ? 'wait' : !place?.pack || packPlaces ? 'read' : packPlacesTried ? 'never' : 'wait');
  const mapPart = mapRoom.maps.map(({ place: at, held }) => (
    <PlaceMapPart key={at.id} db={db} user={user} campaignId={campaign.id} place={at} held={held} onRead={() => mapRoom.onRead(at)} upTrail={upTrail} nameOf={nameOf} keyOf={keyOf} {...(bigHere ? { onOpen: () => setBigOpen(true) } : {})} />
  ));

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
            <TableListItem key={t.id} page table={t} tag={t.die ?? ''} onOpen={() => taps.openRows(t.id, 'party', tappedButton())} />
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
    if (reads.chain.length > 0) return setRegionOpen(true);
    blocked.explain(reads.chainComing ? 'Still reading the pack…' : cardEntry ? 'Couldn’t load this region.' : "This place isn't in an attached pack any more.", '', tile);
  };
  const trapRefused = refusedAt(standing, 'trap');
  const bookOf = (data: Record<string, unknown>, packId: string) => (
    <PlaceBook
      key={reading ? `ahead:${reading.packId}/${reading.entryId}` : `${placeKey}:${group}`}
      db={db}
      user={user}
      campaignId={campaign.id}
      data={data}
      packId={packId}
      read={cardLines?.read ?? null}
      eyes={coming && !reading ? { coming: stillSaving, group } : eyeBlocked || !place ? { blocked: eyeBlocked ?? notHere, group } : { placeId: place.id, group }}
      explain={blocked.explain}
      onTap={taps.tapBox}
      onCreature={(id, button, box) => taps.openEntry('statBlock', id, button, box)}
      onTable={(id, button) => taps.openRows(id, 'card', button)}
      giving={taps.giving}
      links={taps.links}
      traps={{ group, placeId: reading ? null : (visited?.place?.id ?? null), party: callerNow.people, held: trapRefused, onDone: onChanged }}
    />
  );

  // The book's own words, nothing the app rewrote (#1671; srp-1): no pieces, no book mode. A place made by hand has none.
  const bookPart =
    place?.pack &&
    (reads.entryComing ? (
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
        <PictureSection key={`picture:${place.id}`} db={db} user={user} campaign={campaign} place={place} row={row} picture={picture} onChanged={onChanged} onEyeBlocked={between ? () => blocked.explain(NOT_SHOWN_YET.title, NOT_SHOWN_YET.why) : undefined} />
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
      <PictureFailed words={BOOK_UNREAD} onRetry={reads.retryAhead} />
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
  const hiddenHere = searching && !between && !reading && visited && place?.pack && (
    <div className="place-page__meet">
      <GmHiddenHere db={db} user={user} campaignId={campaign.id} row={visited} setting={searching.actions} nameOf={searching.nameOf} stepAt={searching.stepAt} onlyWhereHidden={!inDungeon} onChanged={changed} />
    </div>
  );
  useGmScenePageGroup(group);
  const openEncounter = useCallback(() => {
    if (!sceneMover()?.openCheckWithNoTable(group)) setEncounterOpen(true);
  }, [sceneMover, group, setEncounterOpen]);
  useGmScenePageEncounter(openEncounter);
  const checkDue = !between && checkDueFor(strip?.checks ?? [], group) !== null;
  const top = (
    <GmTopTiles
      db={db}
      user={user}
      campaignId={campaign.id}
      callerNow={callerNow}
      notesOn={reading || coming ? null : place}
      onNoNotes={(tile) => {
        if (coming && !reading) return stillSaving(tile);
        const why = reading ? NOT_HERE : NO_PLACE_FOR_NOTES;
        blocked.explain(why.title, why.why, tile);
      }}
      dungeon={noSky}
      weather={strip?.weather ?? null}
      onWeather={() => sceneMover()?.weather()}
      checkDue={checkDue}
      onEncounter={(tile) => (coming ? stillSaving(tile) : between ? blocked.explain(NOT_UNDER_WAY.title, NO_CHECKS_BETWEEN, tile) : openEncounter())}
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
      held={night ? NIGHT_WORDS.open : undefined}
      noPlace={!place}
      onMoveOn={travelOn}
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
      {callsAt && <CallsLine db={db} user={user} campaign={campaign} placeName={callsName} at={callsAt} onBlocked={reading ? notHere : coming ? stillSaving : undefined} />}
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
        mapHeld={mapRoom.held}
      />
      {finding && packPlaces && <PlacesSheet of={finding} places={packPlaces} partyAt={current} onRead={readAhead} onClose={() => setFinding(null)} />}
      {blocked.sheet}
      {encounterOpen && <EncounterSheet group={group} here={here} onMeet={(picked, button) => meeting.meet(picked, button, true)} onClose={() => setEncounterOpen(false)} />}
      {meeting.sheet}
      {editSheet}
      {/* What the players suggest (SB16, #1690): a line of the GM's notices. */}
      {expeditionId && <GmSuggestions db={db} user={user} campaignId={campaign.id} group={group} night={night} onTravel={travelOn} onRest={(length) => sceneMover()?.rest(group, length)} />}
      {/* The caller's ask (sl-1, #911; 81-3 C): an item of Notices, Move making the GM's move as built. */}
      <CallerAsks db={db} user={user} campaignId={campaign.id} expeditionId={expeditionId} group={group} onNoTime={moveNoTime} />
      <ExploringOffer now={coming || (!between && way === undefined) ? null : { placeId: place?.id ?? null, way: between ? null : (exploring ?? 'wilderness'), outdoors: between ? null : !noSky, groupLabel, expeditionId, settlement: atSettlement }} />
      {hoards.sheets}
      {person.sheets}
      {taps.sheets}
      {regionOpen && <RegionSheet levels={levelsAt(reads.chain)} eyes={regionEyes} links={factLinks} onClose={() => setRegionOpen(false)} />}
      {moveOpen && place?.pack && expeditionId && units && (
        <MoveOnWiring
          db={db}
          user={user}
          campaignId={campaign.id}
          expeditionId={expeditionId}
          version={travel.version}
          readWays={travel.read}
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
          nextHeld={night ? NIGHT_WORDS.open : undefined}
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
