// The party on Scene, in its groups (M5 step 8; ruled 2026-10-30, DG14 and DG8; docs/05 "Splitting the party"):
// the marching order, and Split the party / Join up. With no split there is one group, the party, and Scene looks as
// before (the GM's full marching order; a player's compact strip that opens to it). After a split:
//   the GM switches which group is in focus (chips "Group 1 · 3"), and sees that group's marching order;
//   a player sees one group, their own (the chips too, where their characters are in more than one);
//   Split the party opens a pop-up: each character with its group (the player picks their own characters' groups, the
//   GM anyone's; "A new group" splits off), each change at once with Undo;
//   Join up merges two groups (one tap with two groups, a pick with more): the GM, or a player while the groups are in
//   the same place (places per group come later, so for now any player).
// One clock for everyone: Next turn moves every group, and each group gets its own wandering checks (SceneTime).
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTabState } from '../ui/tabShown.ts';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import { groupName, groupOf, groupsOf, isSplit, type GroupOf, type PartyGroup } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import { firstWay } from '../modules/expedition/exploration.ts';
import { chooseGroup, joinUp, loadGroupMembers, mayChooseGroup } from '../modules/expedition/groupPlay.ts';
import { loadMarchers, type Marcher } from '../modules/expedition/marchingPlay.ts';
import { modeById, optionOn, readExploration } from '../modules/expedition/modes.ts';
import { neverSetOut } from '../modules/expedition/sceneTop.ts';
import { isSettlement, loadMeeting, loadScenePictures, loadScenePlaces, meetingPairs, type GroupPlace, type Place, type ScenePlace } from '../modules/expedition/placePlay.ts';
import { regionalTablesOfRulesSets } from '../modules/expedition/placeFromPack.ts';
import { isComing } from '../modules/expedition/placeTaps.ts';
import { loadScene, turnClockOf, type Expedition } from '../modules/expedition/play.ts';
import { loadCampaignSetting, useRulesEpoch } from './campaignSetting.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import { GmLeftItemNotices } from './GmLeftItemNotices.tsx';
import { GmMentors } from './GmMentors.tsx';
import { useGmPartyPage } from './gmPartyPage.tsx';
import { GmPlacePage, NOT_UNDER_WAY } from './GmPlacePage.tsx';
import { useExpectPanel } from './sceneWaiting.tsx';
import { TownLine } from './TownScreen.tsx';
import { GmTownPage } from './GmTownPage.tsx';
import { GmTownParts } from './GmTownParts.tsx';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { readBetweenAdventures } from '../modules/expedition/betweenAdventures.ts';
import { readTown } from '../modules/expedition/town.ts';
import { readLifestyles } from '../modules/expedition/lifestyles.ts';
import { PlayersInnContext, PlayersInnNotices } from './InnNotices.tsx';
import { townsAreUsed } from './innWaits.ts';
import { readStoredPlaces } from '../modules/expedition/townFields.ts';
import { withoutChanger } from '../modules/expedition/townLists.ts';
import { loadSceneTowns, type SceneTown } from '../modules/expedition/townPlaces.ts';
import type { TownSwitches } from '../modules/expedition/townSwitches.ts';
import { MAP_UNREAD_WORDS, PlayersMapCard, usePlayersMaps } from './PlaceMap.tsx';
import type { TownPerson } from './TownMap.tsx';
import type { Whereabouts } from '../modules/expedition/townWhere.ts';
import { PlayersDungeonCard, usePlayersDungeons } from './PlayersDungeonMap.tsx';
import { TownActions } from './TownActions.tsx';
import { PlacesYouKnow } from './PlayersTown.tsx';
import { loadTownsHere } from '../modules/expedition/playersTown.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { isPartOfDay, type TimeUnits } from '../modules/expedition/clock.ts';
import { TravelCard } from './TravelCard.tsx';
import { ActivityButtons, offeredActivities, yieldItemOf } from './ActivityButtons.tsx';
import type { ActorFacts } from '../modules/expedition/activities.ts';
import { loadPlayersTurnDistance, loadTravelView, terrainOf, travelAsExplored, type TravelView } from './travelView.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import type { DungeonTurnParts, SearchParts } from './GmPlacePage.tsx';
import { GmBottomTiles, GmScenePage, GmSceneTime, GmTopTiles } from './GmScenePage.tsx';
import { ExploringOffer, useGmScenePage, useGmScenePageStands, useOfferSplit } from './gmScenePageNow.tsx';
import { useSceneMover } from './sceneMove.tsx';
import { CampCard } from './CampCard.tsx';
import { campInfo } from './campView.ts';
import { campsOn, loadCamps, type CampRow } from '../modules/expedition/campPlay.ts';
import type { CampEntry } from '../modules/expedition/camp.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Json } from '../core/database.types.ts';
import { linkDetailsOf } from './placeLinesAtHand.ts';
import { restSheetChoices } from './nightView.ts';
import { NIGHT_WORDS } from './restWords.ts';
import { callerOf, callersOf, circleInitials } from './partyCircles.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFaces } from '../ui/BookFaces.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Chip, SkeletonRows, StackedButton } from '../ui/parts.tsx';
import { RefreshFailedRow } from '../ui/WhereToParts.tsx';
import { usePartRefusal } from './refusal.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { useLogVersion } from './campaignLog.tsx';
import type { CharacterLightView } from './LightSection.tsx';
import { MarchingOrder } from './MarchingOrder.tsx';
import { registry } from './services.ts';
import { usePhone } from './useWide.ts';
import { loadPlayersRules, type PlayersRule } from '../modules/expedition/placeRules.ts';
import { useLastGoodRules } from './PlaceRules.tsx';
import { PLAYERS_SCENE_WAITING, PlayersSceneCard, PlayersSceneFacts, PlayersSceneFactsContext, PlayersSceneLoading, PlayersScenePage } from './PlayersScenePage.tsx';
import { PlayersBottomTiles, PlayersTopTiles } from './PlayersSceneTiles.tsx';
import { usePlayersWaysOn } from './usePlayersWaysOn.tsx';
import { PlayersSuggestions } from './PlayersSuggestions.tsx';
import { stepNowOf } from '../modules/expedition/playersWays.ts';
import { sunToday } from '../modules/expedition/suggestionRows.ts';
import { wayInTheOpen, wayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import { PlayersPlaceCard, usePlayersPlaceCards } from './PlayersPlaceCard.tsx';
import { onTownsPage, placeInTown, PlayersTownLoading, PlayersTownPage, PlayersTownUnread, townKnownBy, townKnownFrom, useGroupTownNames } from './PlayersTownPage.tsx';
import { useSceneAsPlayer } from './useSceneAsPlayer.tsx';
import { useGmScene, usePlayersScene } from './useCampaignStore.ts';
import { withPictures, type PlayersScene, type PlayersTime } from '../modules/expedition/sceneForPlayers.ts';
import type { PlaceInTown } from '../modules/expedition/townForPlayers.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { readPlayerActions } from '../modules/expedition/playerActions.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import './PartyGroups.css';
import { possessive } from '../core/nameWords.ts';
import { entryByRef } from '../modules/library/stack.ts';

/** The party's groups (and with them the place) couldn't be read. */
const GROUPS_UNREAD = "Couldn't load the party's groups. Check your connection and try again.";

/** A tile's tap with no expedition and no town: nothing to read or run yet. */
const NOTHING_BETWEEN = 'This works during an expedition: open ⋯ and tap Start expedition.';

export interface Loaded {
  members: GroupOf;
  marchers: Marcher[];
  /** Places per group (M5 step 11): the expedition under way, each group's current place, and which groups meet. */
  expedition: Expedition | null;
  places: Map<number, GroupPlace>;
  /** A player's view (M5b g2): each of their groups' place name and shown pieces (empty for the GM). */
  scene: Map<number, ScenePlace>;
  meeting: Map<number, number>;
  /** The campaign's places named or picked before, newest first (the picker's Recently visited). */
  recent: Place[];
  setting: CampaignSetting | null;
  /** The campaign's settings (sl-1): the caller, for the players' Move on. */
  settings: Record<string, Json | undefined> | null;
  /** The travel card's view (M5b step 1): the expedition under way in a day-by-day mode with a budget; else null. */
  travel: TravelView | null;
  /** Tonight's camp per group (M5b step 4), for the travel view's day; empty without one. */
  camps: Map<number, { camp: CampRow; entries: CampEntry[] }>;
  /** The campaign clock now (the campfire's time left). */
  now: number;
  /**
   * The town screen (M5b step 6c, ST3): the GM's view of each group's place between expeditions (the newest
   * expedition's last places; empty while one is under way), a player's towns (public.scene_town), the town
   * switches (the GM's), the mode the town's checks come from, and whether the campaign is in Adventure.
   */
  lastPlaces: Map<number, GroupPlace>;
  towns: Map<number, SceneTown>;
  /**
   * A player's groups in a town shown to them (public.scene_town_here, trk-1), with or without a place shown there; when
   * that read fails, the groups with a place shown (`towns`). "Places you know" and the "In town" tiles read it (l.349),
   * so a town with nothing shown still has Sell… and Things to do; Ask for… still wants a shop shown. The old one
   * column's town line keeps to `towns`: with no entry it has nothing to list. The "which page" rule reads neither.
   */
  townsHere: ReadonlySet<number>;
  switches: TownSwitches | null;
  townMode: string | null;
  adventure: boolean;
  /** The campaign's time units (M5b step 6e: the overnight card's morning). */
  units: TimeUnits | null;
  /**
   * A player's view of the rules of the place each group is in (dec-7 piece 3, mc-51): only the open ones; null when the
   * read failed (the screen keeps its last good list, so a network blip never reads as a closed rule).
   */
  placeRules: PlayersRule[] | null;
  /**
   * A player's own Scene on the campaign store (perf P2): the scene's pictures by group, read here beside the store,
   * which keeps pictures outside (pa-9); empty otherwise.
   */
  pictures: Map<number, string>;
  /**
   * The GM's turn tile in a dungeon mode (DT1, DT6; #946, #952): each group's characters in play with their speeds;
   * empty elsewhere. Null while they are still being read: the tile says no distance until then.
   */
  turnTravellers: Map<number, Traveller[]> | null;
}

/**
 * A player's own Scene on the campaign store (perf P2, #725): the parts the store holds (groups meeting, each group's
 * place and pieces, towns, towns here, rules) put where the page reads them, with the same gates as their own reads
 * (pieces, rules and towns here only during an expedition). The expedition, clock, groups, marchers, travel and camps
 * come from the store too (perf P3a: `loadPlaces` is given them); the setting rules and settings, the scene's pictures
 * and the pack bands' inventory, outside it, are read there. Null while the store's first read is out; 'error' when it
 * got no answer with nothing read, or was refused: the page's own "Couldn't load" (the emptied state of page 71 is P8's).
 */
function withStore(read: Loaded | null | 'error', status: 'unread' | 'read' | 'refused', scene: PlayersScene | null, failed: boolean): Loaded | null | 'error' {
  if (status === 'refused') return 'error';
  if (!scene) return failed ? 'error' : null;
  if (read === null || read === 'error') return read;
  const under = read.expedition !== null;
  return {
    ...read,
    meeting: scene.meeting,
    scene: under ? withPictures(scene.places, read.pictures) : new Map<number, ScenePlace>(),
    towns: scene.towns,
    townsHere: under ? scene.townsHere : new Set<number>(),
    placeRules: under ? scene.rules : [],
  };
}

/** A failed first read of the players' card, in the GM's view as the player. */
const PLACE_UNREAD_WORDS = "Couldn't load this place. Check your connection and try again.";

/** The scene's pictures (pa-9: outside the store); none when unreadable. */
const scenePictures = (db: Db, campaignId: string) => loadScenePictures(db, campaignId).then((found) => found ?? new Map<number, string>());

/**
 * What a player's own Scene on the store reads beside it (pa-9): the setting rules, the campaign's settings and the
 * scene's pictures. Read again with each value of the store, but never waited for by the page's draw of that value
 * (review S2 of the device copy loop): the page draws from the last read of them.
 */
type Aside = { setting: CampaignSetting | null; settings: Record<string, Json | undefined> | null; pictures: Map<number, string> };

/**
 * The expedition under way and what a player sees of it, for a player's page and the GM's view as the player (C15f),
 * whose reads are the player's; the GM's own page draws from his Scene's one read (`useGmPartyPage`, #2301). `me` is
 * whose characters are mine. `stored`: a player's own Scene, whose player parts the campaign store holds (perf P2;
 * `withStore`), and its time part's reads (perf P3a): none of them is read here.
 */
async function loadPlaces(db: Db, user: CurrentUser, campaignId: string, members: GroupOf | null, marchers: readonly Marcher[] | null, me: string, asPlayer: string | undefined, stored: PlayersTime | null, aside: Aside | null = null, onAside?: (read: Aside) => void) {
  const onStore = stored !== null;
  const [scene, meeting, setting, settings] = await Promise.all([
    stored ? stored.scene : loadScene(db, campaignId),
    onStore ? Promise.resolve(new Map<number, number>()) : loadMeeting(db, campaignId),
    aside ? aside.setting : loadCampaignSetting(db, user.id, campaignId),
    aside ? aside.settings : loadCampaignSettings(db, campaignId),
  ]);
  const expedition = scene?.expedition ?? null;
  const [shown, towns, placeRules, here, pictures] = await Promise.all([
    expedition && !onStore ? loadScenePlaces(db, campaignId, asPlayer) : Promise.resolve(new Map<number, ScenePlace>()),
    // A player's towns are extra: when they can't be read the rest of Scene still shows.
    onStore ? Promise.resolve(new Map<number, SceneTown>()) : loadSceneTowns(db, campaignId, asPlayer),
    // A player's place rules are extra too: unreadable, the place line shows without its rule buttons.
    expedition && !onStore ? loadPlayersRules(db, campaignId, asPlayer) : Promise.resolve([] as PlayersRule[]),
    // K1 (trk-1): whether a player's group is in a town shown to them, though no place there is shown yet.
    expedition && !onStore ? loadTownsHere(db, campaignId, asPlayer) : Promise.resolve(new Set<number>()),
    // The scene's pictures stay outside the store (pa-9): extra, as loadScenePlaces reads them.
    expedition && onStore ? (aside ? aside.pictures : scenePictures(db, campaignId)) : Promise.resolve(new Map<number, string>()),
  ]);
  if (onStore && !aside) onAside?.({ setting, settings, pictures: pictures ?? new Map<number, string>() });
  const travel = scene && setting && settings && members && marchers ? await loadTravelView(db, campaignId, scene, setting, settings, members, marchers, { userId: me, gm: false }, stored ?? undefined) : null;
  const camps = !travel ? new Map<number, { camp: CampRow; entries: CampEntry[] }>() : stored ? campsOn(stored.camps, travel.day) : await loadCamps(db, campaignId, travel.expeditionId, travel.day);
  return scene && meeting && shown && camps
    ? {
        expedition,
        // The GM's parts: none on a player's page.
        places: new Map<number, GroupPlace>(),
        lastPlaces: new Map<number, GroupPlace>(),
        recent: [],
        switches: null,
        turnTravellers: new Map<number, Traveller[]>(),
        scene: shown,
        meeting,
        setting,
        travel,
        camps,
        now: scene.clock?.seconds ?? 0,
        towns: towns ?? new Map<number, SceneTown>(),
        townsHere: here ?? new Set(towns?.keys() ?? []),
        townMode: expedition?.mode ?? scene.lastMode ?? null,
        adventure: scene.campaignMode !== 'downtime',
        units: setting ? campaignUnits(settings ?? null, setting.rulesSets) : null,
        // The campaign's settings: the caller, for the players' Move on (sl-1).
        settings: settings ?? null,
        placeRules,
        pictures,
      }
    : null;
}

/** Change groups or Join up, side by side. `unavailable`: why the night holds it (#2466); the tap still runs, and says it. */
function PairButton({ icon, words, unavailable, onClick }: { icon: 'split-arrows' | 'campfire'; words: string; unavailable: string | undefined; onClick: () => void }) {
  const why = useId();
  return (
    <button
      type="button"
      className={`button-secondary button-secondary--small${unavailable ? ' button--unavailable' : ''}`}
      aria-disabled={unavailable ? true : undefined}
      aria-describedby={unavailable ? why : undefined}
      onClick={onClick}
    >
      <Icon name={icon} size={20} />
      {words}
      {unavailable && (
        <span id={why} hidden>
          {unavailable}
        </span>
      )}
    </button>
  );
}

export function PartyGroups({
  db,
  user,
  campaign,
  dark,
  actor,
  lead,
  player,
  errorLine = false,
  openTab,
  onInvite,
  menuPlace = null,
  light = null,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** Whether a group is in darkness (no light lit in a dark mode), from the time strip: its tiles read "◑ No light". */
  dark?: (group: number) => boolean;
  /** The players' screen's own character (M5b step 3): what they may do; their activity buttons join Force march's group. */
  actor?: ActorFacts;
  /**
   * The GM's time strip (SceneTime), placed first (M5b step 1 follow-up, build order 7; 06 "Wilderness day"): on a
   * landscape tablet in a wilderness day it heads the day controls on the left, beside the location view and marching
   * order on the right. Always the first thing in the same place, so it never reloads as the layout changes.
   */
  lead?: ReactNode;
  /**
   * The GM's view as the player (C15f, pg32-5; page 32, M3i): whose Scene this is, so it shows their group's page as
   * they see it, never every group. The place's reads (pieces, picture, card, knowledge, rules, town) are then made as
   * that player, which the database answers for the campaign's GM only (ruling a2, 2026-11-22).
   */
  player?: string;
  /**
   * The host's Error line ("The server didn't answer", Try again; pst-4) shows over this Scene: the Scene's own failed
   * rows (the ways, the map) are left out and the line stands alone (P8 #731 ⚑2).
   */
  errorLine?: boolean;
  /** What a tap on a marcher's circle opens in place of the overview (SB12): the GM's, that character's Player tab; a player's own, theirs; null keeps the overview. */
  openTab?: (marcher: Marcher) => (() => void) | null;
  /** The GM's: opens Players' "Invite a player", offered while the marching order is empty (#2381). */
  onInvite?: () => void;
  /** The players' Scene: where the page's ⋯ stands in the top row (97-P3); null where the row has a ⋯ of its own. */
  menuPlace?: HTMLElement | null;
  /** The players' Scene: the character's own light, which the page's Light tile lights and puts out (SB17). */
  light?: CharacterLightView | null;
}) {
  // Refusals and errors back while the tapped button stands: the pop-up from that button (92-8; #1342).
  const refusal = usePartRefusal();
  const blocked = useBlockedSheet();
  const sceneMover = useSceneMover();
  const strip = useGmScenePage()?.now ?? null;
  // The band's facts as the players' page's tiles (la-7; 79-12), from the Scene's time part around it.
  const pageFacts = useContext(PlayersSceneFactsContext);
  const logVersion = useLogVersion();
  // A player's own Scene reads its player parts from the campaign store (perf P2), and the GM's his own (#2301, below);
  // his view as a player does not (⚑ 17).
  const onStore = !isGm(user, campaign.id) && player === undefined;
  const storeUser = onStore ? user.id : null;
  const { status: storeStatus, value: stored, failed: storeFailed, retry: storeRetry } = usePlayersScene(db, storeUser, campaign.id);
  // The time part's reads the store holds too (perf P3a): the page's own read below reads none of them.
  const storeTime = onStore ? (stored?.time ?? null) : null;
  const [ownRead, setLoaded] = useState<Loaded | null | 'error'>(null);
  const [version, setVersion] = useState(0);
  // The GM's own Scene shows every group; in his view as the player, the player's (C15f). His page draws from the
  // store's one read of his Scene (#2301), which the strip reads too. A refresh that failed after a good read (piece E,
  // TC1) keeps what the page had, with Try again.
  const gm = isGm(user, campaign.id) && player === undefined;
  const gmScene = useGmScene(db, gm ? user.id : null, campaign.id);
  const { loaded: gmLoaded, refreshFailed } = useGmPartyPage(db, gm ? user.id : null, campaign.id, gmScene, version);
  const loaded = useMemo(() => (gm ? gmLoaded : onStore ? withStore(ownRead, storeStatus, stored, storeFailed) : ownRead), [gm, gmLoaded, onStore, ownRead, storeStatus, stored, storeFailed]);
  // Try again: the GM's Scene and what is read beside it, or a player's own reads.
  const gmRetry = gmScene.retry;
  const readAgain = useCallback(() => {
    setVersion((v) => v + 1);
    gmRetry();
  }, [gmRetry]);
  // After a change made here. The GM's page hears each command's answer already (the strip reads his Scene at once, and
  // the log's version moves for what is read beside it): a read asked for here would be a second one.
  const changed = useCallback(() => {
    if (!gm) setVersion((v) => v + 1);
  }, [gm]);
  // The group in focus (this device's), once picked; back to the first when the tab hides (useTabState; the review of
  // PR 906): the party's for the GM, their own for a player.
  const [focus, setFocus] = useTabState<number | null>(null);
  const [splitting, setSplitting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const phone = usePhone();
  // A failed read of the players' place rules keeps the last good list (review of #726).
  const placeRules = useLastGoodRules(loaded && loaded !== 'error' ? loaded.placeRules : null);
  // A player's ways on (P2), read beside the page so Move on's sheet comes with it; a failed read keeps the last list.
  const me = player ?? user.id;
  // Split party is the ⋯ menu's row (97-G2) while the party is whole; split, Change groups and Join up stand on the page.
  const openSplit = useCallback(() => setSplitting(true), []);
  const whole = loaded && loaded !== 'error' && loaded.marchers.length > 0 && !isSplit(groupsOf(loaded.members, loaded.marchers.map((m) => m.id)));
  const splitInMenu = useOfferSplit(gm && whole ? openSplit : null);
  // Each group's way of exploring, the GM's choices in it (#1680); undefined while his Scene isn't read.
  const gmWays = gmScene.value?.place.time?.exploring;
  // The players' reads are made as the player only when that is someone else (the GM's own character reads as him).
  const readAs = player !== undefined && player !== user.id ? player : undefined;
  const ways = usePlayersWaysOn(db, campaign.id, !gm, readAs, storeUser);
  // The players' place card (P4): the Area's card's read and what the GM has shared (a player's only).
  const placeCards = usePlayersPlaceCards(db, campaign.id, !gm, readAs, storeUser);
  // The players' map (P5): the shared map of the last place shown to each of a player's groups. Its read has no form
  // naming a player yet, so in the GM's view as another player it isn't made: no map and no dashed frame show (not a
  // stuck skeleton, and never "No map shared yet." on a guess: the player may still see the last place's map).
  const mapsUnread = readAs !== undefined;
  const playersMaps = usePlayersMaps(db, campaign.id, !gm && !mapsUnread, storeUser);
  // The players' map in a dungeon (#959, 82-6): a group whose marker stands on a level with a players' copy sees it in
  // the map's place.
  // Read again with a change of the groups' places only while the reader knows no level (fix-959-db-red).
  const placesKey = loaded && loaded !== 'error' ? [...loaded.scene.values()].map((p) => `${p.group}:${p.placeId ?? p.name}`).join('|') : null;
  // Where the reader's own characters are in a town (#2247, #2248): in the store's read, or in the same read as the player.
  // That read is made only where a town may be: between expeditions, or with a group in one.
  const trip = loaded && loaded !== 'error' ? loaded : null;
  const groupInTown = trip !== null && trip.expedition !== null && trip.townsHere.size > 0;
  const { scene: sceneAsPlayer, waits: townWaits } = useSceneAsPlayer(db, campaign.id, !gm && !onStore && trip !== null && (trip.expedition === null || groupInTown), readAs);
  const townScene = onStore ? stored : sceneAsPlayer;
  const { names: groupTownNames, unread: groupNamesUnread } = useGroupTownNames(db, campaign.id, !gm && groupInTown, readAs);
  const dungeons = usePlayersDungeons(db, campaign.id, !gm && !mapsUnread, placesKey);

  // On the store the page reads again with each answer of the store (a change of any of its reads ticks), not with the
  // log; until its first answer, nothing (`withStore` says loading, or the error).
  const ownKey = onStore ? 0 : logVersion;
  // On the store, what the page reads beside it (`Aside`): read with the page's first value, then again with each later
  // value; the page's draw of a later value takes the last read of them and never waits (review S2).
  const [aside, setAside] = useState<Aside | null>(null);
  const asideRead = useRef(false);
  const storeExpedition = storeTime?.scene.expedition ?? null;
  // A forget of the kept rules that lands after the store's answer reads them again too (review of PR 1208, finding 2).
  const rulesEpoch = useRulesEpoch(campaign.id);
  useEffect(() => {
    if (!onStore || !storeTime || !asideRead.current) return;
    let current = true;
    // The pictures (a database function) go after the settings' answer, as loadPlaces sends them: sent beside it, they
    // would part the Scene's other reads of the campaign's row, sent in this same moment, from this one (readFetch.ts
    // shares no read across a function), one more request per tap (fix D, the request count gate).
    void Promise.all([loadCampaignSetting(db, user.id, campaign.id), loadCampaignSettings(db, campaign.id)]).then(async ([setting, settings]) => {
      if (!current) return;
      const pictures = storeExpedition ? await scenePictures(db, campaign.id) : new Map<number, string>();
      if (current) setAside({ setting, settings, pictures });
    });
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, version, onStore, storeTime, storeExpedition, rulesEpoch]);
  useEffect(() => {
    if (gm || (onStore && !storeTime)) return;
    let current = true;
    const firstAside = (read: Aside) => {
      if (!current) return;
      asideRead.current = true;
      setAside(read);
    };
    void Promise.all([storeTime ? storeTime.members : loadGroupMembers(db, campaign.id), storeTime ? storeTime.marchers : loadMarchers(db, campaign.id)]).then(async ([members, marchers]) => {
      const places = await loadPlaces(db, user, campaign.id, members, marchers, me, readAs, storeTime, onStore ? aside : null, firstAside);
      if (!current) return;
      setLoaded(members && marchers && places ? { members, marchers, ...places } : 'error');
    });
    return () => {
      current = false;
    };
  }, [db, user, campaign.id, ownKey, version, gm, me, readAs, onStore, storeTime, aside]);

  // A place page (and with it "Waiting for you") shows for the GM wherever the party is during an expedition, and in a
  // town between expeditions (piece E); while the read is still out it may: the strip keeps what waits out of sight
  // meanwhile (S8b).
  useExpectPanel(gm && (loaded === null || (loaded !== 'error' && (!!loaded.expedition || (!!gmScene.value?.town?.here.size || [...loaded.lastPlaces.values()].some((row) => isSettlement(row.place)))))));
  // The players' page holds the band's facts from its first draw, its loading too, so the band's own row of them never
  // shows for a moment first (#1683).
  const claimFacts = pageFacts?.claim;
  const pageStands = !gm && loaded !== 'error';
  // The GM's page takes the band's step and Encounter check from its first draw too (#1669).
  useGmScenePageStands(gm && loaded !== 'error');
  useLayoutEffect(() => {
    if (!claimFacts || !pageStands) return;
    claimFacts(true);
    return () => claimFacts(false);
  }, [claimFacts, pageStands]);
  if (loaded === null) {
    // A player's Scene: still bars where the page's cards will be.
    if (!gm)
      return (
        <div className="groups-layout">
          <div className="groups-layout__main">
            {/* A character in a town: the town's page comes. */}
            {townScene?.town.here.size ? <PlayersTownLoading /> : <PlayersSceneLoading />}
          </div>
        </div>
      );
    return (
      <div className="groups-layout">
        <div className="groups-layout__main">
          {lead}
          <section className="groups" aria-label="Marching order">
            <SkeletonRows rows={3} label="Loading the marching order" />
          </section>
        </div>
      </div>
    );
  }
  if (loaded === 'error') {
    return (
      <div className="groups-layout">
        <div className="groups-layout__main">
          {lead}
          <section className="groups" aria-label="Marching order">
            <p className="groups__note" role="alert">
              {GROUPS_UNREAD}
            </p>
            <StackedButton
              icon="refresh"
              label="Try again"
              onClick={() => {
                readAgain();
                storeRetry();
              }}
            />
          </section>
        </div>
      </div>
    );
  }

  const { members, marchers, expedition, places, scene, meeting, recent, setting, travel: travelRead, camps, now, lastPlaces, towns, townsHere, switches, townMode, adventure, units, settings, turnTravellers } = loaded;
  // The weather is one for the whole party: the first group's way.
  const travel = !travelRead ? null : gm ? travelAsExplored(travelRead, wayInTheOpen(firstWay(gmWays), firstWay(gmScene.value?.place.time?.skies))) : travelRead;
  const camping = travel && setting ? campInfo({ setting, mode: travel.mode, modes: travel.rules.modes, units: travel.units, choices: travel.choices, gm, season: travel.season }) : null;
  const groups = groupsOf(members, marchers.map((m) => m.id));
  const split = isSplit(groups);
  // Join up (B1): only for groups in the same place (both with none counts as the same).
  const pairs = meetingPairs(groups.map((g) => g.number), meeting);
  const exploration = readExploration(setting?.rulesSets ?? []);
  // The expedition's step on the clock (P4): a shared section's "turn 9" counts in it from the last change of method, as the strip does (EB7).
  const tripMode = expedition ? modeById(exploration.modes, expedition.mode) : null;
  const turns: TurnClock | null = expedition && units && tripMode && !isPartOfDay(tripMode.step.unit) ? turnClockOf(expedition, tripMode.step, units) : null;
  const choices = setting ? settledChoices(setting) : {};
  // The town screen (M5b step 6c): the setting's towns, and the checks of the mode the party is in (or was last in).
  const townRules = readTown(setting?.rulesSets ?? [], choices);
  const waysOfLiving = readLifestyles(setting?.rulesSets ?? [], choices);
  const townChecks = townMode ? (modeById(exploration.modes, townMode)?.checks ?? []).filter((c) => optionOn(c.onlyWithOption ?? null, choices)) : [];
  // A player's town activities (M5b step 6e, ST8): the town mode's own, in the pack's order; a step in its words.
  const townModeRead = townMode ? modeById(exploration.modes, townMode) : null;
  const townActivities = (townModeRead?.activities ?? []).filter((a) => !a.secret && optionOn(a.onlyWithOption, choices));
  const stepWords = (steps: number) =>
    townModeRead && isPartOfDay(townModeRead.step.unit) ? (steps === 1 ? 'a part of the day' : `${steps} parts of the day`) : `${steps} ${townModeRead?.step.unit ?? 'step'}${steps === 1 ? '' : 's'}`;
  // ⚑ 7: a picked place remembers its region, from the rules sets' regional tables.
  const regionalTables = regionalTablesOfRulesSets(setting);
  // The town screen (delivery 5, pull request 2): a place its pack marks a settlement, or one marked Safe or Hostile.
  // Piece F: its Places in town, Things to do and Safety and encounters, inside the GM's place page.
  const townOf = (row: GroupPlace | null | undefined) =>
    row?.place && isSettlement(row.place) ? (
      <GmTownParts
        key={`town:${row.place.id}`}
        db={db}
        user={user}
        campaign={campaign}
        place={row.place}
        visit={{ id: row.id, pieces: row.pieces, picture: row.picture ?? null }}
        rules={townRules}
        checks={townChecks}
        switches={switches}
        offerSwitches={adventure}
        underWay={expedition !== null}
        regionalTables={regionalTables}
        phone={phone}
        onChanged={changed}
      />
    ) : null;
  // A player's own groups: where their characters are (the first group, if they have none here).
  const mine = groups.filter((g) => g.ids.some((id) => marchers.find((m) => m.id === id)?.ownerUserId === me));
  // The groups this viewer may look at: every one for the GM, their own for a player; the page shows one of them, the
  // one picked, else the group of the character they play now (a player), else the first.
  const open = gm ? groups : mine.length > 0 ? mine : groups.slice(0, 1);
  const shownFocus = (open.find((g) => g.number === focus) ?? (gm ? undefined : open.find((g) => actor && g.ids.includes(actor.id))) ?? open[0]!).number;

  /** The group on the page sleeps (SB26, #1805): nobody joins or leaves it, and the tap says why. */
  const nightHolds = strip?.nights.includes(shownFocus) ? NIGHT_WORDS.open : undefined;
  const heldByNight = (): boolean => {
    if (nightHolds !== undefined) refusal.refuse(nightHolds);
    return nightHolds !== undefined;
  };

  /** A character to a group (null: a new one), at once; the groups show it, so no toast, Undo in the log (92-7; #1342). */
  async function choose(marcher: Marcher, to: number | null) {
    if (busy) return;
    const at = groupOf(members, marcher.id);
    if (to === at) return;
    if (to === null && at !== 1 && groups.find((g) => g.number === at)?.ids.length === 1) {
      return refusal.refuse(`${marcher.name} is in a group of their own already.`);
    }
    setBusy(true);
    const result = await runCommand(registry, db, user, chooseGroup, { character: { id: marcher.id, campaignId: campaign.id, ownerUserId: marcher.ownerUserId }, group: to });
    setBusy(false);
    changed();
    if (!result.ok) refusal.failed(result.message);
  }

  /** Join up: one group joins another, at once; the groups show it, so no toast, Undo in the log (92-7; #1342). */
  async function join(from: number, into: number) {
    if (busy) return;
    setJoining(false);
    setBusy(true);
    const result = await runCommand(registry, db, user, joinUp, { campaignId: campaign.id, together: true, from, into });
    setBusy(false);
    changed();
    if (!result.ok) refusal.failed(result.message);
  }

  // A day's travel and its camp: under the card, the GM's and the players'.
  const controlsOf = (n: number) => (
    <>
      {travel && (
        <TravelCard
          db={db}
          user={user}
          campaign={campaign}
          group={n}
          groupLabel={split ? groupName(n) : null}
          view={travel}
          gm={gm}
          mine={mine.some((g) => g.number === n)}
          recent={recent}
          regionalTables={regionalTables}
          onChanged={changed}
          activities={
            actor && !gm && mine.some((g) => g.number === n) && !camps.has(n)
              ? (row) =>
                  offeredActivities(travel, row.terrainId, actor).length > 0 ? (
                    <ActivityButtons
                      db={db}
                      user={user}
                      campaign={campaign}
                      group={n}
                      view={travel}
                      row={row}
                      actor={actor}
                      itemOf={(id) => {
                        const entry = entryByRef(setting?.items, 'item', id);
                        return entry ? yieldItemOf(entry) : null;
                      }}
                      onChanged={changed}
                      player={player}
                      storeUser={storeUser}
                    />
                  ) : null
              : undefined
          }
        />
      )}
      {/* During camp (S4-5) the camp's steps take the activities' place. */}
      {travel && camping && camps.get(n) && (
        <CampCard
          db={db}
          user={user}
          campaign={campaign}
          groupLabel={split ? groupName(n) : null}
          info={camping}
          camp={camps.get(n)!.camp}
          entries={camps.get(n)!.entries}
          members={(groups.find((g) => g.number === n)?.ids ?? []).flatMap((id) => {
            const m = marchers.find((x) => x.id === id);
            return m && !m.archived ? [{ id: m.id, name: m.name, ownerUserId: m.ownerUserId, hpCurrent: m.hpCurrent, hpMax: m.hpMax }] : [];
          })}
          now={now}
          hour={travel.units.hour ?? null}
          forcedMarch={(travel.rows.get(n)?.forced ?? 0) > 0 && travel.rows.get(n)?.day === camps.get(n)!.camp.day}
          onChanged={changed}
          atOnce={onStore}
          player={player}
        />
      )}
    </>
  );
  // `ownGroup`: a player's own group alone on their page (PL6), its line naming who is elsewhere.
  // `callerApart`: the page has a Caller tile of its own (the GM's place page, pp93-1, GP4 #1388; the players' page).
  const marchingOf = (n: number, { ownGroup = false, callerApart = false }: { ownGroup?: boolean; callerApart?: boolean } = {}) => (
    <MarchingOrder
      db={db}
      user={user}
      campaign={campaign}
      group={n}
      split={split}
      ownGroup={ownGroup}
      dark={!expedition ? false : gm ? (strip?.dark.includes(n) ?? false) : (dark?.(n) ?? false)}
      lightsWait={gm && (strip?.lightsWait.includes(n) ?? false)}
      player={player}
      menuPlace={gm ? null : menuPlace}
      callerApart={callerApart}
      openTab={openTab}
      onInvite={onInvite}
    />
  );
  // The caller is the campaign's setting (mc-76), one of the party's characters; their player alone asks.
  const callerId = callerOf(settings, callersOf(marchers));
  const callerPeopleRows = marchers.filter((m) => m.kind === 'pc' && !m.archived);
  const callerInitials = circleInitials(callerPeopleRows);
  const callerPeople = callerPeopleRows.map((m) => ({ id: m.id, name: m.name, initials: callerInitials.get(m.id) ?? '?', portraitAssetId: m.portraitAssetId ?? null }));
  const suggestPeople = callerPeopleRows.map((m) => ({ id: m.id, name: m.name, initials: callerInitials.get(m.id) ?? '?', portraitAssetId: m.portraitAssetId ?? null, ownerUserId: m.ownerUserId }));
  /** The characters in one town, as this page's reader reads where each is (#2250). */
  const peopleInTown = (where: ReadonlyMap<string, Whereabouts> | null | undefined, townId: string | undefined): TownPerson[] =>
    townId === undefined ? [] : suggestPeople.flatMap((p) => (where?.get(p.id)?.townId === townId ? [{ ...p, at: where.get(p.id)!.at?.key ?? null }] : []));
  const callerNow = { people: callerPeople, caller: callerId, onChanged: changed };
  // The GM's place page (dec-7 piece 5b): wherever the party is during an expedition, and in a town between them, where
  // the party stayed, its town's parts under the card (GmTownParts).
  const groupActions = (
    <>
      {marchers.length > 0 && !(gm && splitInMenu && !split) && (
        <div className="groups__actions">
          {/* "Split party" with the parting arrows (ic-4, S17); split, the same button reads "Change groups". With Join up
              beside it, the two are one button group, each with its icon (la-4, #1121 held for the level-up loop; #1330). */}
          {split && pairs.length > 0 ? (
            <ButtonGroup>
              <PairButton icon="split-arrows" words="Change groups" unavailable={nightHolds} onClick={() => !heldByNight() && setSplitting(true)} />
              <PairButton icon="campfire" words="Join up" unavailable={nightHolds} onClick={() => !heldByNight() && (pairs.length === 1 ? void join(pairs[0]!.from, pairs[0]!.into) : setJoining(true))} />
            </ButtonGroup>
          ) : (
            <StackedButton icon="split-arrows" label={split ? 'Change groups' : 'Split party'} unavailable={nightHolds} onClick={() => !heldByNight() && setSplitting(true)} />
          )}
        </div>
      )}
    </>
  );
  // The last things under the GM's card: his Mentors list in downtime (LU10, #832; 75-D4), and Split party.
  const gmFootOf = () => (
    <>
      {/* None before the party has set out once: the first card stands alone (#2381). */}
      {!adventure && !neverSetOut({ expedition, campaignMode: 'downtime', lastMode: townMode }) && <GmMentors db={db} user={user} campaignId={campaign.id} setting={setting ?? null} />}
      {groupActions}
    </>
  );
  const townIdOf = (n: number): string | null => gmScene.value?.town?.here.get(n) ?? null;
  const pageOf = (n: number) => {
    const last = lastPlaces.get(n) ?? null;
    const stands = expedition ? (places.get(n) ?? null) : last;
    // In a town, and at a place in one, on an expedition or between them: the town's own page (#2246).
    if (stands?.place && (isSettlement(stands.place) || gmScene.value?.town?.here.has(n)))
      return (
        <>
          {/* Items left at this town's services, among the page's notices (#2265). */}
          {townIdOf(n) && <GmLeftItemNotices db={db} user={user} campaignId={campaign.id} active townId={townIdOf(n)!} coins={denominationsOf(setting?.rulesSets ?? [])} />}
          <GmTownPage
            // One group's page at a time: another group's opens nothing the first had open.
            key={n}
            db={db}
            user={user}
            campaign={campaign}
            expeditionId={expedition?.id ?? null}
            group={n}
            groupLabel={split ? groupName(n) : null}
            row={stands}
            regionalTables={regionalTables}
            turns={turns}
            rules={readBetweenAdventures(setting?.rulesSets ?? [], choices).coinChanging || readStoredPlaces(setting?.rulesSets ?? [], choices).length > 0 ? townRules : withoutChanger(townRules)}
            lifestyle={waysOfLiving.length > 0}
            townId={townIdOf(n)}
            people={expedition ? suggestPeople.filter((p) => groupOf(members, p.id) === n).map((p) => ({ ...p, at: null })) : peopleInTown(gmScene.value?.town?.where, gmScene.value?.town?.here.get(n))}
            party={callerPeople}
            foot={split ? groupActions : null}
            onChanged={changed}
          />
        </>
      );
    if (!expedition && !isSettlement(last?.place)) return nowhereOf(n);
    const row = expedition ? (places.get(n) ?? null) : last;
    const searching: SearchParts | null =
      expedition && tripMode && units
        ? {
            actions: readPlayerActions(setting?.rulesSets ?? []),
            stepAt: (seconds) => stepNowOf(tripMode, expedition, seconds, units),
            nameOf: (id) => marchers.find((m) => m.id === id)?.name ?? null,
          }
        : null;
    // The turn's parts (DT6, #952; 82-1), which the page draws in a Dungeon (`wayOfExploring`, SB1).
    const dungeon: DungeonTurnParts | null =
      searching && expedition && tripMode && units
        ? {
            ...searching,
            modeName: tripMode.name,
            step: stepNowOf(tripMode, expedition, now, units),
            turnAt: now,
            perStep: turnTravellers ? tripMode.perStep : null,
            members: turnTravellers?.get(n) ?? [],
            membersOf: (other) => turnTravellers?.get(other) ?? [],
          }
        : null;
    return (
      <GmPlacePage
        db={db}
        user={user}
        campaign={campaign}
        expeditionId={expedition?.id ?? null}
        group={n}
        groupLabel={split ? groupName(n) : null}
        row={row}
        recent={recent}
        regionalTables={regionalTables}
        terrain={travel ? (terrainOf(travel.mode, travel.rows.get(n)?.terrainId)?.name ?? null) : null}
        marching={marchingOf(n, { callerApart: true })}
        turns={turns}
        townRules={townRules}
        town={isComing(row) ? null : townOf(row)}
        day={controlsOf(n)}
        foot={gmFootOf()}
        dungeon={dungeon}
        searching={searching}
        mode={expedition ? tripMode : null}
        way={gmWays && (gmWays.get(n) ?? null)}
        sky={gmScene.value?.place.time?.skies?.get(n) ?? null}
        units={units}
        callerNow={callerNow}
        onChanged={changed}
      />
    );
  };
  // The GM's page where the party is at no place (no expedition, and no town they stayed in).
  const nowhereOf = (n: number) => {
    const notNow = (tile: Element) => blocked.explain(NOT_UNDER_WAY.title, NOTHING_BETWEEN, tile);
    return (
      <BookFaces>
        <ExploringOffer now={{ placeId: null, way: null, outdoors: null, expeditionId: null, settlement: null, groupLabel: split ? groupName(n) : null }} />
        <GmScenePage
          top={<GmTopTiles db={db} user={user} campaignId={campaign.id} callerNow={callerNow} notesOn={null} onNoNotes={notNow} dungeon={false} weather={strip?.weather ?? null} onWeather={() => sceneMover()?.weather()} checkDue={false} onEncounter={notNow} />}
          bottom={<GmBottomTiles db={db} user={user} campaignId={campaign.id} party={callerPeople} onRegion={notNow} accent={false} step={null} onStep={notNow} onMoveOn={() => blocked.explain(NOT_UNDER_WAY.title, NOTHING_BETWEEN)} />}
          marching={marchingOf(n, { callerApart: true })}
          card={
            <>
              <GmSceneTime />
              {gmFootOf()}
            </>
          }
        />
      </BookFaces>
    );
  };
  const focusChips = (
    <>
      {split && open.length > 1 && (
        <div className="groups__focus" role="group" aria-label="Group in focus">
          {open.map((g) => (
            <Chip key={g.number} pressed={g.number === shownFocus} onClick={() => setFocus(g.number)}>
              {`${g.number === shownFocus ? '✓ ' : ''}${groupName(g.number)}, ${g.ids.length}`}
            </Chip>
          ))}
        </div>
      )}
    </>
  );

  // What a player may suggest, on an expedition only (SB16, scn-8; #1690), round their group's page.
  const suggestionsRound = (n: number, page: ReactNode) => {
    if (!expedition || !units) return page;
    const peopleHere = suggestPeople.filter((p) => groupOf(members, p.id) === n);
    const theirs = peopleHere.filter((p) => p.ownerUserId === me);
    return (
      <PlayersSuggestions
        key={n}
        db={db}
        user={user}
        campaignId={campaign.id}
        group={n}
        people={peopleHere}
        // One caller for the whole party: a group they are not in has none, nor has one whose caller has no player, as
        // the database has it.
        caller={peopleHere.find((p) => p.id === callerId && p.ownerUserId !== null) ?? null}
        suggestsAs={theirs.find((p) => p.id === actor?.id) ?? theirs[0] ?? null}
        viewed={readAs}
        read={ways}
        mode={(tripMode && wayOfExploring({ chain: [], known: storeTime?.exploring?.get(n) ?? null, method: tripMode })) ?? 'wilderness'}
        units={units}
        now={now}
        sun={setting ? sunToday(setting, settings?.calendarStart, now, units) : null}
        rests={() => restSheetChoices({ setting, mode: tripMode, modes: exploration.modes, choices, units, now, group: marchers.filter((m) => groupOf(members, m.id) === n), links: setting && linkDetailsOf({ packs: setting.packs, entries: setting.all, ownEntries: setting.ownEntries, gm: isGm(user, campaign.id) }) })}
        mapGrids={dungeons?.get(n)?.levels.map((l) => l.level.gridId)}
        lineAbove={errorLine}
      >
        {page}
      </PlayersSuggestions>
    );
  };
  // A player's page of a town (#2248). `here`: the character's own place in it, between expeditions or for one who stayed
  // while the party is away; null on an expedition whose group stands in the town, which reads its place as the Scene does.
  const townPageOf = (n: number, who: string, here: PlaceInTown | null) => {
    const card = here ? townScene : placeCards.read;
    if (!card) return placeCards.failed ? <PlayersTownUnread onRetry={placeCards.retry} /> : <PlayersTownLoading />;
    // What is the group's own stays with those who are with it.
    const withGroup = here === null || !expedition;
    const at = scene.get(n);
    const read = placeCards.read?.cards.get(n)?.here;
    const townId = here ? townScene?.town.where?.get(who)?.townId : undefined;
    const page = (
      <PlayersTownPage
        key={`${n}:${who}`}
        db={db}
        userId={user.id}
        campaignId={campaign.id}
        group={n}
        place={here && townScene ? placeInTown(townScene.town, who, here, card.visited) : { placeId: read?.placeId ?? at?.placeId ?? '', name: read?.name ?? at?.name ?? towns.get(n)?.name ?? '' }}
        bookRows={card.bookRows.filter((p) => p.group === n)}
        visited={card.visited.filter((p) => p.group === n)}
        knowledge={here ? [] : (placeCards.read?.knowledge ?? []).filter((k) => k.group === n)}
        rules={here ? here.rules.map((rule) => ({ ...rule, group: n })) : placeRules.filter((r) => r.group === n)}
        picture={!here && at?.pictureAssetId ? { db, campaignId: campaign.id, assetId: at.pictureAssetId } : null}
        map={(withGroup && townScene?.maps.get(n)) || null}
        known={here ? townScene && townKnownBy(townScene.town, who) : groupTownNames && townKnownFrom(groupTownNames.get(n) ?? [], true)}
        moves={{
          user,
          reader: me,
          asPlayer: readAs,
          townId: townId ?? null,
          names: (here ? townId && townScene?.town.names?.get(townId) : groupTownNames?.get(n)) || [],
          people: here ? peopleInTown(townScene?.town.where, townId) : [],
          suggests: here !== null && !expedition,
        }}
        trade={{ rules: townRules, lifestyle: waysOfLiving.some((way) => way.on), character: { id: who, campaignId: campaign.id, ownerUserId: me, name: marchers.find((m) => m.id === who)?.name ?? '' }, unread: here ? null : groupNamesUnread }}
      />
    );
    return withGroup ? suggestionsRound(n, page) : page;
  };
  // The players' page (SB14, #1683; 97-P1, 97-Q1): one group, in the GM's frame, whatever the party does: in a dungeon,
  // on a day's travel, in town, between expeditions. What no tile opens yet stands under the place's card.
  const playersPageOf = (n: number) => {
    // Between expeditions the town is told by the character's own place in it; the GM's view as the player reads it apart.
    // The same page with the same key as below, so that a pop-up opened from a notice while it loads stays open.
    if (townWaits && !expedition) return <PlayersScenePage key={n} group={n} {...PLAYERS_SCENE_WAITING} />;
    // The page of a town (#2248), where the character the player plays now is in one: also one who stayed there while the
    // party is away. For a reader with several characters in the group, the active one's, else the first's.
    const theirIds = marchers.filter((m) => m.ownerUserId === me && groupOf(members, m.id) === n).map((m) => m.id);
    const who = theirIds.find((id) => id === actor?.id) ?? theirIds[0];
    const own = who === undefined ? undefined : townScene?.town.here.get(who);
    if (who !== undefined && onTownsPage(!!own, !!expedition && townsHere.has(n))) return townPageOf(n, who, own ?? null);
    // The place the group is at, named on arrival by the card's read; one that read leaves out (its pack is no longer
    // attached), as the scene's read names it once something of it is shown.
    const at = scene.get(n);
    const here = placeCards.read?.cards.get(n)?.here ?? (at && placeLineShows(at) ? { placeId: at.placeId ?? '', key: '', name: at.name } : null);
    const townHere = townsHere.has(n);
    // Between expeditions the town the party stayed in is the player's town read (ST3), as townsHere is during one.
    const inTown = expedition ? townHere : towns.has(n);
    const placeCard = !expedition ? (
      // The town's shown places, a card of their own; nothing shown to this player, no card.
      towns.has(n) && (
        <PlayersSceneCard>
          <TownLine town={towns.get(n) ?? null} rules={townRules} named />
        </PlayersSceneCard>
      )
    ) : !placeCards.read ? (
      // The GM's view as the player, which reads the card on its own; a player's page waits for the store's first read.
      <PlayersSceneCard label="Where you are">
        {placeCards.failed ? <RefreshFailedRow words={PLACE_UNREAD_WORDS} onRetry={placeCards.retry} /> : <SkeletonRows rows={3} label="Loading where you are" />}
      </PlayersSceneCard>
    ) : (
      <PlayersPlaceCard
        here={here}
        bookRows={placeCards.read.bookRows.filter((p) => p.group === n)}
        visited={placeCards.read.visited.filter((p) => p.group === n)}
        knowledge={placeCards.read.knowledge.filter((k) => k.group === n)}
        rules={placeRules.filter((r) => r.group === n)}
        picture={at?.pictureAssetId ? { db, campaignId: campaign.id, assetId: at.pictureAssetId } : null}
      >
        {/* K1 (TC14; 54-1): "Places you know" in a town's card, under the place's words (l5b-3). */}
        {here && townHere && <PlacesYouKnow key={here.placeId} db={db} campaignId={campaign.id} group={n} townName={here.name} rules={townRules} asPlayer={readAs} storeUser={storeUser} />}
      </PlayersPlaceCard>
    );
    // The map (P5): the shared map of the last place shown to the group, so it stays through a move to a place not shown
    // yet (mc-39b's rule); in a dungeon, the level it stands on (#959). None shared: nothing. Not read yet: still bars.
    // The first read failed: says so with Try again (PL9), but under the host's Error line (P8 #731 ⚑2). Not read at all
    // (the GM's view as another player): nothing.
    const map = playersMaps.maps?.get(n);
    const dungeon = dungeons?.get(n);
    const perStep = tripMode?.perStep;
    const mapCard =
      mapsUnread || !expedition ? null : dungeon ? (
        <PlayersDungeonCard
          db={db}
          campaignId={campaign.id}
          dungeon={dungeon}
          group={n}
          label="The map"
          turn={perStep && setting && settings && members ? { unit: perStep.unit, distance: () => loadPlayersTurnDistance(db, campaign.id, setting, settings, members, marchers, { perStep, group: n, userId: me }) } : null}
        />
      ) : map ? (
        <PlayersMapCard db={db} campaignId={campaign.id} map={map} label="The map" />
      ) : playersMaps.maps || (playersMaps.failed && errorLine) ? null : (
        <PlayersSceneCard label="The map" rows={2}>
          {playersMaps.failed ? <RefreshFailedRow words={MAP_UNREAD_WORDS} onRetry={playersMaps.retry} /> : <SkeletonRows rows={3} label="Loading the map" />}
        </PlayersSceneCard>
      );
    const page = (
      <PlayersScenePage
        // One group's page at a time: another group's opens nothing the first had open.
        key={n}
        group={n}
        top={
          <PlayersTopTiles
            db={db}
            user={user}
            campaignId={campaign.id}
            people={callerPeople}
            caller={callerId}
            own={marchers.find((m) => m.kind === 'pc' && !m.archived && m.ownerUserId === user.id && groupOf(members, m.id) === n) ?? null}
            gm={isGm(user, campaign.id)}
            view={pageFacts}
            ownLight={light}
            // Only a player has Notes (scn-3): theirs, or in the GM's view of them that player's, to read.
            notesOf={readAs !== undefined ? { player: readAs } : isGm(user, campaign.id) ? null : 'own'}
            onChanged={changed}
          />
        }
        bottom={
          <PlayersBottomTiles
            db={db}
            userId={user.id}
            campaignId={campaign.id}
            initials={callerInitials}
            // One accent a screen (review of PR 1056, finding 2): plain while the prompt slot holds one.
            accent={pageFacts?.slotAccent !== true}
          />
        }
        marching={marchingOf(n, { ownGroup: mine.length === 1, callerApart: true })}
        card={
          <>
            {placeCard}
            <PlayersSceneFacts view={pageFacts} />
            {/* A day's travel, its activities and its camp (M5b steps 1, 4). */}
            {travel && (
              <div className="players-page__across groups__group">
                {controlsOf(n)}
              </div>
            )}
            {/* "In town" (K2, l5b-4; 54-1, 54-7): its three tiles the town's actions. */}
            {actor && adventure && inTown && mine.some((g) => g.number === n && g.ids.includes(actor.id)) && (
              <PlayersSceneCard>
                <h3 className="players-page__heading">In town</h3>
                <TownActions
                  db={db}
                  user={user}
                  campaign={campaign}
                  // With nothing shown there, the town as scene_town would send it: its name, no places.
                  town={towns.get(n) ?? { group: n, name: here?.name ?? '', places: [] }}
                  rules={townRules}
                  setting={setting}
                  character={{ id: actor.id, name: actor.name }}
                  activities={townActivities}
                  stepWords={stepWords}
                  now={now}
                  units={units}
                />
              </PlayersSceneCard>
            )}
          </>
        }
        map={mapCard}
      />
    );
    return suggestionsRound(n, page);
  };

  return (
    // The main column stays the first child, as in the loading and error returns above, so the lead (Scene's time part,
    // with an open Depart sheet) keeps its state when the groups arrive (nfg-depart-closes); the refusal sheet goes last.
    <div className="groups-layout" onClickCapture={refusal.heard}>
      <div className="groups-layout__main">
        {lead}
        <section className="groups" aria-label={split ? 'The party, split into groups' : 'The party'}>
          {/* Piece E (TC1): a refresh that failed keeps the page as it was, with this row and Try again. */}
          {gm && refreshFailed && <RefreshFailedRow words={GROUPS_UNREAD} onRetry={readAgain} />}
          {focusChips}
          {gm ? (
            // One group's page at a time: another group's opens nothing the first had open.
            <div key={shownFocus} className="groups__group">
              {pageOf(shownFocus)}
            </div>
          ) : (
            <PlayersInnContext.Provider value={townsAreUsed(setting, !!townScene?.town.here.size) ? <PlayersInnNotices db={db} user={user} campaignId={campaign.id} active asPlayer={readAs} /> : null}>{playersPageOf(shownFocus)}</PlayersInnContext.Provider>
          )}
        </section>
      </div>

      {splitting && (
        <SplitDialog
          user={user}
          campaignId={campaign.id}
          gm={isGm(user, campaign.id)}
          groups={groups}
          members={members}
          marchers={marchers}
          onChoose={(m, to) => void choose(m, to)}
          onClose={() => setSplitting(false)}
        />
      )}

      {joining && (
        <Dialog label="Join up" onClose={() => setJoining(false)}>
          <p className="groups__note">Which groups meet? Everyone in the second joins the first, at the back of its marching order.</p>
          <ul className="groups__list">
            {pairs.map(({ from, into }) => (
              <li key={`${from}-${into}`}>
                <button type="button" className="button-secondary groups__join" onClick={() => void join(from, into)}>
                  {`${groupName(from)} joins ${groupName(into)}`}
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {refusal.sheet}
      {blocked.sheet}
    </div>
  );
}

/**
 * Split the party: every character with its group. Their own player (or the GM) picks: one of the groups there are,
 * or "New group". Others' characters show where they are.
 */
function SplitDialog({
  user,
  campaignId,
  gm,
  groups,
  members,
  marchers,
  onChoose,
  onClose,
}: {
  user: CurrentUser;
  campaignId: string;
  gm: boolean;
  groups: PartyGroup[];
  members: GroupOf;
  marchers: Marcher[];
  onChoose: (marcher: Marcher, to: number | null) => void;
  onClose: () => void;
}) {
  // Your own characters first, then everyone else's (by name, as loaded).
  const mayMove = (m: Marcher) => mayChooseGroup(user, { id: m.id, campaignId, ownerUserId: m.ownerUserId });
  const ordered = [...marchers.filter(mayMove), ...marchers.filter((m) => !mayMove(m))];
  return (
    <Dialog
      label="Split the party"
      onClose={onClose}
      firstRow={
        <p className="groups__note">
          {gm ? 'Pick a group for anyone.' : 'Pick a group for your characters.'} Everyone shares one clock; each group has its own marching order. A
          character's hirelings go with them.
        </p>
      }
    >
      <ul className="groups__list">
        {ordered.map((m) => {
          const at = groupOf(members, m.id);
          return (
            <li key={m.id} className="groups__who">
              <span className="groups__name">{m.name}</span>
              {mayMove(m) ? (
                <div className="groups__choices" role="group" aria-label={`${possessive(m.name)} group`}>
                  {groups.map((g) => (
                    <Chip key={g.number} pressed={g.number === at} onClick={() => onChoose(m, g.number)}>
                      {`${g.number === at ? '✓ ' : ''}${groupName(g.number)}`}
                    </Chip>
                  ))}
                  <Chip onClick={() => onChoose(m, null)}>New group</Chip>
                </div>
              ) : (
                <span className="groups__where">{groupName(at)}</span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

/** Whether a player's place line shows anything (PlaceLine shows nothing before the first piece or the picture). */
const placeLineShows = (place: ScenePlace | undefined): boolean => !!place && (place.pieces.length > 0 || place.pictureAssetId !== null);
