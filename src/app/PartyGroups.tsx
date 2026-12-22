// The party on Scene, in its groups (M5 step 8; ruled 2026-10-30, DG14 and DG8; docs/05 "Splitting the party"):
// the marching order, and Split the party / Join up. With no split there is one group, the party, and Scene looks as
// before (the GM's full marching order; a player's compact strip that opens to it). After a split:
//   the GM switches which group is in focus (chips "Group 1 · 3"), and sees that group's marching order;
//   a player sees their own group's order (their characters' groups);
//   Split the party opens a pop-up: each character with its group (the player picks their own characters' groups, the
//   GM anyone's; "A new group" splits off), each change at once with Undo;
//   Join up merges two groups (one tap with two groups, a pick with more): the GM, or a player while the groups are in
//   the same place (places per group come later, so for now any player).
// One clock for everyone: Next turn moves every group, and each group gets its own wandering checks (SceneTime).
import { Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTabState } from '../ui/tabShown.ts';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import { groupName, groupOf, groupsOf, isSplit, type GroupOf, type PartyGroup } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import { chooseGroup, joinUp, loadGroupMembers, mayChooseGroup } from '../modules/expedition/groupPlay.ts';
import { loadMarchers, type Marcher } from '../modules/expedition/marchingPlay.ts';
import { modeById, optionOn, readExploration } from '../modules/expedition/modes.ts';
import { isSettlement, loadGroupPlaces, loadMeeting, loadRecentPlaceRows, loadScenePictures, loadScenePlaces, meetingPairs, type GroupPlace, type Place, type ScenePlace } from '../modules/expedition/placePlay.ts';
import { regionalTablesOfRulesSets } from '../modules/expedition/placeFromPack.ts';
import { loadScene, turnClockOf, type Expedition } from '../modules/expedition/play.ts';
import { loadCampaignSetting, useRulesEpoch } from './campaignSetting.ts';
import { type CampaignSetting, settledChoices } from '../modules/library/settingInPlay.ts';
import { PlaceLine } from './PlaceCard.tsx';
import { GmMentors } from './GmMentors.tsx';
import { GmPlacePage } from './GmPlacePage.tsx';
import { useExpectPanel } from './sceneWaiting.tsx';
import { TownLine } from './TownScreen.tsx';
import { GmTownParts } from './GmTownParts.tsx';
import { readTown } from '../modules/expedition/town.ts';
import { loadLastPlaces, loadSceneTowns, type SceneTown } from '../modules/expedition/townPlaces.ts';
import { loadTownSwitches } from '../modules/expedition/townPlay.ts';
import type { TownSwitches } from '../modules/expedition/townSwitches.ts';
import { MAP_UNREAD_WORDS, PlayersMapCard, usePlayersMaps } from './PlaceMap.tsx';
import { PlayersDungeonCard, usePlayersDungeons } from './PlayersDungeonMap.tsx';
import { WhatWeKnow } from './WhatWeKnow.tsx';
import { TownActions } from './TownActions.tsx';
import { PlacesYouKnow } from './PlayersTown.tsx';
import { loadTownsHere } from '../modules/expedition/playersTown.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { isPartOfDay, type TimeUnits } from '../modules/expedition/clock.ts';
import { TravelCard } from './TravelCard.tsx';
import { ActivityButtons, offeredActivities, yieldItemOf } from './ActivityButtons.tsx';
import type { ActorFacts } from '../modules/expedition/activities.ts';
import { loadTravelView, loadTurnTravellers, terrainOf, type TravelView } from './travelView.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import type { DungeonTurnParts } from './GmPlacePage.tsx';
import { CallerTile } from './CallerTile.tsx';
import { LightTile } from './LightTile.tsx';
import { CampCard } from './CampCard.tsx';
import { campInfo } from './campView.ts';
import { campsOn, loadCamps, type CampRow } from '../modules/expedition/campPlay.ts';
import type { CampEntry } from '../modules/expedition/camp.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Json } from '../core/database.types.ts';
import { callerOf, circleInitials } from './partyCircles.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Chip, SkeletonRows, StackedButton } from '../ui/parts.tsx';
import { RefreshFailedRow } from '../ui/WhereToParts.tsx';
import { usePartRefusal } from './refusal.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { MarchingOrder } from './MarchingOrder.tsx';
import { registry } from './services.ts';
import { usePhone } from './useWide.ts';
import { loadPlayersRules, type PlayersRule } from '../modules/expedition/placeRules.ts';
import { useLastGoodRules } from './PlaceRules.tsx';
import { CampaignRulesButton, NothingSharedYet, PlayersActivities, PlayersSceneCard, PlayersSceneFacts, PlayersSceneFactsContext, PlayersSceneLoading, PlayersScenePage, showsPlayersPage, SomewhereNew } from './PlayersScenePage.tsx';
import { activitiesWithRules, readPlayerActions } from '../modules/expedition/playerActions.ts';
import { PlayerTurnActions, turnPartyOf } from './PlayerTurnActions.tsx';
import { PlayersMoveOn, usePlayersWaysOn } from './PlayersWhereTo.tsx';
import { stepNowOf } from '../modules/expedition/playersWays.ts';
import { PlayersAreaCard, PlayersLocationCard, usePlayersPlaceCards } from './PlayersPlaceCard.tsx';
import { usePlayersScene } from './useCampaignStore.ts';
import { withPictures, type PlayersScene, type PlayersTime } from '../modules/expedition/sceneForPlayers.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import './PartyGroups.css';
import { possessive } from '../core/nameWords.ts';
import { entryByRef } from '../modules/library/stack.ts';

