// The GM's Scene on the campaign store (ST3a, #1200; docs/specs/speed-table.md, ST3): public.scene_for_gm read once,
// under the GM's own rights, with the campaign's tick. Its rows are turned by the same pure readers the Scene's own
// reads use (one copy of each), once per answer. The screen reads it through `useGmScene` (src/app/useCampaignStore.ts).
//
// #1200 moved the band and the clock: the scene (loadScene), the town switches (loadTownSwitches) and the clock-moved
// facts (clockHasMoved). #1202 moves the card, the checks and the encounter (`card`). #1203 moves the place, the travel,
// the rest and the camp (`place`), with the status book's and the weather's campaign reads. The answer's parts are also
// kept as sent (`parts`).
// Outside the store, each on its own path (pa-9): the campaign's settings and the setting rules.
import type { Db } from '../../core/supabase.ts';
import { toRequest, type Request } from '../requests/requests.ts';
import { isTownRequest } from '../requests/townRequestKinds.ts';
import { waitingShopAsks, type ShopAskNotice } from '../requests/townOrders.ts';
import { waitingServiceAsks, type ServiceAskNotice } from '../requests/townServiceAsks.ts';
import { waitingSaleAsks, type SaleAskNotice } from '../requests/townSell.ts';
import type { TimeUnits } from './clock.ts';
import { encounterCardsOf, metCardsOf, type EncounterCard, type MetCard } from './encounterPlay.ts';
import type { MoveOnFrom } from './wayStates.ts';
import { groupPlacesOf, readMeeting, toPlace, type GroupPlace, type Place } from './placePlay.ts';
import { toRuleSwitch, type RuleSwitch } from './placeRules.ts';
import { readScene, type SceneState, type StartPlace } from './play.ts';
import { rechargeItemsOf, type RechargeItem } from './recharging.ts';
import { toCheckReveal, type CheckReveal } from './reminderPlay.ts';
import { playersTimeOf, type PlayersTime } from './sceneForPlayers.ts';
import { toStatusSecret, type StatusSecret } from './statusPlay.ts';
import { toTablePin, type TablePin } from './tablePins.ts';
import type { TownSwitches } from './townSwitches.ts';
import { readGmArrival, type GmArrival } from './townArrival.ts';
import { readWhereabouts, type Whereabouts } from './townWhere.ts';
import { readTownRolls, type TownRoll } from './townChecks.ts';
import { trapStatesOf, type TrapStates } from './trapState.ts';
import { weatherPeopleOf } from './weatherPlay.ts';

/** clockHasMoved's two database facts: an expedition started and not undone; a move of the clock not undone. */
export interface ClockMoves {
  expedition: boolean;
  move: boolean;
}

/** The GM's Scene as the store holds it. */
export interface GmScene {
  /** loadScene: the clock, the running session, the expedition under way, the campaign's mode. */
  scene: SceneState;
  /** loadTownSwitches: the campaign's two town switches. */
  switches: TownSwitches;
  /** clockHasMoved's database facts. */
  clockMoves: ClockMoves;
  /** The card, the checks and the encounter (ST3b, #1202). */
  card: GmCard;
  /** The place, the travel, the rest and the camp (ST3c, #1203). */
  place: GmPlace;
  /** What the page of a town reads (#2246). Null: an answer from before the read had it, kept on the device. */
  town: GmTown | null;
  /** Every part as sent. */
  parts: Record<string, unknown>;
}

/**
 * The place, the travel, the rest and the camp (ST3c, #1203), each turned as its own loader turns its rows, once per
 * answer. The parts both Scenes read are turned as the players' read turns them (`time`).
 */
export interface GmPlace {
  /**
   * The parts the players' read shares (loadReminders, loadPartyLights, loadGroupMembers, loadMarchers, loadRests, the
   * camps, loadTravelGroups, the weather, the statuses, the casters' party and names). Null when the answer has none.
   * Its travel rows carry no GM part (travel_group_secrets): the Scene's step reads only each row's group, day and forced.
   */
  time: PlayersTime | null;
  /** The expedition the answer read as under way (null: none), which the parts below that need one belong to. */
  trip: string | null;
  /** Where the expedition under way started; null when none was given or none is under way. */
  startPlace: StartPlace | null;
  /**
   * loadGroupPlaces for the newest expedition, under way or ended (then loadLastPlaces): each group's place, its notes
   * and its pieces with their eyes (#2300). Null: an answer from before the read had them, kept on the device.
   */
  groupPlaces: Map<number, GroupPlace> | null;
  /** loadMeeting: which groups share a place (#2300). Null as `groupPlaces`. */
  meeting: Map<number, number> | null;
  /** loadRecentPlaceRows: the places named or picked before, newest first, eight. */
  recentRows: Place[];
  /** loadRegionNow: the region of the first group's place in the newest expedition; null when none is known. */
  regionNow: string | null;
  /** loadMoveOn's campaign rows (its pack reads stay its own, pa-9). */
  moveOnFrom: MoveOnFrom;
  /** loadRecharging. */
  recharging: RechargeItem[];
  /** useStatusBook's loadStatusSecrets, by status. */
  statusSecrets: Map<string, StatusSecret>;
  /** useWeather's loadWeatherPeople, by user id. */
  weatherPeople: Map<string, { name: string; gm: boolean }>;
  /** loadWhoWent's rows: the characters who went on the newest expedition (the summary picks them by its snapshot). */
  whoWent: Record<string, unknown>[];
  /** The campaign's traps that are not armed (M12, #1796): read one with `trapStateOf`. */
  trapStates: TrapStates;
}

