// The GM's place page (December dec-7 piece 5b; docs/plans/dec-7-5-place-page-and-map.md; rulings mc-31, mc-47,
// mc-50, mc-52, po-1, po-2, po-3; the lead's rulings on 5b's six scope checks, 2026-11-14). Approved pictures (pg-1,
// Francis 2026-11-13): design-december-mockups `11-gm-place-page-todays-parts.html` @ 77acc261, frames 1a, 1b, 2a, 2b,
// 4a to 4c, 5 to 8; `12-move-on-rows-and-waiting-proposals.html` @ 4ce2dba0, MO1 and W1 to W3.
//
// The Location's card redrawn (plan scene-point-to-point B3; rulings p2p-10 to p2p-12, p2p-14, p2p-15; page 23,
// `23-locations-and-reading-ahead.html` on design-p2p-reading-ahead, frames LA1, LA3, LA4, approved 2026-11-18,
// replacing page 11's frame 1b in these parts).
// The trail and reading ahead (plan scene-point-to-point B2; rulings p2p-8, p2p-9; page 23, LA1 to LA4, approved
// 2026-11-18; the driver's ruling "A", 2026-11-19): the trail reads and never moves the party. A tap on a place up it
// (an Area, or any place that is not a Region) opens the Locations panel: that place first, the party's own row marked
// "The party is here." with no tap, then each place in it, by key. A Region is plain words until its panel (LA2b) is
// approved. A row opens that place to read ahead: its own card, with the line "Reading ahead. The party is at …" and
// "Back to the party" (on a phone, in the fixed bar); the top and the right column stay the party's. The eyes are drawn,
// and a tap on one (or on any change to the place) explains in a pop-up that the party isn't there: nothing is written
// while reading ahead, but for the eye on the Knowledge of the Area the party is in (ppf-2, 2026-11-20), on its own
// sheet or under another of its Locations (sitting C of loop 4, ⚑ 7).
// The page is otherwise the place the party is in. Every part of today's place card has its place:
//   the card at the left: the trail (each place up it a tap that opens its Locations panel), the name numbered as the key
//   writes it with no line under it, the rule's icon buttons and Move on (the footprints, ⚑ 2; the accent, or plain
//   while something waits) at its right;
//   the book's own text for the GM, folded under the head ("From the book, for the GM", gt-1, page 15 home B; the
//   whole Scene's row S14), never sent: only the GM's device reads the place's pack entry;
//   Knowledge and Rules (a place from a pack); no "Players see" and no Rename (p2p-11); the calls line only where a
//   call of the place's adventure comes from a person there (B19; p2p-15, ⚑ 8), after Knowledge and Rules as page 11's
//   frame 1b placed it;
//   "Checks here" (the place's own check with its toggle and the pack's own sentence, the setting's as plain lines);
//   the pieces with no heading: the picture first, then the description once, its words naming other pieces bold and
//   underlined, then each further piece led by its own word, no kind word, each with the bare eye; the form in place;
//   at the foot Piece and Picture, then Hide all (no "+" and no count since #1133 B, I1 and G3); "Notes" fully folded, the source line inside.
//   the right column: "Waiting for you" (one part with Players: SceneTime's encounter cards, then what players ask),
//   "Spots here" at a place that holds spots (plain rows, no eye and no count: frame 8), the place's Tables, the marching
//   order.
//   a phone: one column, what waits first, the spots after the head; Move on fixed above the tab bar with the rule's
//   button beside it (set 1's frame 22; ⚑ 12).
// The map (5m-2, 5m-3; the whole Scene's S13): `PlaceMapPart`'s card, or "+ Map" where the pack names one and the campaign
// has no copy; under the head at a place that holds spots, in the right column at a spot, a "The map" button on a
// phone; nothing where no map is named. Left out, as ruled: "People of the harbour" (later), an eye on a spot (5s), the facts row (5f), the pack's facts, headed sections and town watch on
// the card (they are in Knowledge, 6a). Drawn in the book's faces (po-3).
// A town (loop 5b piece E, TC1; spec town-rest; l5b-2, trb-1; page 19 TW1, TW1b, approved ap-8, less what l5b-2 leaves
// in Knowledge; page 23 LA1 wins): the same card, during an expedition and between them (where the party stayed).
// "Overview" after the calls line, Safe or Hostile and the cost of living; the town's facts and "About the town" stay
// in Knowledge; the watch's box, reused from the place facts, is the card's last part. Between expeditions Move on and
// every eye open their pop-up and write nothing, and Move on never holds the accent (the band's Depart does). The
// town's Places in town, Things to do and Safety and encounters stand in the card through `town` (piece F, GmTownParts).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useHeadFits } from './placeHeadFit.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { isEncounterCheck } from '../modules/expedition/checks.ts';
import type { Check } from '../modules/expedition/modes.ts';
import { inSentence } from '../modules/expedition/moveOn.ts';
import { knowledgeSourceLine, readPlaceFacts, type PlaceFacts } from '../modules/expedition/placeFacts.ts';
import { readablePlaceEntry, type WholePlaceEntry } from '../modules/expedition/placeFromPack.ts';
import { couldNotRead, isSettlement, loadPackPlaceEntry, loadPackPlaces, loadPackTables, loadPlaceLines, loadStatBlockName, shownCount, type CouldNotRead, type GroupPlace, type Piece, type Place } from '../modules/expedition/placePlay.ts';
import { townOverview, type TownRules } from '../modules/expedition/town.ts';
import { checkChanceWords, checkWhenWords, loadPlaceChain, oldIdsOf, placeRulesOf, type ChainEntry, type PlayersRule } from '../modules/expedition/placeRules.ts';
import { ancestorsOf, childrenOf, isLocation, keyedName, placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { mapKeyOf } from '../modules/expedition/mapKey.ts';
import { chanceWords } from '../modules/expedition/play.ts';
import { loadReadAhead, type ReadAhead } from '../modules/expedition/readAhead.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { DiceWords } from '../ui/dice.tsx';
import { Icon, StepIcon } from '../ui/icons.tsx';
import { MoveOnSheet } from '../ui/MoveOnParts.tsx';
import { InfoButton, ListRow, RowList, SkeletonRows, StackedButton, Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { CallsLine, type CallsAt } from './CallsToAdventure.tsx';
import { PlaceMapPart } from './PlaceMap.tsx';
import { TableListItem } from './EncounterTables.tsx';
import { KnowledgeSheet, useKnowledgeSharing, type KnowledgeFrom } from './KnowledgeSheet.tsx';
import { knowledgeParts, type TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { MoveOnWiring } from './MoveOn.tsx';
import { DungeonMap, useBigMapHere } from './DungeonMap.tsx';
import { markAtRoom } from './DungeonMapWays.tsx';
import { CallerAsks } from './CallerAsks.tsx';
import { useHoards } from './HoardSheet.tsx';
import { usePersonThings } from './PersonSheet.tsx';
import { AddPiece, NotesFold, PictureFailed, PictureSection, PieceRow, usePieceNames, type DroppedWords } from './PlaceCard.tsx';
import { BookTextFold, LeadText, PlaceTable, PlaceWatchBox } from './PlaceFacts.tsx';
import { bookFoldOf } from './bookFold.ts';
import { useCardLines } from './placeLinesAtHand.ts';
import { meetablesAt } from './placeMeet.ts';
import { useMeetAtPlace } from './MeetAtPlace.tsx';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { PlacePicker } from './PlacePicker.tsx';
import { GmTrapCard } from './TrapCard.tsx';
import { NoEncountersCard, PlaceRuleButtons, PlaceRulesSheet, useStandInCheck } from './PlaceRules.tsx';
import { usePlaceActions } from './placeActions.ts';
import { accentOwner, useHoldAccent, useStripIsPaused, useWaitingAccentItem, useWaitingState } from './sceneWaiting.tsx';
import { WaitingForYou } from './WaitingForYou.tsx';
import { checkTileWords, meetWords, readAloudOf } from '../modules/expedition/dungeonPage.ts';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { hereWords, hurtWords, turnFigure, type PlaceTiles } from './gmPlaceTiles.ts';
import { EncounterCheckTile, ReadAloudTile } from './DungeonPlaceParts.tsx';
import { GmPlayerActions } from './GmPlayerActions.tsx';
import { GmTurnTile } from './GmTurnTile.tsx';
import { GmHiddenHere } from './HiddenHere.tsx';
import type { TurnActor } from './PlayerTurnActions.tsx';
import { NEXT_TURN_HELD, useSceneMover } from './sceneMove.tsx';
import './PlaceCard.css';
import './GmPlacePage.css';

/**
 * The page in a dungeon mode (DT6, #952; frame 82-1): what its turn's tiles read, from the Scene around it. The page
 * composes the parts built for them: the encounter check and the turn (GmTurnTile, #946), Player Actions beside Waiting
 * for you (GmPlayerActions, #948), Hidden here (#949) and "From the book".
 */
export interface DungeonTurnParts {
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
  /** Every character in play, for Player Actions (it keeps this group's). */
  party: readonly TurnActor[];
  /** The setting's common player actions (readPlayerActions). */
  actions: readonly PlayerAction[];
  /** The mode's count at a clock ("turn 12"), for Hidden here's searches. */
  stepAt: (seconds: number) => string | null;
  /** A character's name by id. */
  nameOf: (characterId: string) => string | null;
  /** A place's name by its campaign id, for a turn line's place. */
  placeName: (placeId: string) => string | null;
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
  /** The mode's checks (the setting's, until the place's own stands in). */
  checks: readonly Check[];
  /** The campaign's places named or picked before, newest first (Somewhere else…'s Recently visited). */
  recent: readonly Place[];
  regionalTables?: Record<string, unknown>;
  /** The ground around the group in a mode that counts travel by the day; null otherwise. */
  terrain?: string | null;
  /** A phone (one column; Move on fixed above the tab bar). */
  phone?: boolean;
  /** One column on a wider screen (the day's layout puts the page beside the day's controls). */
  oneColumn?: boolean;
  /** The marching order, the last thing in the right column. */
  marching?: ReactNode;
  /** The expedition's step on the clock, for the Knowledge sheet's "Shared with the party: all of The Drowned Harbour, turn 9." (P4). */
  turns?: TurnClock | null;
  /** What the setting says about towns (readTown): a town's Overview reads its cost of living (piece E). */
  townRules?: TownRules | null;
  /** In a town: its Places in town, Things to do and Safety and encounters (piece F, `GmTownParts`), after Overview. */
  town?: ReactNode;
  /** In a dungeon mode (DT6; 82-1): the turn's tiles' reads; null elsewhere. */
  dungeon?: DungeonTurnParts | null;
  /** Outside a dungeon (LA7, #903; 79-9 B): what the turn tile and the party tile read, from the Scene around it. */
  tiles?: PlaceTiles | null;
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

/**
 * The spots that are not Locations (`spotsOf`) in the order of the map's key ("1", "2", … "10"), those without a key after them in the pack's order:
 * the pack's rows come back in no set order, and the key is the order the GM reads the map in.
 */
export function byKey<T extends { key: string | null }>(places: readonly T[]): T[] {
  return places
    .map((p, at) => ({ p, at }))
    .sort((a, b) => (a.p.key && b.p.key ? a.p.key.localeCompare(b.p.key, undefined, { numeric: true }) : a.p.key ? -1 : b.p.key ? 1 : 0) || a.at - b.at)
    .map(({ p }) => p);
}

/**
 * A place's own places as the GM's lists show them: the Locations (and hexes) in `childrenOf`'s order, by map number
 * (Q1, F1 a, ruled 2026-11-25); the other kinds first and still by the key, as before (Q1: rooms are unchanged).
 */
function spotsOf(places: readonly PackPlace[], of: PackPlace): PackPlace[] {
  const inside = childrenOf(places, of);
  const numbered = (p: PackPlace) => isLocation(p) || !!p.hex;
  return [...byKey(inside.filter((p) => !numbered(p))), ...inside.filter(numbered)];
}

/** The rules button's name in a dungeon, as frame 82-1 writes it (Francis, sitting C of PR 973, 12 Dec). */
const AREA_RULES = 'Area Rules'; // words: names
const NO_FACTS: PlaceFacts ={ identity: '', facts: [], sections: [], tableIds: [], watch: null, text: null };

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
export const NOT_UNDER_WAY = { title: 'No expedition under way', why: 'The party is in town. Move on works once the party departs: tap Depart.' } as const;
/** The warning lines for a read of the pack that failed (#969): said so, never shown as "nothing". */
export const LINES_UNREAD = 'Couldn’t load the places’ lines.';
export const TABLES_UNREAD = 'Couldn’t load the tables.';
export const WATCH_UNREAD = 'Couldn’t load the watch’s stat block.';
export const NOT_SHOWN_YET = { title: 'Not shown yet', why: 'Players are shown things during an expedition. Tap Depart to set out.' } as const;

/** The same place of the same pack. */
const samePlace = (a: Pick<PackPlace, 'packId' | 'entryId'> | null | undefined, b: Pick<PackPlace, 'packId' | 'entryId'> | null | undefined): boolean => !!a && !!b && a.packId === b.packId && a.entryId === b.entryId;

/** A trail's place opens the Locations panel unless it is a Region (LA2b, the Region's own panel, is a proposal). */
export const opensPanel = (place: Pick<PackPlace, 'type'>): boolean => place.type !== 'region';

/** The pieces in the book's order (p2p-10): the description once, first (a long one the pack split keeps its parts in order), then the rest as they stand. */
const bookOrder = (pieces: readonly Piece[]): Piece[] => [...pieces.filter((p) => p.kind === 'description'), ...pieces.filter((p) => p.kind !== 'description')];
/** The other pieces' own words, which the description marks. */
const namedIn = (pieces: readonly Piece[]): string[] => pieces.flatMap((p) => (p.kind !== 'description' && p.lead ? [p.lead] : []));

export function GmPlacePage({ db, user, campaign, expeditionId, group, groupLabel, row, checks, recent, regionalTables, terrain = null, phone = false, oneColumn = false, marching = null, turns = null, townRules = null, town = null, dungeon = null, tiles = null, onChanged }: GmPlacePageProps) {
  const show = useToast();
  const place = row?.place ?? null;
  const pieces = row?.pieces ?? [];
  const picture = row?.picture ?? null;
  const single = phone || oneColumn;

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
  const spots = current && packPlaces ? spotsOf(packPlaces, current) : [];

  // The trail's Locations panel, and the place read ahead (B2; p2p-8, p2p-9). Reading ahead holds while the party stays
  // where it was when the GM opened it: the party moving (here or on another device) brings the page back to the party.
  const [panelOf, setPanelOf] = useState<PackPlace | null>(null);
  const [aheadAt, setAheadAt] = useState<{ at: PackPlace; from: string } | null>(null);
  const reading = aheadAt && current && place && aheadAt.from === place.id && !samePlace(aheadAt.at, current) ? aheadAt.at : null;
  // The card's own place: the one read ahead, else the party's.
  const shown = reading ?? current;
  const trail = shown && packPlaces ? ancestorsOf(packPlaces, shown).reverse() : [];
  const readAhead = (at: PackPlace) => {
    setPanelOf(null);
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

  // Each row's one line in the Locations panel: the place's own and those of the places in it.
  const panelIds = panelOf && packPlaces ? [panelOf.entryId, ...childrenOf(packPlaces, panelOf).map((p) => p.entryId)] : [];
  // A read of the pack's lines, tables or watch that failed says so with Try again (#969): each try reads them again.
  const [packTry, setPackTry] = useState(0);
  const retryPack = () => setPackTry((n) => n + 1);
  const panelKey = panelOf ? `${panelOf.packId}:${panelIds.join(',')}#${packTry}` : '';
  const [panelLines, setPanelLines] = useState<{ key: string; lines: Map<string, string> | CouldNotRead } | null>(null);
  useEffect(() => {
    if (!panelKey || !panelOf) return;
    let live = true;
    void loadPlaceLines(db, panelOf.packId, panelIds).then((found) => live && setPanelLines({ key: panelKey, lines: found }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack, the places and the try
  }, [db, panelKey]);
  // The map (S13): a spot no map names shows the map of the place it is in, named over the pop-up's title.
  const upTrail = (entryId: string) => {
    const at = packPlaces && current ? placeOf(packPlaces, current.packId, entryId) : undefined;
    return at && packPlaces ? [entryId, ...ancestorsOf(packPlaces, at).map((p) => p.entryId)] : [entryId];
  };
  const nameOf = (entryId: string) => (packPlaces && current ? (placeOf(packPlaces, current.packId, entryId)?.name ?? null) : null);
  // The GM's map key (FX3-6): the numbered places under the map's own place, by the GM's names.
  const keyOf = (entryId: string) => (packPlaces && current ? mapKeyOf(packPlaces, current.packId, entryId) : []);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry
  }, [db, packKey]);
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
  const [openTable, setOpenTable] = useState<ReadTable | null>(null);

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
  // reading ahead shows the read place's check and Rules (the head's rule buttons are the party's, and hidden then).
  const chainOf = reading ? { packId: reading.packId, entryId: reading.entryId } : place?.pack ? { packId: place.pack.packId, entryId: place.pack.entryId } : null;
  const chainKey = chainOf ? `${chainOf.packId}/${chainOf.entryId}` : '';
  const [chain, setChain] = useState<{ key: string; chain: ChainEntry[] } | null>(null);
  useEffect(() => {
    if (!chainKey || !chainOf) return;
    let live = true;
    void loadPlaceChain(db, chainOf.packId, chainOf.entryId).then((found) => live && setChain({ key: chainKey, chain: found ?? [] }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry
  }, [db, chainKey]);
  const placeChain = chain?.key === chainKey ? chain.chain : [];
  const settingCheck = checks.find((c) => isEncounterCheck(c, 'dot'))?.name ?? null;
  const [rulesChanged, setRulesChanged] = useState(0);
  const changed = () => {
    setRulesChanged((n) => n + 1);
    onChanged();
  };
  const own = useStandInCheck({ db, user, campaignId: campaign.id, chain: placeChain, settingCheck, onChanged, outside: rulesChanged });
  // The rules with a button of their own, beside Move on (mc-49, mc-52): every one of them, open to players or not.
  const ruleButtons: PlayersRule[] = own.switches
    ? placeRulesOf(placeChain, own.switches)
        .filter((r) => r.rule.button)
        .map((r) => ({ group, placeName: r.owner.name, name: r.rule.name, blocks: r.rule.blocks, button: r.rule.button }))
    : [];

  const actions = usePlaceActions({ db, user, campaign, group, groupLabel, row, regionalTables, packPlaces, onChanged });
  const { editing, setEditing, who } = actions;
  // The + Piece form is open (FX3-7: Start encounter stays out of the way while it or a piece's edit is, as before).
  const [adding, setAdding] = useState(false);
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
  // B15 (page 30): a hoard's piece opens its hoard; a magic item's eye also names the item wherever it is held.
  const hoards = useHoards({ db, user, campaign, row, place: readEntry?.data ?? null, placeName: place ? numberedName(current?.key ?? null, place.name) : '', turns, onEdit: editPiece, onChanged });
  // dec5-gaps F (#192; page 50): a person's piece opens her sheet of things; her Carries line under the piece.
  const person = usePersonThings({
    db,
    user,
    campaign,
    row,
    pieces,
    placePack: place?.pack?.packId ?? null,
    placeName: place ? numberedName(current?.key ?? null, place.name) : '',
    turns,
    keyOf: (packId, entryId) => (packPlaces ? (placeOf(packPlaces, packId, entryId)?.key ?? null) : null),
    onEdit: editPiece,
    onChanged,
  });
  useEffect(() => {
    now.current = { busy: editing !== null || hoards.isOpen || person.isOpen, pieces };
  });

  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  // The eye on each section of the Knowledge sheet (P4, p4s-2): shared with this group. Reading ahead, it works on the
  // Knowledge of a place the party's Location sits in (its Area: ppf-2, the one thing written while reading ahead);
  // anywhere else read ahead, the page's pop-up and nothing written, as every other eye there (B2).
  const readingHolder = !!reading && !!current && !!packPlaces && ancestorsOf(packPlaces, current).some((p) => samePlace(p, reading));
  // sf-13 (spec scene-pack, piece C; fxl-3, spec fixes-loop, FX4): the nearest Area's knowledge under the place's own, at
  // any place inside it, and how far a share reaches (sf-21).
  // Read ahead, every eye on the sheet keeps B2's pop-up but on the party's own Area's sheet (ppf-2), its Area part too,
  // and the party's Area's part on another of its Locations' sheets (⚑ 7).
  const { area: knowledgeArea, reach } = knowledgeParts(NO_FACTS, placeChain);
  // Sitting C of loop 4, ⚑ 7: reading ahead another Location of the party's own Area, that Area's sections share too
  // (the same share as at the party's place); the Location's own sections keep B2's pop-up.
  const readingPartyArea = !!reading && !!current && !!packPlaces && !!knowledgeArea && ancestorsOf(packPlaces, current).some((p) => samePlace(p, { packId: reading.packId, entryId: knowledgeArea.entryId }));
  const knowledgeBlocked = (from: KnowledgeFrom) => !!reading && !readingHolder && !(from === 'area' && readingPartyArea);
  // A place or Area an Update renamed: its entry's id now, with the ids it had, under which earlier shares are kept (#465).
  const [hereEntry] = placeChain;
  const areaEntry = placeChain.find((e) => e.entryId === knowledgeArea?.entryId);
  const sharing = useKnowledgeSharing({
    db,
    user,
    campaignId: campaign.id,
    group,
    groupLabel,
    place: chainOf && hereEntry ? { packId: chainOf.packId, entryId: hereEntry.entryId, oldIds: oldIdsOf(placeChain, hereEntry) } : chainOf,
    area: knowledgeArea && areaEntry ? { entryId: areaEntry.entryId, name: knowledgeArea.name, oldIds: oldIdsOf(placeChain, areaEntry) } : knowledgeArea,
    reach,
    turns,
    open: knowledgeOpen,
    blocked: (from) => between || knowledgeBlocked(from),
    explain: between ? notYet : notHere,
  });
  const [rulesOpen, setRulesOpen] = useState(false);
  const [checkAbout, setCheckAbout] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [elsewhere, setElsewhere] = useState(false);

  // What waits: the strip's encounter cards and the list's own items. While any wait, Move on is plain (W1).
  useHoldAccent(!between);
  const paused = useStripIsPaused();
  // One accent (the #785 review; st-2): Move on, unless no session runs (Start or Resume session) or the open item of
  // "Waiting for you" has an answer, its first then the accent (W1; S8). An open item with no answer (a player's item)
  // gives none, so Move on holds it then (the model's rule 6).
  const waitingAccent = useWaitingAccentItem();
  // What waits, for where Waiting for you stands among the side tiles outside a dungeon (79-9 B; below).
  const waitingState = useWaitingState();
  // While a find sheet or Edit piece is open, its own button is the accent and Move on is plain (page 44, TR1's note).
  // In town between expeditions Move on can't act: the band's Depart is the accent (piece E; TW1, ap-14's correction).
  const moveOnAccent = !between && accentOwner({ running: !paused, page: true, waiting: waitingAccent !== null && waitingAccent !== undefined }) === 'move' && !editing && !hoards.isOpen && !person.isOpen;

  const total = pieces.length + (picture ? 1 : 0);
  const shownTotal = shownCount(pieces) + (picture?.shown ? 1 : 0);
  const name = place ? numberedName(current?.key ?? null, place.name) : 'Where are we?';
  // The pack's source line, "From your adventure: The Reed Marches, p. 38.": in Knowledge, and inside Notes (p2p-12; the
  // card's foot line and its lone kind word went, LA1's fixes).
  const source = current ? knowledgeSourceLine(current.packKind, current.packName, readEntry?.data.source) : null;
  // The pieces in the book's order (p2p-10); the other pieces' own words are what the description marks.
  const ordered = useMemo(() => bookOrder(pieces), [pieces]);
  const named = namedIn(pieces);
  // The pack entries' names for the GM's small line (Q7): read on this device, the stored ids kept.
  const names = usePieceNames(db, campaign.id, pieces, place?.pack?.packId ?? null);
  // Spec scene-pack, piece B (#205; sf-6b, ⚑ 9; page 44, DT1, DT2): where each stat line and item line stands, on the
  // piece that names it or in the book's fold. The party's place only; read ahead, the card is as before.
  const packData = readEntry?.data ?? null;
  const linesPackId = place?.pack?.packId ?? null;
  const linesEntryId = place?.pack?.entryId ?? null;
  const linesPlace = useMemo(
    () => (linesPackId !== null && linesEntryId !== null ? { packId: linesPackId, entryId: linesEntryId, data: packData ?? {} } : null),
    [linesPackId, linesEntryId, packData],
  );
  const cardLines = useCardLines(db, campaign.id, ordered, linesPlace);
  // Start encounter (EN5; page 65, 65-2): who the party can meet here, the party's place only, during an expedition.
  const meetables = useMemo(() => (!reading && !between && cardLines ? meetablesAt(ordered, linesPlace, cardLines.read) : []), [reading, between, cardLines, ordered, linesPlace]);
  // In a dungeon a room's one creature is named on the button (DT6: "Start encounter: <name>").
  const inDungeon = dungeon !== null && !between;
  const meeting = useMeetAtPlace({ db, user, campaignId: campaign.id, placeId: place?.id ?? null, group: groupLabel ? group : null, placeName: name, meetables, ...(inDungeon ? { label: meetWords(meetables) } : {}) });
  // The big map (dungeon-maps DM4, #957): on a level that keeps a grid, the map tile and Move on open it.
  const bigHere = useBigMapHere(db, campaign.id, place, inDungeon && !!row && !!expeditionId);
  const [bigOpen, setBigOpen] = useState(false);

  // The card's own place while reading ahead (B2): its name, its entry, its facts and its source line. The party's
  // stand as they are for the top, the right column and the line that says where the party is.
  const cardName = reading ? numberedName(reading.key, reading.name) : name;
  const cardEntry = reading ? (aheadNow?.entry ?? null) : readEntry;
  const cardEntryRead = reading ? aheadNow !== null : entry?.key === packKey;
  const cardFacts = reading ? (cardEntry ? readPlaceFacts(cardEntry.data) : null) : facts;
  // "From the book, for the GM" (fx3-10; page 77, 77-H1; #1299): on the party's place with pieces, only the book's words
  // no piece says and the rows no piece names; reading ahead, the read place's book words, as on a place with none.
  const bookFold = bookFoldOf(reading ? [] : ordered, cardFacts?.text ?? null, !reading && cardLines ? cardLines.fold : null);
  // Knowledge at a place an Update renamed: its entry is read as the chain finds it, so the same sheet opens as anywhere
  // else and the GM can take back what was shared there (#465; ruled A, 2026-12-03; hard rule 5).
  const knowledgeData = cardEntry?.data ?? (cardEntryRead && !reading ? hereEntry?.data : undefined);
  const knowledgeFacts = cardFacts ?? (knowledgeData ? readPlaceFacts(knowledgeData) : null);
  const knowledgeUnread = !cardEntryRead || chain?.key !== chainKey;
  // The Link in text (pw-5; 55-8 A): a name a fact or a watch lead marks opens its book entry, read from the card's
  // own pack (the read place's, reading ahead); plain words until the campaign's entries are read.
  const linksPack = reading ? reading.packId : linesPackId;
  const factLinks = cardLines ? (link: LinkMark) => cardLines.linkDetail(link, linksPack) : undefined;
  const cardSource = reading ? knowledgeSourceLine(reading.packKind, reading.packName, cardEntry?.data.source) : source;
  const knowledgeSource = cardEntry || reading || !current ? cardSource : knowledgeSourceLine(current.packKind, current.packName, knowledgeData?.source);

  // Move on carries the footprints, the app's `travel` mark, as every approved frame draws it (⚑ 2, ruled 2026-11-18:
  // "Yes, footprints"); Set place, from nowhere, keeps it too.
  const moveOn = (
    <button type="button" className={`${moveOnAccent ? 'button-primary' : 'button-secondary'} place-page__move`} onClick={() => (between ? blocked.explain(NOT_UNDER_WAY.title, NOT_UNDER_WAY.why) : bigHere ? setBigOpen(true) : setMoveOpen(true))}>
      <StepIcon name="travel" size={20} />
      {place ? 'Move on' : 'Set place'}
    </button>
  );
  // ap-16 (page 16, T12 A): the actions beside the name while its column keeps its floor (11-01a); on a narrower card,
  // on a line of their own under the name and its line, at the right. The card's own width decides (placeHeadFit.ts).
  const titleRow = useRef<HTMLDivElement>(null);
  // Reading ahead the head has no actions (LA3): nothing to fit.
  const beside = useHeadFits(titleRow, !phone && !reading, ruleButtons.length);
  const headActions = (
    <div className="place-page__head-actions">
      <PlaceRuleButtons rules={ruleButtons} />
      {moveOn}
    </div>
  );

  const waiting = (
    <WaitingForYou
      db={db}
      user={user}
      campaign={campaign}
      onChanged={onChanged}
      // With nothing waiting it collapses to "Nothing waits." (S8; page 16 T1, T12), at a place with spots too (the
      // approval's fix 5, 2026-11-18: frame 1a's leaving it out is overtaken), and in the day view's one column; only a
      // phone still leaves it out (T8a; #958's review). Outside a dungeon it stands in the side tiles (79-9 B), below.
      quiet={phone}
    />
  );

  // The place's map (S13; frames 1a, 1b, 2c, 4a, 4b, 4d): in the card under "Players see" at a place that holds spots,
  // in the right column under "Waiting for you" at a spot, and a button in the card on a phone or in one column. It
  // waits for the pack's places, so a spot finds the map of the place it is in.
  const mapPart = place && (!place.pack || packPlaces) && (
    <PlaceMapPart key={place.id} db={db} user={user} campaignId={campaign.id} place={place} upTrail={upTrail} nameOf={nameOf} keyOf={keyOf} phone={phone} {...(bigHere ? { onOpen: () => setBigOpen(true) } : {})} />
  );
  const mapInCard = !single && spots.length > 0;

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
            <TableListItem key={t.id} page table={t} tag={t.die ?? ''} onOpen={() => setOpenTable(t)} />
          ))}
        </div>
      )}
    </section>
  );

  const standIn = own.standIn;
  const settingLines = !standIn || !standIn.inForce ? checks : [];
  const otherOwn = own.check && !own.check.replaces ? own.check : null;
  const checksPart = (standIn || otherOwn || settingLines.length > 0) && (
    <div className="place-page__section">
      <h3 className="place-page__heading">Checks here</h3>
      {/* The check's card (p2p-14; LA1): its line and toggle, then the pack's own sentence with its die, word for word;
          no sentence of the app's, in force or not (the toggle's cross and the setting's line below say it is off). */}
      {standIn?.none && <NoEncountersCard home="page" standIn={standIn} setting={own.setting} onChange={(on) => (reading ? notHere() : void own.toggleCheck(on))} />}
      {standIn && !standIn.none && (
        <div className="place-page__check">
          {/* #1133 B, G1 (Francis, 2026-12-17: "behind i"): the pack's own sentence opens from the ⓘ beside the switch. */}
          <div className="place-page__check-row">
            <Switch label={<DiceWords>{checkLineWords(standIn.name, standIn.check, standIn.eachMove)}</DiceWords>} on={standIn.inForce} onChange={(on) => (reading ? notHere() : void own.toggleCheck(on))} />
            {standIn.sentence && <InfoButton label={standIn.name} onOpen={() => setCheckAbout(true)} />}
          </div>
          {checkAbout && standIn.sentence && (
            <Dialog label={standIn.name} onClose={() => setCheckAbout(false)}>
              <p className="place-page__check-sentence">
                <DiceWords>{standIn.sentence}</DiceWords>
              </p>
            </Dialog>
          )}
        </div>
      )}
      {(otherOwn || settingLines.length > 0) && (
        <ul className="place-page__rows">
          {otherOwn && (
            <li className="place-page__check-line">
              <DiceWords>{checkLineWords(otherOwn.name, otherOwn.check, otherOwn.eachMove)}</DiceWords>
            </li>
          )}
          {settingLines.map((c) => (
            <li key={c.id} className="place-page__check-line">
              <DiceWords>{`${c.name}, ${c.byTerrain ? 'by terrain' : (checkChanceWords(c.chance) ?? chanceWords(c.chance))}`}</DiceWords>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  // The trail reads and never moves the party (p2p-8): a place up it opens its Locations panel; a Region is plain words
  // until its own panel is approved (LA2b).
  const head = (
    <>
      {trail.length > 0 && shown && (
        <nav className="place-page__trail" aria-label="Where it sits">
          <ol>
            {trail.map((p) => (
              <li key={p.entryId}>
                {opensPanel(p) ? (
                  <button type="button" className="button-quiet place-page__trail-link" aria-haspopup="dialog" onClick={() => setPanelOf(p)}>
                    {numberedName(p.key, p.name)}
                  </button>
                ) : (
                  <span className="place-page__trail-words">{numberedName(p.key, p.name)}</span>
                )}
                <Icon name="chevron" size={16} />
              </li>
            ))}
            <li aria-current="location" className="place-page__trail-here">
              {cardName}
            </li>
          </ol>
        </nav>
      )}
      <div ref={titleRow} className={`place-page__title-row${beside ? '' : ' place-page__title-row--under'}`}>
        <div className="place-page__title-words">
          {/* No line under the name (p2p-10; the description is the first piece, shown once). */}
          <h2 className="place-page__name">{cardName}</h2>
          {terrain && !reading && <p className="place-page__around">{`Around them: ${terrain}`}</p>}
        </div>
        {/* Reading ahead the head has no Move on and no rule's button (LA3). */}
        {!phone && !reading && headActions}
      </div>
    </>
  );

  // Reading ahead (p2p-9; LA3, LA4): one line at the very top of the card, on the wash, with "Back to the party" at its
  // right; on a phone the line keeps its words and the button sits in the fixed bar.
  const backToParty = (
    <button type="button" className={`button-secondary${phone ? ' place-page__move' : ' place-page__back'}`} onClick={() => setAheadAt(null)}>
      <Icon name="players" size={20} />
      Back to the party
    </button>
  );
  const aheadLine = reading && (
    <div className="place-page__ahead">
      <p className="place-page__ahead-words" role="status">
        <strong>Reading ahead.</strong>
        {` The party is at ${name}.`}
      </p>
      {!phone && backToParty}
    </div>
  );

  // In a dungeon Start encounter joins Knowledge and Rules as the third of one group (82-1), not a row of its own.
  const meetInGroup = inDungeon && !reading && !editing && !adding && meeting.button;
  // Elsewhere Knowledge and Rules are one group (la-4; 79-9 B), Start encounter on its own row under it (fx3-4).
  const bookButtons = (
    <>
      <button
        type="button"
        className="button-secondary"
        onClick={() => (knowledgeFacts ? setKnowledgeOpen(true) : show({ text: knowledgeUnread ? 'Still reading the pack…' : "This place isn't in an attached pack any more." }))}
      >
        <Icon name="open-book" size={20} />
        Knowledge
      </button>
      <button type="button" className="button-secondary" onClick={() => setRulesOpen(true)}>
        <Icon name="scales" size={20} />
        {/* In a dungeon the frame's name (82-1; sitting C of PR 973, 12 Dec); elsewhere the built one. */}
        {inDungeon ? AREA_RULES : 'Rules'}
      </button>
    </>
  );
  const book =
    (reading || place?.pack) &&
    (inDungeon ? (
      <div className={`place-page__pair${meetInGroup ? ' place-page__pair--three' : ''}`}>
        {bookButtons}
        {meetInGroup}
      </div>
    ) : (
      <ButtonGroup>{bookButtons}</ButtonGroup>
    ));

  // Hide all at the foot, beside "+ Piece" (p2p-10; LA1). hx-2: Hide all only while something is shown (a piece or the
  // picture). No count (#1133 B, G3; Francis, 2026-12-17: "remove it, i can count").
  const footEnd = total > 0 && shownTotal > 0 && (
    <span className="place-page__foot-end">
      {/* The stacked button (LA1, LA4; Francis 2026-11-19: "Yes, as the frame"), its closed eye at the left of its word
          since #1130. */}
      <StackedButton icon="eye-shut" label="Hide all" onClick={() => (between ? notYet() : void actions.hideAll())} />
    </span>
  );
  // No "Pieces" heading (p2p-10): the list stands under Checks here, the picture first, then the pieces in the book's
  // order.
  const piecesPart = place && row && (
    <div className="place-page__section">
      {total > 0 && (
        <ul className="place-page__rows place-page__pieces">
          <PictureSection key={`picture:${place.id}`} page="row" db={db} user={user} campaign={campaign} place={place} row={row} picture={picture} who={who} onChanged={onChanged} onEyeBlocked={between ? notYet : undefined} />
          {ordered.map((piece, at) => (
            <PieceRow
              key={piece.id}
              page
              piece={piece}
              details={cardLines?.pieces[at]}
              names={names}
              named={named}
              onToggle={() => (between ? notYet() : void (!piece.shown && hoards.isMagic(piece) ? hoards.showTruth(piece) : actions.togglePiece(piece)))}
              onEdit={() => editPiece(piece)}
              // fxl-1: a Treasure piece's Give… or arrow opens its find sheet; a person's words and arrow open her sheet.
              find={hoards.findOf(piece)}
              onOpen={person.opens(piece) ? () => person.open(piece) : undefined}
              note={hoards.noteOf(piece)}
              // Her Carries line, or the plain words when her things can't be read (then her words open no sheet).
              carries={person.carriesOf(piece) ? { line: person.carriesOf(piece), first: phone } : null}
            />
          ))}
        </ul>
      )}
      {/* The foot: Piece and Picture at the left (the form in their place while open), Hide all at the right (no
          count, #1133 B, G3); the form takes the whole line, so they stay in view under it. */}
      <div className="place-page__foot">
        {editing ? (
          <AddPiece
            key={`edit:${editing.id}:${editing.version}`}
            page
            first={false}
            editing={editing}
            who={who}
            onAdd={(kind, text) => actions.edit(editing, kind, text)}
            onRemove={() => void actions.remove(editing)}
            kept={kept?.pieceId === editing.id ? kept : undefined}
            onReopen={(words) => reopen(editing.id, words)}
            onClose={() => setEditing(null)}
          />
        ) : (
          <AddPiece
            key={place.id}
            page
            first={!pieces.some((p) => p.kind === 'description')}
            onAdd={actions.add}
            onOpenChange={setAdding}
            beside={<PictureSection key={`add:${place.id}`} page="add" db={db} user={user} campaign={campaign} place={place} row={row} picture={picture} who={who} onChanged={onChanged} />}
          />
        )}
        {footEnd}
      </div>
      {meeting.sheet}
    </div>
  );

  // The pieces of the place read ahead (B2; LA3): drawn as the party's are, every eye closed (a show belongs to a visit,
  // and this place has none). A tap on an eye, on a piece, on "+ Piece", on "Edit notes", on the check's switch, on an
  // eye or the switch in the Rules sheet, or a send or a give in the Calls sheet explains in a pop-up (the driver's
  // ruling "A", 2026-11-19, and the local review of #1044): nothing is written. The rules and the calls stay readable. No picture row: the picture's own section runs the
  // party's visit.
  const aheadPieces = aheadNow?.page?.pieces ?? [];
  const aheadNamed = namedIn(aheadPieces);
  const aheadNames = usePieceNames(db, campaign.id, aheadPieces, aheadNow?.page?.place.pack?.packId ?? null);
  const aheadPart = reading && (
    <div className="place-page__section">
      {aheadNow === null ? (
        <SkeletonRows rows={3} label="Reading the place" />
      ) : aheadNow.entry === null ? (
        <p className="place-page__hint">This place isn't in an attached pack any more.</p>
      ) : aheadNow.page === null ? (
        <div className="place-page__adds">
          <p className="place-page__hint">Couldn't read this place. Check your connection and try again.</p>
          <button type="button" className="button-secondary button-secondary--small" onClick={() => setAheadTry((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <>
          {aheadPieces.length > 0 && (
            <ul className="place-page__rows place-page__pieces">
              {bookOrder(aheadPieces).map((piece) => (
                <PieceRow key={piece.id} page piece={piece} names={aheadNames} named={aheadNamed} onToggle={notHere} onEdit={notHere} />
              ))}
            </ul>
          )}
          <div className="place-page__foot">
            <div className="place-page__adds">
              <StackedButton icon="jigsaw-piece" label="Piece" aria-label="+ Piece" onClick={notHere} />
            </div>
          </div>
        </>
      )}
    </div>
  );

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

  // A dungeon (DT6; frame 82-1): the party's turn in tiles. In the card under the head, the encounter check (the place's
  // own where it stands in, else the setting's) beside the turn (GmTurnTile, #946); after Knowledge and Rules, Hidden
  // here (#949); then "From the book", the card's place's read-aloud words first among its words (story 49). In the
  // right column, Player Actions (#948) beside Waiting for you, under the map; the marching order across (la-13) is the
  // caller's. Reading ahead, the turn's tiles stay out of the card (they are the party's), and From the book is the
  // read place's.
  const turn = inDungeon ? dungeon : null;
  const sceneMover = useSceneMover();
  const nextTurn = () => {
    const mover = sceneMover();
    if (!mover) show({ text: NEXT_TURN_HELD });
    else mover.next();
  };
  const settingEncounter = checks.find((c) => isEncounterCheck(c, 'dot')) ?? null;
  const tileCheck = standIn?.inForce
    ? { every: standIn.check.every ?? null, chance: standIn.check.chance ?? null, eachMove: standIn.eachMove, none: standIn.none }
    : settingEncounter
      ? { every: settingEncounter.every, chance: settingEncounter.chance, byTerrain: settingEncounter.byTerrain }
      : null;
  const checkWords = turn && tileCheck ? checkTileWords(tileCheck) : null;
  const turnTiles = turn && !reading && (checkWords || turn.perStep) && (
    <TileGrid label="The turn">
      {checkWords && <EncounterCheckTile words={checkWords} />}
      {turn.perStep && (
        <GmTurnTile db={db} user={user} campaignId={campaign.id} group={group} modeName={turn.modeName} step={turn.step} perStep={turn.perStep} members={turn.members} turnAt={turn.turnAt} />
      )}
    </TileGrid>
  );
  const hiddenHere = turn && !reading && row && place?.pack && (
    <div className="place-page__meet">
      <GmHiddenHere db={db} user={user} campaignId={campaign.id} row={row} setting={turn.actions} nameOf={turn.nameOf} stepAt={turn.stepAt} onChanged={changed} />
    </div>
  );
  const readAloud = turn ? readAloudOf(cardEntry?.data ?? null) : null;
  const readAloudTile = readAloud && (
    <TileGrid>
      <ReadAloudTile text={readAloud} source={cardSource} />
    </TileGrid>
  );
  const playerActions = turn && (
    <TileGrid label="This turn" className="place-page__turn-row">
      <GmPlayerActions
        db={db}
        user={user}
        campaignId={campaign.id}
        storeUser={null}
        group={group}
        step={turn.step}
        turnAt={turn.turnAt}
        party={turn.party}
        setting={turn.actions}
        placeActivities={[]}
        placeName={turn.placeName}
        onNextTurn={nextTurn}
      />
      <div className="place-page__waiting-cell">{waiting}</div>
    </TileGrid>
  );

  // Outside a dungeon (LA7, #903; ruling la-8; frames 79-9 B, 79-10 C and 79-10 P-place, approved 2026-12-09): the card
  // in tiles. One grid, 12 px apart: "From the book, for the GM" across, then Checks here beside the turn (the mode's
  // name and its count), each across where the other is missing, and each across on a phone (the check's built line and
  // its pack sentence break inside words at half of 375 px). Checks here is outlined only while it holds the place's
  // switch, else static (LA4). Then Knowledge and Rules as one group, Start encounter on its own row 8 px under it
  // (fx3-4; 79-9 B), then the pieces as before. The right column (on a phone, after the card): the map, then Waiting for
  // you beside the party (how many of this group are here, who is hurt). In the day view's one column Waiting for you
  // stays first, as before. The turn and the party come from the Scene's reads (`tiles`); reading ahead, the turn stays
  // out (it is the party's). A dungeon keeps 82-1's own tiles (DT6).
  const tiled = !inDungeon;
  const meetRow = tiled && meeting.button && !editing && !adding && <div className="place-page__meet">{meeting.button}</div>;
  const bookActions = tiled && (book || meetRow) && (
    <div className="place-page__book-actions">
      {book}
      {meetRow}
    </div>
  );
  const placeTurn = tiled && !reading ? (tiles?.turn ?? null) : null;
  const bothTiles = !!checksPart && placeTurn !== null;
  const cardTiles = tiled && (bookFold || checksPart || placeTurn) && (
    <TileGrid className="place-page__card-tiles">
      {bookFold && (
        <Tile cols={4} phone="full" flush className="place-page__book-tile">
          <BookTextFold key={chainKey} fold={bookFold} />
        </Tile>
      )}
      {checksPart && (
        <Tile look={standIn ? 'outlined' : 'static'} cols={bothTiles ? 2 : 4} phone="full" className="place-page__checks-tile">
          {checksPart}
        </Tile>
      )}
      {placeTurn && <Tile cols={bothTiles ? 2 : 4} phone="full" label={placeTurn.modeName} figure={turnFigure(placeTurn.step)} className="place-page__turn-tile" />}
    </TileGrid>
  );
  // Waiting for you beside the party while nothing waits; while something waits it goes across (its built cards need
  // the column) and the party across under it. A phone hides an empty one (T8a), and the party goes across. Read
  // from what waits, not from the panel's drawing, so nothing jumps while its list loads (cs-6). With no provider
  // above to say (review of #1280, round 2, nit 4), the panel counts as holding something: never hidden.
  const nothingWaits = waitingState?.view.empty ?? false;
  const waitingFirst = single && !phone;
  // An empty one on a phone stays mounted, hidden, so it still reads the players' own asks as they come.
  const waitingCell = !waitingFirst;
  const waitingHidden = phone && nothingWaits;
  const besideParty = waitingCell && nothingWaits && !phone;
  const partyTile = tiles?.party ?? null;
  const hurt = partyTile ? hurtWords(partyTile) : null;
  const sideTiles = tiled && (waitingCell || partyTile) && (
    <TileGrid className={`place-page__side-tiles${besideParty ? ' place-page__side-tiles--beside' : ''}`}>
      {waitingCell && <div className={`place-page__waiting-cell${waitingHidden ? ' place-page__waiting-cell--hidden' : ''}`}>{waiting}</div>}
      {partyTile && <Tile cols={besideParty ? 2 : 4} phone={besideParty ? 'half' : 'full'} label="Party" figure={hereWords(partyTile)} line={hurt ?? undefined} className="place-page__party-tile" />}
    </TileGrid>
  );

  // The card in LA1's order: the trail and the head, the book's text for the GM (until B17), the map at a place that
  // holds Locations, Knowledge and Rules, then (one column) the map and the Locations, Checks here, the pieces, Notes.
  // Outside a dungeon the book's text and Checks here stand in the card's tiles under the head, the map after the card
  // in one column (above).
  // Reading ahead (LA3): the line first, then the read place's own card; the map stays the party's, in the right
  // column (in one column, where it stands today), and the party's Locations stay out of the card.
  const card = (
    <section className="place-page__card" aria-label={reading ? `Reading ahead: ${cardName}` : `Where ${who} is`}>
      {aheadLine}
      {head}
      {turnTiles}
      {cardTiles}
      {mapInCard && !reading && mapPart}
      {tiled ? bookActions : book}
      {hiddenHere}
      {readAloudTile}
      {inDungeon && bookFold && <BookTextFold key={chainKey} fold={bookFold} />}
      {callsAt && <CallsLine db={db} user={user} campaign={campaign} placeName={callsName} at={callsAt} onBlocked={reading ? notHere : undefined} />}
      {overviewPart}
      {inTown && town}
      {single && inDungeon && mapPart}
      {single && !reading && spotsCard}
      {inDungeon && checksPart}
      {reading ? aheadPart : piecesPart}
      {reading
        ? aheadNow?.page && <NotesFold key={aheadKey} page place={aheadNow.page.place} source={cardSource} onSave={notHere} onEditBlocked={notHere} />
        : place && <NotesFold page place={place} source={source} onSave={(notes) => void actions.save({ notes })} />}
      {watchPart}
    </section>
  );

  return (
    <BookFaces>
      <div className={`place-page${single ? '' : ' place-page--two'}${phone ? ' place-page--phone' : ''}`}>
        {single ? (
          <>
            {(inDungeon || waitingFirst) && (playerActions || waiting)}
            {card}
            {tiled && mapPart}
            {sideTiles}
            {tablesCard}
            {marching}
          </>
        ) : (
          <>
            {card}
            <div className="place-page__side">
              {/* The map first; then Player Actions beside Waiting for you in a dungeon (82-1), else Waiting for you beside the party (79-9 B). */}
              {(!mapInCard || reading) && mapPart}
              {playerActions}
              {sideTiles}
              {spotsCard}
              {tablesCard}
              {marching}
            </div>
          </>
        )}
        {phone && (
          <div className="place-page__bar">
            {reading ? (
              backToParty
            ) : (
              <>
                {moveOn}
                <PlaceRuleButtons rules={ruleButtons} />
              </>
            )}
          </div>
        )}
      </div>
      {panelOf && packPlaces && (
        <LocationsPanel of={panelOf} places={packPlaces} partyAt={current} lines={panelLines?.key === panelKey ? panelLines.lines : null} onRead={readAhead} onRetry={retryPack} onClose={() => setPanelOf(null)} />
      )}
      {blocked.sheet}
      {/* The caller's ask (sl-1, #911; 81-3 C): an item of Waiting for you, Move making the GM's move as built. */}
      <CallerAsks db={db} user={user} campaignId={campaign.id} expeditionId={expeditionId} group={group} />
      {hoards.sheets}
      {person.sheets}
      {knowledgeOpen && <KnowledgeSheet placeName={place ? cardName : ''} facts={knowledgeFacts ?? NO_FACTS} area={knowledgeArea} source={knowledgeSource} sharing={sharing} links={factLinks} onClose={() => setKnowledgeOpen(false)} />}
      {rulesOpen && <PlaceRulesSheet db={db} user={user} campaignId={campaign.id} chain={placeChain} settingCheck={settingCheck} onChanged={changed} onClose={() => setRulesOpen(false)} onBlocked={reading ? notHere : undefined} />}
      {openTable && <PlaceTable table={openTable} onClose={() => setOpenTable(null)} />}
      {moveOpen &&
        (place?.pack && expeditionId ? (
          <MoveOnWiring
            db={db}
            user={user}
            campaignId={campaign.id}
            expeditionId={expeditionId}
            onClose={() => setMoveOpen(false)}
            onElsewhere={() => {
              setMoveOpen(false);
              setElsewhere(true);
            }}
            onBlocked={(words) => {
              setMoveOpen(false);
              show({ text: words, error: true });
            }}
            onMoved={() => setMoveOpen(false)}
          />
        ) : (
          // A place made by hand, or none yet: no ways in a pack, so Somewhere else… alone (set 1's frame 18).
          <MoveOnSheet
            here={place ? inSentence(place.name) : 'here'}
            destinations={[]}
            moveOf={() => ({ title: '', where: '', takes: '' })}
            onMove={() => undefined}
            onAnswer={() => undefined}
            onElsewhere={() => {
              setMoveOpen(false);
              setElsewhere(true);
            }}
            onClose={() => setMoveOpen(false)}
          />
        ))}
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
          turnAt={dungeon.turnAt}
          keyOf={keyOf}
          onClose={() => setBigOpen(false)}
          onChanged={changed}
          onWays={() => {
            setBigOpen(false);
            setMoveOpen(true);
          }}
        />
      )}
      {/* A trap on entering (DT5, #951): the GM's card for this visit, once Move on and Where now? have closed. */}
      {expeditionId && row && !moveOpen && !elsewhere && <GmTrapCard db={db} user={user} campaignId={campaign.id} row={row} groupLabel={groupLabel} onChanged={changed} />}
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
            // On a dungeon level with a grid, the marker stands at the room's number (#960; 82-9).
            void actions.move(picked, (p) => {
              const pack = p.kind === 'pack' ? { packId: p.place.packId, entryId: p.place.entryId } : p.kind === 'place' ? p.place.pack : null;
              return pack ? markAtRoom(db, user, campaign.id, group, pack) : Promise.resolve(null);
            });
          }}
          onClose={() => setElsewhere(false)}
        />
      )}
    </BookFaces>
  );
}

/**
 * The Locations panel (B2; p2p-8; page 23, LA2, approved 2026-11-18): the standing pop-up titled "Locations", the
 * place's name over it, closed by its ✕. Its first row is the place itself (its name and one quiet line), which opens
 * it to read; then the party's own row, marked and washed, "The party is here.", which is no tap; then every place in
 * it, by key, each opening that place to read ahead. A row's line is cut to one line; a long name wraps. Nothing in it
 * moves the party.
 */
export function LocationsPanel({
  of,
  places,
  partyAt,
  lines,
  onRead,
  onRetry,
  onClose,
}: {
  of: PackPlace;
  places: readonly PackPlace[];
  /** The party's place (its row is marked and not a tap), or null. */
  partyAt: PackPlace | null;
  /** Each place's one line, by its pack id; null while they load; "could not read" when they couldn't be read (#969). */
  lines: ReadonlyMap<string, string> | CouldNotRead | null;
  onRead: (place: PackPlace) => void;
  /** Reads the lines again, after a read that failed. */
  onRetry: () => void;
  onClose: () => void;
}) {
  const inIt = spotsOf(places, of);
  const here = inIt.find((p) => samePlace(p, partyAt));
  const read = couldNotRead(lines) ? null : lines;
  const row = (p: PackPlace) => <ListRow key={p.entryId} title={numberedName(p.key, p.name)} sub={read?.get(p.entryId)} onOpen={() => onRead(p)} />;
  return (
    <Dialog label="Locations" over={numberedName(of.key, of.name)} onClose={onClose}>
      <div className="place-page__panel">
        <RowList dotted>
          {row(of)}
          {here && (
            <div className="place-page__panel-here">
              <ListRow
                lead={
                  <span className="place-page__panel-mark" aria-hidden="true">
                    <Icon name="players" size={16} />
                  </span>
                }
                title={numberedName(here.key, here.name)}
                sub="The party is here."
              />
            </div>
          )}
          {inIt.filter((p) => p !== here).map(row)}
        </RowList>
        {couldNotRead(lines) && <PictureFailed words={LINES_UNREAD} onRetry={onRetry} />}
      </div>
    </Dialog>
  );
}

/** The place's own check on one line: "Encounter check: on every move, 1 in 6." (page 11's Checks here). */
export function checkLineWords(name: string, check: Pick<Check, 'every' | 'chance'>, eachMove: boolean): string {
  const when = checkWhenWords({ eachMove, every: check.every ?? null });
  const chance = checkChanceWords(check.chance ?? null);
  return `${name}: ${when.charAt(0).toLowerCase()}${when.slice(1)}${chance ? `, ${chance}` : ''}.`;
}