/** The players' map, not read: the GM's view as another player has no read naming that player yet (read, none shared). */

/** The party's groups (and with them the place) couldn't be read. */
const GROUPS_UNREAD = "Couldn't load the party's groups. Check your connection and try again.";

interface Loaded {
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
   * empty elsewhere.
   */
  turnTravellers: Map<number, Traveller[]>;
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

/** The scene's pictures (pa-9: outside the store); none when unreadable. */
const scenePictures = (db: Db, campaignId: string) => loadScenePictures(db, campaignId).then((found) => found ?? new Map<number, string>());

/**
 * What a player's own Scene on the store reads beside it (pa-9): the setting rules, the campaign's settings and the
 * scene's pictures. Read again with each value of the store, but never waited for by the page's draw of that value
 * (review S2 of the device copy loop): the page draws from the last read of them.
 */
type Aside = { setting: CampaignSetting | null; settings: Record<string, Json | undefined> | null; pictures: Map<number, string> };

/**
 * The expedition under way, its groups' places, which groups share a place, and (the GM's) the places named before.
 * `gm` is false in the GM's view as the player (C15f), whose reads are the player's; `me` is whose characters are mine.
 * `stored`: a player's own Scene, whose player parts the campaign store holds (perf P2; `withStore`), and its time part's
 * reads (perf P3a): none of them is read here.
 */
async function loadPlaces(db: Db, user: CurrentUser, campaignId: string, members: GroupOf | null, marchers: readonly Marcher[] | null, gm: boolean, me: string, asPlayer: string | undefined, stored: PlayersTime | null, aside: Aside | null = null, onAside?: (read: Aside) => void) {
  const onStore = stored !== null;
  const [scene, meeting, setting, settings] = await Promise.all([
    stored ? stored.scene : loadScene(db, campaignId),
    onStore ? Promise.resolve(new Map<number, number>()) : loadMeeting(db, campaignId),
    aside ? aside.setting : loadCampaignSetting(db, user.id, campaignId),
    aside ? aside.settings : loadCampaignSettings(db, campaignId),
  ]);
  const expedition = scene?.expedition ?? null;
  const player = !gm && !onStore;
  const [places, known, shown, lastPlaces, towns, switches, placeRules, here, pictures] = await Promise.all([
    expedition && gm ? loadGroupPlaces(db, campaignId, expedition.id) : Promise.resolve(new Map<number, GroupPlace>()),
    gm ? loadRecentPlaceRows(db, campaignId) : Promise.resolve([]),
    expedition && player ? loadScenePlaces(db, campaignId, asPlayer) : Promise.resolve(new Map<number, ScenePlace>()),
    !expedition && gm ? loadLastPlaces(db, campaignId) : Promise.resolve(new Map<number, GroupPlace>()),
    // A player's towns are extra: when they can't be read the rest of Scene still shows.
    player ? loadSceneTowns(db, campaignId, asPlayer) : Promise.resolve(new Map<number, SceneTown>()),
    gm ? loadTownSwitches(db, campaignId) : Promise.resolve(null),
    // A player's place rules are extra too: unreadable, the place line shows without its rule buttons.
    expedition && player ? loadPlayersRules(db, campaignId, asPlayer) : Promise.resolve([] as PlayersRule[]),
    // K1 (trk-1): whether a player's group is in a town shown to them, though no place there is shown yet.
    expedition && player ? loadTownsHere(db, campaignId, asPlayer) : Promise.resolve(new Set<number>()),
    // The scene's pictures stay outside the store (pa-9): extra, as loadScenePlaces reads them.
    expedition && onStore ? (aside ? aside.pictures : scenePictures(db, campaignId)) : Promise.resolve(new Map<number, string>()),
  ]);
  if (onStore && !aside) onAside?.({ setting, settings, pictures: pictures ?? new Map<number, string>() });
  const travel = scene && setting && settings && members && marchers ? await loadTravelView(db, campaignId, scene, setting, settings, members, marchers, { userId: me, gm }, stored ?? undefined) : null;
  // The GM's turn tile (DT1, DT6): read only in a mode whose turn has a distance.
  const turnMode = expedition && setting ? modeById(readExploration(setting.rulesSets).modes, expedition.mode) : null;
  const turnTravellers =
    gm && turnMode?.forArea === 'dungeon' && turnMode.perStep && setting && settings && members && marchers ? await loadTurnTravellers(db, campaignId, setting, settings, members, marchers, { userId: me, gm }) : new Map<number, Traveller[]>();
  const camps = !travel ? new Map<number, { camp: CampRow; entries: CampEntry[] }>() : stored ? campsOn(stored.camps, travel.day) : await loadCamps(db, campaignId, travel.expeditionId, travel.day);
  return scene && places && meeting && shown && camps && lastPlaces
    ? {
        expedition,
        places,
        scene: shown,
        meeting,
        recent: known,
        setting,
        travel,
        camps,
        now: scene.clock?.seconds ?? 0,
        lastPlaces,
        towns: towns ?? new Map<number, SceneTown>(),
        townsHere: here ?? new Set(towns?.keys() ?? []),
        switches,
        townMode: expedition?.mode ?? scene.lastMode ?? null,
        adventure: scene.campaignMode !== 'downtime',
        units: setting ? campaignUnits(settings ?? null, setting.rulesSets) : null,
        // The campaign's settings: the caller, for the players' Move on (sl-1).
        settings: settings ?? null,
        placeRules,
        pictures,
        turnTravellers,
      }
    : null;
}

export function PartyGroups({
  db,
  user,
  campaign,
  restButton,
  dark,
  actor,
  lead,
  player,
  errorLine = false,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The players' Rest button under a group's marching order (B5, B18), from the time strip's rest flow. */
  restButton?: (group: number, tile?: boolean) => ReactNode;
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
}) {
  // Refusals and errors back while the tapped button stands: the pop-up from that button (92-8; #1342).
  const refusal = usePartRefusal();
  // The band's facts as the players' page's tiles (la-7; 79-12), from the Scene's time part around it.
  const pageFacts = useContext(PlayersSceneFactsContext);
  const logVersion = useLogVersion();
  // A player's own Scene reads its player parts from the campaign store (perf P2); the GM's Scene and his view as a
  // player do not, in this loop (⚑ 17).
  const onStore = !isGm(user, campaign.id) && player === undefined;
  const storeUser = onStore ? user.id : null;
  const { status: storeStatus, value: stored, failed: storeFailed, retry: storeRetry } = usePlayersScene(db, storeUser, campaign.id);
  // The time part's reads the store holds too (perf P3a): the page's own read below reads none of them.
  const storeTime = onStore ? (stored?.time ?? null) : null;
  const [ownRead, setLoaded] = useState<Loaded | null | 'error'>(null);
  const loaded = useMemo(() => (onStore ? withStore(ownRead, storeStatus, stored, storeFailed) : ownRead), [onStore, ownRead, storeStatus, stored, storeFailed]);
  // A refresh that failed after a good read (piece E, TC1): the GM's page keeps what it had, with Try again.
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [version, setVersion] = useState(0);
  // The GM's group in focus (this device's); back to the first when the tab hides (useTabState; the review of PR 906).
  const [focus, setFocus] = useTabState(1);
  const [splitting, setSplitting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const phone = usePhone();
  // A failed read of the players' place rules keeps the last good list (review of #726).
  const placeRules = useLastGoodRules(loaded && loaded !== 'error' ? loaded.placeRules : null);
  // A player's ways on (P2), read beside the page so Move on's sheet comes with it; a failed read keeps the last list.
  // The GM's own Scene shows every group; in his view as the player, the player's (C15f).
  const gm = isGm(user, campaign.id) && player === undefined;
  const me = player ?? user.id;
  // The players' reads are made as the player only when that is someone else (the GM's own character reads as him).
  const readAs = player !== undefined && player !== user.id ? player : undefined;
  const ways = usePlayersWaysOn(db, campaign.id, !gm, storeUser);
  // The players' place card (P4): the Area's card's read and what the GM has shared (a player's only).
  const areaCards = usePlayersPlaceCards(db, campaign.id, !gm, readAs, storeUser);
  // The players' map (P5): the shared map of the last place shown to each of a player's groups. Its read has no form
  // naming a player yet, so in the GM's view as another player it isn't made: no map and no dashed frame show (not a
  // stuck skeleton, and never "No map shared yet." on a guess: the player may still see the last place's map).
  const mapsUnread = readAs !== undefined;
  const playersMaps = usePlayersMaps(db, campaign.id, !gm && !mapsUnread, storeUser);
  // The players' map in a dungeon (#959, 82-6): a group whose marker stands on a level with a players' copy sees it in
  // the map's place.
  // Read again with a change of the groups' places only while the reader knows no level (fix-959-db-red).
  const placesKey = loaded && loaded !== 'error' ? [...loaded.scene.values()].map((p) => `${p.group}:${p.placeId ?? p.name}`).join('|') : null;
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
    if (onStore && !storeTime) return;
    let current = true;
    const firstAside = (read: Aside) => {
      if (!current) return;
      asideRead.current = true;
      setAside(read);
    };
    void Promise.all([storeTime ? storeTime.members : loadGroupMembers(db, campaign.id), storeTime ? storeTime.marchers : loadMarchers(db, campaign.id)]).then(async ([members, marchers]) => {
      const places = await loadPlaces(db, user, campaign.id, members, marchers, gm, me, readAs, storeTime, onStore ? aside : null, firstAside);
      if (!current) return;
      const read = members && marchers && places ? { members, marchers, ...places } : null;
      setRefreshFailed(!read);
      setLoaded((had) => read ?? (gm && had && had !== 'error' ? had : 'error'));
    });
    return () => {
      current = false;
    };
  }, [db, user, campaign.id, ownKey, version, gm, me, readAs, onStore, storeTime, aside]);