/**
 * The `town` part: one key for each subject (private.gm_scene_part_town). Its shops, orders and rooms are sent
 * empty until their tickets fill them; each is read here then. A shop itself is read when its pop-up opens.
 */
export interface GmTown {
  /** loadWhereabouts: where each character in a town is. */
  where: Map<string, Whereabouts>;
  /** The town each group's place is or stands in, by group: its place's id. A group in none is not in the map. */
  here: Map<number, string>;
  /** The arrival that waits for the GM's answer (#2252), the oldest one; null: none. */
  arrival: GmArrival | null;
  /** The rolls of the towns' encounter checks that stand (#2277), the newest first. */
  encounters: TownRoll[];
}

/** Where the first group stands in an expedition: its place's pack entry (readPlaceRulesNow's first two reads). */
export interface PlaceHere {
  expeditionId: string;
  /** Null when the group stands at no place, or at one that is not a pack's. */
  entry: { packId: string; entryId: string } | null;
}

/** The parts of the card, the checks and the encounter, each turned as its own loader turns its rows (ST3b, #1202). */
export interface GmCard {
  /** loadUndoneDismissals: every dismissal undone (the device keeps those it made). */
  undoneDismissals: string[];
  /** readPlaceRulesNow: where the first group of the newest expedition stands; null when there is none. */
  placeHere: PlaceHere | null;
  /** readPlaceRulesNow's loadRuleSwitches: the GM's switches, newest first. */
  ruleSwitches: RuleSwitch[];
  /** loadRequests: the requests, newest first. */
  requests: Request[];
  /** What players ask for at a town's shop, waiting for an answer (#2261), the first asked first. */
  shopAsks: ShopAskNotice[];
  /** What players ask a town's shop to buy, waiting for a price (#2263), the first asked first. */
  saleAsks: SaleAskNotice[];
  /** The services that players ask for, waiting for a price (#2680), the first asked first. */
  serviceAsks: ServiceAskNotice[];
  /** loadTablePins: the tables pinned now. */
  tablePins: TablePin[];
  /** loadWaitingEncounters: the hits' cards waiting on the expedition under way, newest first. */
  waiting: EncounterCard[];
  /** loadMetEncounters: the cards made at a place waiting on it, newest first. */
  met: MetCard[];
  /** loadCheckReveals: the reveals that stand, newest first. */
  checkReveals: CheckReveal[];
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const rowsOf = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isObject) : []);

/** The first group's place, as readPlaceRulesNow picks it: the visits ordered by group, each group's newest first. */
function placeHereOf(visits: readonly Record<string, unknown>[], places: readonly Record<string, unknown>[]): PlaceHere | null {
  const first = [...visits].sort((a, b) => Number(a.group_number) - Number(b.group_number) || String(b.created_at).localeCompare(String(a.created_at)))[0];
  if (!first || typeof first.expedition_id !== 'string') return null;
  const place = typeof first.place_id === 'string' ? places.find((p) => p.id === first.place_id) : undefined;
  const entry = place && place.pack_id && place.pack_entry_id ? { packId: String(place.pack_id), entryId: String(place.pack_entry_id) } : null;
  return { expeditionId: first.expedition_id, entry };
}

/** The region of the first group's place, as loadRegionNow reads it: the visits ordered by group, each group's newest first. */
function regionOf(visits: readonly Record<string, unknown>[], places: readonly Record<string, unknown>[]): string | null {
  const first = visits[0];
  if (!first || typeof first.place_id !== 'string') return null;
  const region = places.find((p) => p.id === first.place_id)?.region_id;
  return typeof region === 'string' && region ? region : null;
}