  // A place page (and with it "Waiting for you") shows for the GM wherever the party is during an expedition, and in a
  // town between expeditions (piece E); while the read is still out it may: the strip keeps what waits out of sight
  // meanwhile (S8b).
  useExpectPanel(gm && (loaded === null || (loaded !== 'error' && (!!loaded.expedition || [...loaded.lastPlaces.values()].some((row) => isSettlement(row.place))))));
  if (loaded === null) {
    // A player's Scene (P1; PL9): still bars where the page's cards will be, one in each column.
    if (!gm)
      return (
        <div className="groups-layout">
          <div className="groups-layout__main">
            <PlayersSceneLoading />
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
                setVersion((v) => v + 1);
                storeRetry();
              }}
            />
          </section>
        </div>
      </div>
    );
  }

  const { members, marchers, expedition, places, scene, meeting, recent, setting, travel, camps, now, lastPlaces, towns, townsHere, switches, townMode, adventure, units, settings, turnTravellers } = loaded;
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
  const checks = expedition ? (modeById(exploration.modes, expedition.mode)?.checks ?? []).filter((c) => optionOn(c.onlyWithOption ?? null, choices)) : [];
  // The town screen (M5b step 6c): the setting's towns, and the checks of the mode the party is in (or was last in).
  const townRules = readTown(setting?.rulesSets ?? [], choices);
  const townChecks = townMode ? (modeById(exploration.modes, townMode)?.checks ?? []).filter((c) => optionOn(c.onlyWithOption ?? null, choices)) : [];
  // A player's town activities (M5b step 6e, ST8): the town mode's own, in the pack's order; a step in its words.
  const townModeRead = townMode ? modeById(exploration.modes, townMode) : null;
  const townActivities = (townModeRead?.activities ?? []).filter((a) => !a.secret && optionOn(a.onlyWithOption, choices));
  const stepWords = (steps: number) =>
    townModeRead && isPartOfDay(townModeRead.step.unit) ? (steps === 1 ? 'a part of the day' : `${steps} parts of the day`) : `${steps} ${townModeRead?.step.unit ?? 'step'}${steps === 1 ? '' : 's'}`;
  // ⚑ 7: a picked place remembers its region, from the rules sets' regional tables.
  const regionalTables = regionalTablesOfRulesSets(setting?.rulesSets ?? []);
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
        phone={phone}
        onChanged={() => setVersion((v) => v + 1)}
      />
    ) : null;
  const shownFocus = groups.some((g) => g.number === focus) ? focus : groups[0]!.number;
  // A player's own groups: where their characters are (all groups' first, the party, if they have none here).
  const mine = groups.filter((g) => g.ids.some((id) => marchers.find((m) => m.id === id)?.ownerUserId === me));
  const shown = gm ? [shownFocus] : (mine.length > 0 ? mine : groups.slice(0, 1)).map((g) => g.number);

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
    setVersion((v) => v + 1);
    if (!result.ok) refusal.failed(result.message);
  }

  /** Join up: one group joins another, at once; the groups show it, so no toast, Undo in the log (92-7; #1342). */
  async function join(from: number, into: number) {
    if (busy) return;
    setJoining(false);
    setBusy(true);
    const result = await runCommand(registry, db, user, joinUp, { campaignId: campaign.id, together: true, from, into });
    setBusy(false);
    setVersion((v) => v + 1);
    if (!result.ok) refusal.failed(result.message);
  }

  // Wilderness day on a landscape tablet (06, S7): the GM's day controls left, the location view and marching order
  // right. Narrower screens stack the two columns, in the same order as before.
  const day = gm && travel !== null;
  // On a phone in a wilderness day (06, S7; bq-4) the location view is an Open card that opens it as a sheet.
  const sheet = phone && travel !== null;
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
          onChanged={() => setVersion((v) => v + 1)}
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
                      onChanged={() => setVersion((v) => v + 1)}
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
          onChanged={() => setVersion((v) => v + 1)}
          atOnce={onStore}
          player={player}
        />
      )}
    </>
  );
  // `ownGroup`: a player's own group alone on their page (PL6), its line naming who is elsewhere.
  // `tiles`: the players' page, where the card stands as tiles of the right column (la-7; 79-12), with no Rest under
  // it (sl-2: Rest is on the turn tile while due) and `beside` by the caller's tile (sl-12: Campaign Rules).
  // `across`: the GM's ranks across, on his place page (la-13; DT6, #952; everywhere on it since #1133 B, G4).
  // `callerApart`: the GM's place page, where the Caller tile heads the right column (pp93-1; GP4 #1388).
  const marchingOf = (n: number, ownGroup = false, tiles = false, beside?: ReactNode, across = false, callerApart = false) => (
    <MarchingOrder
      db={db}
      user={user}
      campaign={campaign}
      group={n}
      split={split}
      ownGroup={ownGroup}
      footer={!gm && expedition && !tiles ? restButton?.(n) : undefined}
      dark={!gm && expedition ? (dark?.(n) ?? false) : false}
      player={player}
      tiles={tiles}
      beside={beside}
      across={across}
      callerApart={callerApart}
    />
  );
  // The GM's place page (dec-7 piece 5b): wherever the party is during an expedition, and in a town between them, where
  // the party stayed, its town's parts in the page's card (GmTownParts). The marching order is the last thing in its
  // right column.
  // The GM's Mentors list (LU10, #832; 75-D4): in downtime, once, under the party on the first group's place page
  // (Waiting for you left the place page, 92-1), else under its marching order.
  const mentorsOf = (n: number) => (gm && !adventure && n === shown[0] ? <GmMentors db={db} user={user} campaignId={campaign.id} setting={setting ?? null} /> : null);
  const pageOf = (n: number) => {
    if (!gm) return null;
    const last = lastPlaces.get(n) ?? null;
    if (!expedition && !isSettlement(last?.place)) return null;
    const row = expedition ? (places.get(n) ?? null) : last;
    // In a dungeon mode (DT6, #952; 82-1): the turn's tiles' reads, and the marching order across (la-13).
    const dungeon: DungeonTurnParts | null =
      expedition && tripMode?.forArea === 'dungeon' && units
        ? {
            modeName: tripMode.name,
            step: stepNowOf(tripMode, expedition, now, units),
            turnAt: now,
            perStep: tripMode.perStep,
            members: turnTravellers.get(n) ?? [],
            party: turnPartyOf(marchers, members, me, campaign.id).party,
            actions: readPlayerActions(setting?.rulesSets ?? []),
            stepAt: (seconds) => stepNowOf(tripMode, expedition, seconds, units),
            nameOf: (id) => marchers.find((m) => m.id === id)?.name ?? null,
            placeName: (placeId) => [...places.values()].find((p) => p.place?.id === placeId)?.place?.name ?? null,
          }
        : null;
    // The Caller tile (GP4 #1388; pp93-1, 93-22): the party's characters (no hirelings, none retired) and the caller,
    // from what this screen already reads; on the first group's page, as the banner was (mc-76).
    const callerTile = n === 1 && (
      <CallerTile
        db={db}
        user={user}
        campaignId={campaign.id}
        people={callerPeople}
        caller={callerId}
        onChanged={() => setVersion((v) => v + 1)}
      />
    );
    return (
      <GmPlacePage
        db={db}
        user={user}
        campaign={campaign}
        expeditionId={expedition?.id ?? null}
        group={n}
        groupLabel={split ? groupName(n) : null}
        row={row}
        checks={checks}
        recent={recent}
        regionalTables={regionalTables}
        terrain={travel ? (terrainOf(travel.mode, travel.rows.get(n)?.terrainId)?.name ?? null) : null}
        phone={phone}
        oneColumn={day}
        // #1133 B, G4 (Francis, 2026-12-17): the GM's order on his place page reads as the players' does, Front at the
        // left and Rear at the right, the direction at the top, in a dungeon or not.
        marching={marchingOf(n, false, false, undefined, true, true)}
        turns={turns}
        townRules={townRules}
        town={townOf(row)}
        belowParty={mentorsOf(n)}
        dungeon={dungeon}
        caller={callerTile}
        // The Light tile (GP5 #1389; 93-21, 93-22): this group's lights, as the time strip offers them.
        light={<LightTile group={n} />}
        onChanged={() => setVersion((v) => v + 1)}
      />
    );
  };
  const viewOf = (n: number) =>
    pageOf(n) ?? (
    <>
      {/* B18: the players' table view puts the marching order (with Rest under it) above the place. */}
      {marchingOf(n)}
      {mentorsOf(n)}
      {expedition && !gm && <PlaceLine place={scene.get(n) ?? null} db={db} campaignId={campaign.id} phone={sheet} rules={placeRules.filter((r) => r.group === n)} />}
      {!gm && <TownLine town={towns.get(n) ?? null} rules={townRules} named={!expedition || !placeLineShows(scene.get(n))} />}
      {!gm && actor && adventure && towns.get(n) && mine.some((g) => g.number === n && g.ids.includes(actor.id)) && (
        <TownActions
          db={db}
          user={user}
          campaign={campaign}
          town={towns.get(n)!}
          rules={townRules}
          setting={setting}
          character={{ id: actor.id, name: actor.name }}
          activities={townActivities}
          stepWords={stepWords}
          now={now}
          units={units}
        />
      )}
    </>
  );
  const focusChips = (
    <>
      {gm && split && (
        <div className="groups__focus" role="group" aria-label="Group in focus">
          {groups.map((g) => (
            <Chip key={g.number} pressed={g.number === shownFocus} onClick={() => setFocus(g.number)}>
              {`${g.number === shownFocus ? '✓ ' : ''}${groupName(g.number)}, ${g.ids.length}`}
            </Chip>
          ))}
        </div>
      )}
    </>
  );
  const groupActions = (
    <>
      {marchers.length > 0 && (
        <div className="groups__actions">
          {/* "Split party" with the parting arrows (ic-4, S17); split, the same button reads "Change groups". With Join up
              beside it, the two are one button group, each with its icon (la-4, #1121 held for the level-up loop; #1330). */}
          {split && pairs.length > 0 ? (
            <ButtonGroup>
              <button type="button" className="button-secondary button-secondary--small" onClick={() => setSplitting(true)}>
                <Icon name="split-arrows" size={20} />
                Change groups
              </button>
              <button type="button" className="button-secondary button-secondary--small" onClick={() => (pairs.length === 1 ? void join(pairs[0]!.from, pairs[0]!.into) : setJoining(true))}>
                <Icon name="campfire" size={20} />
                Join up
              </button>
            </ButtonGroup>
          ) : (
            <StackedButton icon="split-arrows" label={split ? 'Change groups' : 'Split party'} onClick={() => setSplitting(true)} />
          )}
        </div>
      )}
    </>
  );

  // The players' page (plan dec-9-the-players-scene, P1; page 18, PL1, PL2, PL5): two columns under the top, the
  // place the party is at at the left, what there is to read at the right, the marching order last. Structure only:
  // what stands in it is today's parts, until their own rows (P2, P4, P8) are built. Before anything of a group's
  // place is shown (mc-50, PL2) the left card says so and the right column keeps its place, empty.
  // A town too (loop 5b piece K1, TC14): the town's card holds "Places you know"; "In town" stands under it as three
  // tiles (K2, l5b-4).
  const playersPage = showsPlayersPage({ gm, expedition: expedition !== null, day: travel !== null });
  // A player whose characters are in more than one group has a card for each: each says whose it is. With one card
  // nothing is added (PL6 draws a split player's own group without its name).
  const cardGroup = (n: number) => (shown.length > 1 ? groupName(n) : null);
  // The players' Move on (sl-1, sl-3; SC2): beside the place's name, or under "Somewhere new" before anything is shown.
  // The caller is the campaign's setting (mc-76), one of the party's characters; their player alone asks.
  const callerId = callerOf(settings, marchers.filter((m) => m.kind === 'pc' && !m.archived).map((m) => m.id));
  const callerRow = marchers.find((m) => m.id === callerId);
  const callerPeopleRows = marchers.filter((m) => m.kind === 'pc' && !m.archived);
  const callerInitials = circleInitials(callerPeopleRows);
  const callerPeople = callerPeopleRows.map((m) => ({ id: m.id, name: m.name, initials: callerInitials.get(m.id) ?? '?', portraitAssetId: m.portraitAssetId ?? null }));
  const moveOnCaller = callerRow ? { id: callerRow.id, name: callerRow.name, ownerUserId: callerRow.ownerUserId } : null;
  const moveOnOf = (n: number, here: string | null) => (
    <PlayersMoveOn
      db={db}
      user={user}
      campaignId={campaign.id}
      read={ways}
      group={n}
      here={here}
      caller={moveOnCaller}
      viewing={readAs !== undefined}
      lineAbove={errorLine}
      // One accent a screen (review of PR 1056, finding 2): plain while the prompt slot holds one, and on any card but the first.
      accent={pageFacts?.slotAccent !== true && n === shown[0]}
    />
  );
  // A group's place's own activities, then its Area's (SC4, SC5; #915): from the card's read, once something of the
  // place is shown and the read is of the place the group stands at now (matched by the place's id), else none.
  const ownActivitiesOf = (n: number | undefined) => {
    const here = n === undefined ? undefined : scene.get(n);
    const read = n === undefined ? undefined : areaCards.cards.get(n);
    return here && placeLineShows(here) && read && read.here.placeId === here.placeId ? read.activities : [];
  };
  // Player Actions (DT2, #947; sb-1; 82-13 C): "What do you do?" in the turn tile, in a dungeon mode only, for each of
  // the player's characters in play; then the place's own activities and its Area's (as the Activities tile lists them).
  const turnParty = !gm && tripMode?.forArea === 'dungeon' ? turnPartyOf(marchers, members, me, campaign.id) : null;
  const turnActions =
    turnParty && turnParty.actors.length > 0 ? (
      <PlayerTurnActions
        db={db}
        user={user}
        campaignId={campaign.id}
        storeUser={storeUser}
        actors={turnParty.actors}
        party={turnParty.party}
        setting={readPlayerActions(setting?.rulesSets ?? [])}
        placeActivities={ownActivitiesOf(shown[0])}
        step={stepNowOf(tripMode, expedition, now, units)}
        placeName={(placeId) => [...scene.values()].find((p) => p?.placeId === placeId && placeLineShows(p))?.name ?? null}
      />
    ) : null;
  const playersPageOf = () => (
    <PlayersScenePage
      left={
        <>
          {shown.map((n) => {
            const here = scene.get(n);
            // The Location's card (P4, ppf-6) in place of today's place line: the card's read gives the number and the
            // trail; until it comes, while it fails, or while it is still of the place before a move (matched by the
            // place's id), the place's name as the scene's read gives it, with no trail.
            const read = areaCards.cards.get(n);
            const card = read && here?.placeId && read.here.placeId === here.placeId ? read : { here: { placeId: '', key: '', name: here?.name ?? '' }, trail: [] };
            return (
              <Fragment key={n}>
                {here && placeLineShows(here) ? (
                  <PlayersLocationCard
                    card={card}
                    pieces={here.pieces.map((p) => ({ id: p.id, kind: p.kind, text: p.text, lead: p.lead ?? '' }))}
                    rules={placeRules.filter((r) => r.group === n)}
                    // sf-10, sc-2: Knowledge and Area Rules under the place's words (a town's above them, 54-1).
                    knowledge={areaCards.knowledge.filter((k) => k.group === n)}
                    turns={turns}
                    picture={here.pictureAssetId ? { db, campaignId: campaign.id, assetId: here.pictureAssetId } : null}
                    group={cardGroup(n)}
                    moveOn={moveOnOf(n, card.here.name || here.name)}
                    pairFirst={townsHere.has(n)}
                  >
                    {/* K1 (TC14; 54-1): "Places you know" in a town's card, under the shown description (l5b-3). */}
                    {townsHere.has(n) && <PlacesYouKnow key={here.placeId ?? ''} db={db} campaignId={campaign.id} group={n} townName={card.here.name || here.name} rules={townRules} asPlayer={readAs} storeUser={storeUser} />}
                  </PlayersLocationCard>
                ) : (
                  <SomewhereNew group={cardGroup(n)}>{moveOnOf(n, null)}</SomewhereNew>
                )}
              </Fragment>
            );
          })}
          {/* The time and the weather side by side, then the player's own light (la-7; 79-12): the band's facts, as tiles. */}
          {/* Rest on the turn tile while due (sl-2; 81-1 R), for the player's own group. */}
          <PlayersSceneFacts view={pageFacts} rest={pageFacts?.restDue ? restButton?.(mine[0]?.number ?? shown[0] ?? 1, true) : null} turn={turnActions} />
          {/* "In town" (K2, l5b-4; 54-1, 54-7): a card under the town's card, its three tiles the town's actions. */}
          {shown.map((n) =>
            actor && adventure && townsHere.has(n) && mine.some((g) => g.number === n && g.ids.includes(actor.id)) ? (
              <PlayersSceneCard key={`town-${n}`} group={cardGroup(n)}>
                <h3 className="players-page__heading">In town</h3>
                <TownActions
                  db={db}
                  user={user}
                  campaign={campaign}
                  // With nothing shown there, the town as scene_town would send it: its name, no places.
                  town={towns.get(n) ?? { group: n, name: scene.get(n)?.name ?? '', places: [] }}
                  rules={townRules}
                  setting={setting}
                  character={{ id: actor.id, name: actor.name }}
                  activities={townActivities}
                  stepWords={stepWords}
                  now={now}
                  units={units}
                />
              </PlayersSceneCard>
            ) : null,
          )}
          {/* The Activities tile (SC5; 81-1) under the place's card, once only: the book is the setting's, so it stands
              before anything of the place is shown too (d5-18, 2026-11-20) and never blinks away at a new Location; the
              buttons are the first card's place's own, then its Area's (#915). */}
          <PlayersActivities common={activitiesWithRules(setting?.rulesSets ?? [])} own={ownActivitiesOf(shown[0])} />
        </>
      }
      right={
        <>
          {/* The map (P5; PL1, PL5b): first in the column, the shared map of the last place shown to the group, so it
              stays through a move to a place not shown yet (mc-39b's rule; Francis, 2026-11-22). None shared: before
              anything is shown the dashed frame says so (PL2); after, no frame at all (dp-3). */}
          {shown.map((n) => {
            const label = cardGroup(n) ? `${cardGroup(n)}: the map` : 'The map';
            const map = playersMaps.maps?.get(n);
            // Read and none shared: nothing (or PL2's dashed frame). Not read yet: still bars (PL9). The first read
            // failed: says so with Try again (PL9), never "No map shared yet." on a guess. Not read at all (the GM's
            // view as another player): false, so neither a map nor the dashed frame.
            // Under the host's Error line a failed read shows no card of its own (P8 #731 ⚑2).
            const dungeon = dungeons?.get(n);
            const here = scene.get(n);
            const card = mapsUnread ? false : dungeon ? (
              <PlayersSceneCard key={`map-${n}`} rows={2} className="players-page__map">
                <PlayersDungeonCard db={db} campaignId={campaign.id} dungeon={dungeon} label={label} who={cardGroup(n) ?? 'The party'} where={here && placeLineShows(here) ? here.name : null} />
              </PlayersSceneCard>
            ) : map ? (
              <PlayersSceneCard key={`map-${n}`} rows={2} className="players-page__map">
                <PlayersMapCard db={db} campaignId={campaign.id} map={map} label={label} />
              </PlayersSceneCard>
            ) : playersMaps.maps || (playersMaps.failed && errorLine) ? null : (
              <PlayersSceneCard key={`map-${n}`} label={label} rows={2} className="players-page__map">
                {playersMaps.failed ? <RefreshFailedRow words={MAP_UNREAD_WORDS} onRetry={playersMaps.retry} /> : <SkeletonRows rows={3} label="Loading the map" />}
              </PlayersSceneCard>
            );
            return !placeLineShows(scene.get(n)) ? <NothingSharedYet key={n} group={cardGroup(n)} map={card ?? undefined} /> : card;
          })}
          {/* The Area's card (P4; PL1b): its name once shown and the other Locations the group knows ("What everyone
              knows" and Rules moved to the place's card, sf-10). Only once something of the place is shown, as the
              read itself sends nothing before. */}
          {shown.map((n) => {
            const card = placeLineShows(scene.get(n)) ? areaCards.cards.get(n) : undefined;
            return card ? <PlayersAreaCard key={`area-${n}`} db={db} campaignId={campaign.id} card={card} group={cardGroup(n)} asPlayer={readAs} /> : null;
          })}
          {/* Today's "What we know" left this page with the players' map (p4s-3: once P4 and P5 have both landed). */}
          {/* The marching order last in the column (PL1), today's Split party under it (PL1 doesn't draw it). Split,
              a player with one group sees it as PL6 draws: their group alone, and who is elsewhere (P8). With a card
              for each of their groups each order keeps its group's name and no such line (no frame draws that). A
              player with no character marching is shown the first group, which is not theirs: no such line either. */}
          {/* Campaign Rules beside the caller (sl-12; 81-1), once for the page: the rules are the campaign's, not a group's. */}
          {shown.map((n, i) => (
            <Fragment key={n}>{marchingOf(n, mine.length === 1, true, i === 0 ? <CampaignRulesButton /> : undefined)}</Fragment>
          ))}
          {marchers.length > 0 && <div className="players-page__across">{groupActions}</div>}
        </>
      }
    />
  );

  return (
    // The main column stays the first child, as in the loading and error returns above, so the lead (Scene's time part,
    // with an open Depart sheet) keeps its state when the groups arrive (nfg-depart-closes); the refusal sheet goes last.
    <div className={day ? 'groups-layout groups-layout--day' : 'groups-layout'} onClickCapture={refusal.heard}>
      <div className="groups-layout__main">
        {lead}
        <section className="groups" aria-label={day ? 'The day' : split ? 'The party, split into groups' : 'The party'}>
          {/* Piece E (TC1): a refresh that failed keeps the page as it was, with this row and Try again. */}
          {gm && refreshFailed && <RefreshFailedRow words={GROUPS_UNREAD} onRetry={() => setVersion((v) => v + 1)} />}
          {focusChips}
          {playersPage ? (
            playersPageOf()
          ) : (
            <>
              {shown.map((n) => (
                <div key={n} className="groups__group">
                  {controlsOf(n)}
                  {!day && viewOf(n)}
                </div>
              ))}
              {/* What we know (S4-4): the places shown and the maps revealed to this player, on this expedition. */}
              {expedition && !gm && <WhatWeKnow db={db} campaignId={campaign.id} asPlayer={readAs} storeUser={storeUser} />}
              {!day && groupActions}
            </>
          )}
        </section>
      </div>
      {day && (
        <div className="groups-layout__side">
          <section className="groups" aria-label="The place and the marching order">
            {shown.map((n) => (
              <div key={n} className="groups__group">
                {viewOf(n)}
              </div>
            ))}
            {groupActions}
          </section>
        </div>
      )}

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
    <Dialog label="Split the party" onClose={onClose}>
      <p className="groups__note">
        {gm ? 'Pick a group for anyone.' : 'Pick a group for your characters.'} Everyone shares one clock; each group has its own marching order. A
        character's hirelings go with them.
      </p>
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
      <button type="button" className="button-secondary" onClick={onClose}>
        Done
      </button>
    </Dialog>
  );
}

/** Whether a player's place line shows anything (PlaceLine shows nothing before the first piece or the picture). */
const placeLineShows = (place: ScenePlace | undefined): boolean => !!place && (place.pieces.length > 0 || place.pictureAssetId !== null);