/** The place's, the travel's, the rest's and the camp's parts of the answer, turned once per answer. Pure. */
export function gmPlaceOf(parts: Record<string, unknown>, campaign: Record<string, unknown>): GmPlace {
  const time = playersTimeOf(parts, campaign);
  const visits = rowsOf(parts.group_places);
  const places = rowsOf(parts.places_here);
  const start = isObject(parts.start_place) ? parts.start_place : null;
  return {
    time,
    trip: time?.scene.expedition?.id ?? null,
    startPlace: start ? { name: String(start.name), mode: String(start.mode) } : null,
    groupPlaces: [parts.place_notes, parts.place_pieces, parts.piece_shows].every(Array.isArray) ? groupPlacesOf({ visits, places, notes: rowsOf(parts.place_notes), pieces: rowsOf(parts.place_pieces), shows: rowsOf(parts.piece_shows) }) : null,
    meeting: Array.isArray(parts.groups_meeting) ? readMeeting(rowsOf(parts.groups_meeting) as { group_number: unknown; meets: unknown }[]) : null,
    recentRows: rowsOf(parts.recent_places).map((row) => toPlace(row, null)),
    regionNow: regionOf(visits, places),
    moveOnFrom: { visits, places, wayStates: rowsOf(parts.way_states) },
    recharging: rechargeItemsOf(rowsOf(parts.recharging)),
    statusSecrets: new Map(rowsOf(parts.status_secrets).map((r) => [String(r.id), toStatusSecret(r)])),
    weatherPeople: weatherPeopleOf(rowsOf(parts.weather_people) as { user_id: unknown; base_role: unknown; display_name: unknown }[]),
    whoWent: rowsOf(parts.who_went),
    trapStates: trapStatesOf(rowsOf(parts.trap_states)),
  };
}

/** The card's parts of the answer, turned once per answer. Pure. */
export function gmCardOf(parts: Record<string, unknown>): GmCard {
  const waitingRows = rowsOf(parts.waiting_encounters);
  return {
    undoneDismissals: Array.isArray(parts.undone_dismissals) ? parts.undone_dismissals.map(String) : [],
    placeHere: placeHereOf(rowsOf(parts.group_places), rowsOf(parts.places_here)),
    ruleSwitches: rowsOf(parts.rule_switches).map(toRuleSwitch),
    requests: rowsOf(parts.requests).filter((r) => !isTownRequest(r.kind)).map(toRequest),
    shopAsks: waitingShopAsks(rowsOf(parts.requests)),
    saleAsks: waitingSaleAsks(rowsOf(parts.requests)),
    serviceAsks: waitingServiceAsks(rowsOf(parts.requests)),
    tablePins: rowsOf(parts.table_pins).map(toTablePin),
    waiting: encounterCardsOf(waitingRows, rowsOf(parts.encounter_hits)),
    met: metCardsOf(waitingRows, rowsOf(parts.met_places)),
    checkReveals: rowsOf(parts.check_reveals).map(toCheckReveal),
  };
}

/** The answer of public.scene_for_gm turned into the GM's Scene. Pure. */
export function gmSceneOf(answer: { parts?: unknown; campaign?: unknown }): GmScene {
  const parts = isObject(answer.parts) ? answer.parts : {};
  const campaign = isObject(answer.campaign) ? answer.campaign : {};
  const time = isObject(parts.scene_time) ? parts.scene_time : {};
  const moves = isObject(parts.clock_moves) ? parts.clock_moves : {};
  return {
    scene: readScene({ clock: time.clock, session: time.session, expedition: time.expedition, campaign, latest: time.latest_session, lastTrip: time.last_expedition }),
    switches: { outDay: campaign.out_day === true, activeNight: campaign.active_night === true },
    clockMoves: { expedition: moves.expedition === true, move: moves.move === true },
    card: gmCardOf(parts),
    place: gmPlaceOf(parts, campaign),
    town: isObject(parts.town) ? { where: readWhereabouts(rowsOf(parts.town.where)), here: new Map(rowsOf(parts.town.here).map((row) => [Number(row.group_number), String(row.town_id)])), arrival: readGmArrival(parts.town.arrival), encounters: readTownRolls(parts.town.encounters) } : null,
    parts,
  };
}

/** clockHasMoved's answer from the slice's facts: past Day 1, an expedition started, or a move of the clock standing. Pure. */
export function clockMovedOf(seconds: number, units: TimeUnits, moves: ClockMoves): boolean {
  return seconds >= units.day! || moves.expedition || moves.move;
}

// public.scene_for_gm is not in src/core/database.types.ts until the main database push (`npm run db:types`): this one
// narrow cast goes then.
type GmSceneRpc = { rpc: (name: 'scene_for_gm', args: { campaign: string }) => PromiseLike<{ data: unknown; error: unknown }> };

/**
 * The store's read function for the GM's Scene (a StoreReader of src/core/campaignStore.ts, which a module may not
 * import, hard rule 6). Its refusal (anyone but the campaign's GM) is 'refused'; an error is no answer (null).
 */
export async function readSceneForGm(db: Db, campaignId: string): Promise<{ value: GmScene; tick: number; kept: unknown } | 'refused' | null> {
  const { data, error } = await (db as unknown as GmSceneRpc).rpc('scene_for_gm', { campaign: campaignId });
  if (error || !isObject(data)) return null;
  if (data.refused === true) return 'refused';
  // The device copy keeps the answer as sent, as the players' Scene does: a part this code reads in a new way is made
  // again from it, never shown as an older app finished it (#1987).
  return { value: gmSceneOf(data), tick: Number(data.tick ?? 0), kept: data };
}
/** The GM's Scene again from the device copy's answer (#1987). */
readSceneForGm.fromKept = (kept: unknown): GmScene | null => (isObject(kept) ? gmSceneOf(kept) : null);
