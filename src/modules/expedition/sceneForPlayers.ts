// The players' Scene on the campaign store (perf P2, #725; docs/specs/performance-store.md, The store and Moving the
// screens): public.scene_for_players read once for the Scene's parts, its rows turned into what the screen parts use
// by the same pure readers their own reads use (one copy of each), once per answer, so a part sees the same object
// until the next answer. The screens read it through `usePlayersScene` (src/app/useCampaignStore.ts).
//
// On the store: a player's own Scene. Not on it in this loop (⚑ 17): the GM's Scene and the GM's view as a player.
// Outside the store, each on its own path (pa-9, ⚑ 14): the scene's pictures (scene_pictures), the shared map's file and
// signed link, the setting rules and the campaign's setting columns (its settings).
//
// Perf P3a (#726) adds the time part's player path (`time`): the parts public.scene_for_players sends only to someone
// reading as themselves (its table reads are the reader's own rows; the GM reading as a player gets none of them).
//
// Perf P3b (#727) adds the readers every tab of a player mounts (`shared`, sent as the time part is) and the top row's
// heading (`heading`: the campaign's name and its sigil's id; the sigil's file stays outside, ⚑ 14). The stash toast
// reads only the log and stays outside (pa-9).
//
// Perf P3c (#733) adds the other readers on a player's tabs: the requests and the marching orders (in `shared`), the
// town's shown pieces (`townPieces`; its pictures stay outside, ⚑ 14).
//
// Perf P3d (#738) adds the Player screen's host (`host`, in `shared`: the reader's own characters as their rows, their
// alignments, the active character, the campaign's character fields and companies; src/app turns the rows into
// characters, as the core readers a module may not import do) and the status book's casters (`party` and `names`, in
// `time`). The "From your GM" line's hand-overs are the log and stay outside (pa-9).
//
// #2318 and #2336 add the two small reads that a change brings first (`first`, below; src/core/storeFirst.ts).
import type { GroupOf } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import { fieldDefinitionsOf, type FieldDefinition } from '../characters/fields.ts';
import { findsStoredOf, type FindsStored } from '../characters/findsSeen.ts';
import { nextPlayEvent, READ_SENT } from '../characters/playRead.ts';
import { readPlay, type CharacterPlay } from '../characters/playState.ts';
import { carriersOf, inventoryOf, type InventoryLine, type NamedCarrier } from '../inventory/inventory.ts';
import { toRequest, type Request } from '../requests/requests.ts';
import { charactersInPlayOf, toMessage, type Character, type Message } from '../messages/messages.ts';
import { readPlayerCalls, type CallSend } from '../library/callCards.ts';
import { readWaysOn, type WayOn } from '../library/waysOn.ts';
import type { CampEntry } from './camp.ts';
import { readCamps, type CampRow } from './campPlay.ts';
import { readPartyLights, toCharacterLight, type CharacterLight, type PartyLight } from './lightPlay.ts';
import { asShown, readShownMagicRows } from './magicItemRows.ts';
import { readMarchers, toMarchingOrder, type Marcher, type MarchingOrder } from './marchingPlay.ts';
import { readPlaceCards, readSharedKnowledge, type PlayersPlaceCard, type SharedKnowledge } from './placeKnowledge.ts';
import { readPlayersMaps, readStayersMaps, type PlayersMap } from './placeMap.ts';
import { readLastShownPlaces, readMeeting, readsAs, readScenePlaces, type ScenePlace } from './placePlay.ts';
import { readShownBookRows, type ShownBookPlace, type ShownBookRowSent } from './bookRowShows.ts';
import { readGroupSkies, readGroupWays, readVisitedPlaces, type GroupWays, type VisitedPlace } from './exploration.ts';
import { readPlayersCheck, readPlayersRules, type PlayersCheck, type PlayersRule } from './placeRules.ts';
import { readScene, wentCharacterOf, type SceneState, type WentCharacter } from './play.ts';
import { readTownsHere } from './playersTown.ts';
import { toReminder, type Reminder, type RevealedWords } from './reminderPlay.ts';
import { toCharacterRest, toCharacterStatus, type CharacterRest, type CharacterStatus } from './statusPlay.ts';
import { readSceneTownPieces, type SceneTownPiece } from './townParts.ts';
import { readSceneTowns, type SceneTown } from './townPlaces.ts';
import { playersTownOf, townRowsOf, townUnder, type PlayersTown } from './townForPlayers.ts';
import type { TownSwitches } from './townSwitches.ts';
import { trapAlertsOf, type TrapAlert } from './trapState.ts';
import { toGroupLost, toTravelGroup, type GroupLost, type TravelGroup } from './travelPlay.ts';
import { toWeatherRoll, type WeatherRoll } from './weatherPlay.ts';

/** The players' Scene as the store holds it: each part as its own read gives it. */
export interface PlayersScene {
  /** The reader's role in the campaign as the database read it (roles are otherwise read only at sign-in). */
  role: string;
  /** groups_meeting: each group with someone in it, and the lowest group sharing its place. */
  meeting: Map<number, number>;
  /** scene_pieces with known_places_campaign: each group's place and its shown pieces. No picture: see `withPictures`. */
  places: Map<number, ScenePlace>;
  /** scene_town: each group's town and its places shown. */
  towns: Map<number, SceneTown>;
  /** scene_town_here: the groups in a town shown to them. */
  townsHere: Set<number>;
  /** scene_town_pieces: the pieces shown of the places in town (perf P3c; their pictures are read outside, ⚑ 14). */
  townPieces: SceneTownPiece[];
  /** The town as the reader's own characters know it (#2247): who is where, the names, and the place each of theirs is at. */
  town: PlayersTown;
  /** loadVisitedPlaces: the places each of the reader's groups has visited, and those above them it may know (SB14, Browsing). */
  visited: VisitedPlace[];
  /** loadShownBookRows: the rows of each place's book text shown to the reader's groups (SB3), and those of a town (#2247). */
  bookRows: ShownBookPlace[];
  /** place_rules_for_players. */
  rules: PlayersRule[];
  /** place_card_for_players. */
  cards: Map<number, PlayersPlaceCard>;
  /** knowledge_for_players. */
  knowledge: SharedKnowledge[];
  /** map_for_players: the shared map's copy and title, by group (its file and link are read outside). */
  maps: Map<number, PlayersMap>;
  /** map_for_players too: the maps of the towns where the reader's characters stay while the party is away, by town (#2751). */
  stayersMaps: Map<string, PlayersMap>;
  /** campaign_ways_on; null: not read yet at the place that shows now (#2318). */
  ways: WayOn[] | null;
  /** The time part's player path (perf P3a); null when the answer has none (someone named: the GM's view as a player). */
  time: PlayersTime | null;
  /** The readers every tab of a player mounts (perf P3b); null when the answer has none (as `time`). */
  shared: PlayersShared | null;
  /** The top row's heading (perf P3b): the campaign's name and its sigil's id. */
  heading: { name: string; sigilAssetId: string | null };
}

/** The readers every tab of a player mounts (perf P3b, #727): each as its own read gives it (named for that read). */
export interface PlayersShared {
  /** loadMessages. */
  messages: Message[];
  /** loadCharactersInPlay. */
  characters: Character[];
  /** loadCharacterPlay, by character (a character with no row reads as `readPlay(null)`). */
  play: Map<string, CharacterPlay>;
  /** loadInventoryAsShown; null as it is when loadInventory's stash read refuses. */
  inventory: { lines: InventoryLine[]; stashId: string | null } | null;
  /** loadCarriers. */
  carriers: NamedCarrier[];
  /** loadLights: the campaign's lights (the time part's own read of them, unnamed: a character's light and the dark). */
  lights: CharacterLight[];
  /** loadFindsRead's reads besides the log, for one character. */
  finds: (characterId: string) => FindsStored;
  /** loadRequests (perf P3c): the newest 200, newest first; each reader picks its own as its read filtered them. */
  requests: Request[];
  /** loadMarchingOrders (perf P3c): each group's marching order, by group. */
  marchingOrders: MarchingOrder[];
  /** The Player screen's host (perf P3d): loadMyCharacters', loadFieldDefinitions' and loadCompanies' reads. */
  host: PlayersHost;
}

/**
 * The Player screen's host's reads (perf P3d, #738), as rows where the reader that turns them is a core file a module
 * may not import (hard rule 6): src/app turns them, by the same pure readers the reads use.
 */
export interface PlayersHost {
  /** loadMyCharacters' actors: the reader's own characters, every status, as read (myCharactersOf turns them). */
  characters: Record<string, unknown>[];
  /** loadMyCharacters' member row: the reader's active character, or null. */
  activeId: string | null;
  /** The group the reader watches since their only character died (ssc-1; #2685), from the same row; null for nobody's. */
  watches: number | null;
  /** loadMyCharacters' alignments: those of the reader's own characters they may see, by character. */
  alignments: Map<string, string>;
  /** loadFieldDefinitions. */
  fields: FieldDefinition[];
  /** loadCompanies' rows (companiesOf turns them). */
  companies: { id: string; name: string }[];
}

/** The time part's player path (perf P3a): each as its own read gives it (named for that read). */
export interface PlayersTime {
  /** loadScene: the clock, the running session, the expedition under way, the campaign's mode. */
  scene: SceneState;
  /** loadTownSwitches: the campaign's two town switches. */
  switches: TownSwitches;
  /** loadReminders. */
  reminders: Reminder[];
  /** loadPartyLights: the lit lights, named. */
  lights: PartyLight[];
  /** loadPartyLightRows: every light row as stored (the GM's marching order); absent where a reader made none. */
  lightRows?: CharacterLight[];
  /** loadGroupMembers. */
  members: GroupOf;
  /** loadMarchers. */
  marchers: Marcher[];
  /** The group the reader only watches, as the host has it (#2685); absent while the answer has not said, and on the GM's Scene. */
  watches?: number | null;
  /** loadRests. */
  rests: CharacterRest[];
  /** The expedition's camps, each with its entries (`openCamps` and `campsOn` pick from them). */
  camps: { camp: CampRow; entries: CampEntry[] }[];
  /** loadTravelGroups: the expedition's travel rows by group (a player's device gets no secret part). */
  travel: Map<number, TravelGroup>;
  /** loadLost: the groups lost and not yet found, by group. */
  lost: Map<number, GroupLost>;
  /** The expedition's weather, each step's (loadWeather picks one step's). */
  weather: WeatherRoll[];
  /** loadLoadTiers: each character's load tier, by actor id. */
  loads: Map<string, string>;
  /** loadStatuses: the statuses on now, oldest first. */
  statuses: CharacterStatus[];
  /** loadPlayersCheck. */
  checks: PlayersCheck[];
  /** loadGroupWays: each of the reader's groups' way of exploring (the GM's Scene: every group's); absent where a reader made none. */
  exploring?: GroupWays;
  /** loadGroupSkies: the same, as the weather goes by it (#2438). */
  skies?: GroupWays;
  /** loadLastShownPlaces: the last place shown to each group, from known_places_campaign. */
  lastShown: Map<number, string>;
  /** loadRevealedWords. */
  revealed: RevealedWords[];
  /** loadPlayerCalls. */
  calls: { sends: CallSend[]; seen: Map<string, string> };
  /** The reader's own trap alerts, the newest first (#1697). */
  trapAlerts: TrapAlert[];
  /** loadParty, as the status book's casters read it (perf P3d): the approved, active characters, oldest first. */
  party: WentCharacter[];
  /** loadActorNames, as the status book's casters read it (perf P3d): every actor the reader sees, by id. */
  names: Map<string, string>;
}

type Rows = Record<string, unknown>[];
const rowsOf = (parts: Record<string, unknown>, name: string): Rows => (Array.isArray(parts[name]) ? (parts[name] as Rows) : []);
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const byGroup = <T>(rows: Rows, read: (row: Record<string, unknown>) => T) => new Map(rows.map((row) => [Number(row.group_number ?? 1), read(row)]));

/** The group the reader only watches, from their member row (#2685); null for who watches none. */
function watchesOf(parts: Record<string, unknown>): number | null {
  const watches = rowsOf(parts, 'my_member')[0]?.watches;
  return typeof watches === 'number' ? watches : null;
}

/** The time part's player path from the answer's parts, or null when it has none (perf P3a). Pure. */
export function playersTimeOf(parts: Record<string, unknown>, campaign: Record<string, unknown>): PlayersTime | null {
  const time = parts.scene_time;
  if (!isObject(time)) return null;
  const rows = (name: string) => rowsOf(parts, name);
  // The light rows read once: the lit lights are made from them, and the GM's marching order reads them whole (GP5; review
  // of PR 1405, finding 10).
  const lightRows = rows('character_lights').map(toCharacterLight);
  return {
    scene: readScene({ clock: time.clock, session: time.session, expedition: time.expedition, campaign, latest: time.latest_session, lastTrip: time.last_expedition }),
    switches: { outDay: campaign.out_day === true, activeNight: campaign.active_night === true },
    reminders: rows('reminders').map(toReminder),
    lights: readPartyLights(lightRows, rows('actor_names') as { id: string; name: string }[]),
    lightRows,
    members: new Map(rows('party_group_members').map((m) => [String(m.actor_id), Number(m.group_number)])),
    marchers: readMarchers(rows('marchers')),
    ...(Array.isArray(parts.my_member) ? { watches: watchesOf(parts) } : {}),
    rests: rows('character_rests').map(toCharacterRest),
    camps: readCamps(rows('camps'), rows('camp_entries')),
    travel: byGroup(rows('travel_groups'), (row) => toTravelGroup(row)),
    lost: byGroup(rows('group_lost'), toGroupLost),
    weather: rows('weather_rolls').map(toWeatherRoll),
    loads: new Map(rows('carrier_loads').map((l) => [String(l.actor_id), String(l.tier)])),
    statuses: rows('character_statuses').map(toCharacterStatus),
    checks: readPlayersCheck(rows('encounter_check_for_players')),
    exploring: readGroupWays(rows('group_exploration')),
    skies: readGroupSkies(rows('group_exploration')),
    lastShown: readLastShownPlaces(rows('known_places_campaign')),
    revealed: rows('revealed_words').map((row) => ({ id: String(row.id), words: String(row.words ?? ''), shownAt: String(row.shown_at ?? '') })),
    calls: readPlayerCalls(rows('hook_sends') as unknown as Parameters<typeof readPlayerCalls>[0], rows('calls_seen') as { send_id: string; seen_at: string }[], rows('actor_names') as { id: string; name: string }[]),
    trapAlerts: trapAlertsOf(rows('trap_alerts')),
    party: rows('party').map(wentCharacterOf),
    names: new Map(rows('actor_names').map((r) => [String(r.id), String(r.name ?? '')])),
  };
}

/** The shared readers' parts from the answer, or null when it has none (perf P3b). Pure. */
function playersSharedOf(parts: Record<string, unknown>, campaignId: string, sent?: number): PlayersShared | null {
  if (!Array.isArray(parts.messages)) return null;
  const rows = (name: string) => rowsOf(parts, name);
  const actors = rows('actors');
  // The actors' part sends no portrait; the marchers' part, of the same answer, does (every approved character and hireling).
  const portraits = new Map(rows('marchers').map((row) => [row.id, typeof row.portrait_asset_id === 'string' ? row.portrait_asset_id : null]));
  const inventory = inventoryOf(rows('inventory_lines'), rows('stashes'), rows('item_truths') as { line_id: unknown; name: unknown; body: unknown }[]);
  // What this player was shown of each magic item, laid over the lines once (#1953): every tab, the finds card and the
  // toasts say the same name, and an eye the GM taps reaches them with the next answer.
  const shown = readShownMagicRows(rows('magic_rows_shown') as { line_id: unknown; name: unknown; properties: unknown }[]);
  return {
    messages: rows('messages').map(toMessage),
    characters: charactersInPlayOf(actors),
    play: new Map(rows('character_play').map((row) => [String(row.actor_id), { ...readPlay(row), [READ_SENT]: sent }])),
    inventory: inventory && { ...inventory, lines: asShown(inventory.lines, shown) },
    lights: rows('character_lights').map(toCharacterLight),
    carriers: carriersOf(campaignId, (actors as { id: string; name: string; owner_user_id: string | null; status?: string; approval?: string; kind?: string }[]).map((row) => ({ ...row, portrait_asset_id: portraits.get(row.id) ?? null })), rows('stashes') as { id: string; name: string }[]),
    finds: (characterId) => findsStoredOf(characterId, { actors, findsSeen: rows('finds_seen'), members: rows('members') as { user_id: unknown; base_role: unknown }[], purses: rows('purses') }),
    requests: rows('requests').map(toRequest),
    marchingOrders: rows('marching_orders').map(toMarchingOrder).sort((a, b) => a.group - b.group),
    host: {
      characters: rows('my_characters'),
      activeId: typeof rows('my_member')[0]?.active_actor_id === 'string' ? String(rows('my_member')[0]!.active_actor_id) : null,
      watches: watchesOf(parts),
      alignments: new Map(rows('my_alignments').map((row) => [String(row.actor_id), String(row.alignment)])),
      fields: fieldDefinitionsOf(rows('field_definitions') as unknown as Parameters<typeof fieldDefinitionsOf>[0]),
      companies: rows('companies') as { id: string; name: string }[],
    },
  };
}

/**
 * The group a player watches (ssc-1; #2685): null while a character of theirs is in play, undefined while the store has
 * not said. A character in play is in the small first read too, so only who has none waits for the whole one. Pure.
 */
export function watchedGroupOf(marchers: readonly { ownerUserId: string | null }[] | undefined, host: { watches?: number | null } | undefined, userId: string): number | null | undefined {
  if (marchers?.some((m) => m.ownerUserId === userId)) return null;
  return host?.watches;
}

/** The answer of public.scene_for_players turned into the Scene's parts; `sent`: when it was asked for (`READ_SENT`). Pure. */
export function playersSceneOf(answer: { role?: unknown; parts?: unknown; campaign?: unknown }, campaignId = '', sent?: number): PlayersScene {
  const parts = (answer.parts && typeof answer.parts === 'object' ? answer.parts : {}) as Record<string, unknown>;
  const rows = (name: string) => rowsOf(parts, name);
  const campaign = isObject(answer.campaign) ? answer.campaign : {};
  return {
    time: playersTimeOf(parts, campaign),
    shared: playersSharedOf(parts, campaignId, sent),
    heading: { name: String(campaign.name ?? ''), sigilAssetId: typeof campaign.sigil_asset_id === 'string' ? campaign.sigil_asset_id : null },
    role: String(answer.role ?? ''),
    meeting: readMeeting(rows('groups_meeting') as { group_number: unknown; meets: unknown }[]),
    places: readScenePlaces(rows('scene_pieces'), new Map(), rows('known_places_campaign') as { piece_id: unknown; place_id: unknown }[]),
    towns: readSceneTowns(rows('scene_town')),
    townsHere: readTownsHere(rows('scene_town_here') as { group_number: unknown }[]),
    townPieces: readSceneTownPieces(rows('scene_town_pieces')),
    town: playersTownOf(parts.town, parts.town_known),
    visited: readVisitedPlaces(rows('visited_place_names')),
    // The answer is JSON, typed as the columns public.scene_place_rows says; the reader checks the words themselves. The
    // town's own parts hold the rows of the places where the reader's characters are or were on their own (#2247).
    bookRows: readShownBookRows([...rows('scene_place_rows'), ...townRowsOf(parts.town, parts.town_known)] as unknown as ShownBookRowSent[]),
    rules: readPlayersRules(rows('place_rules_for_players')),
    cards: readPlaceCards(rows('place_card_for_players')),
    knowledge: readSharedKnowledge(rows('knowledge_for_players')),
    maps: readPlayersMaps(rows('map_for_players') as unknown as Parameters<typeof readPlayersMaps>[0]),
    stayersMaps: readStayersMaps(rows('map_for_players') as unknown as Parameters<typeof readStayersMaps>[0]),
    ways: parts.campaign_ways_on === null ? null : readWaysOn(rows('campaign_ways_on') as unknown as Parameters<typeof readWaysOn>[0]),
  };
}

/**
 * The store's read function for the players' Scene (a StoreReader of src/core/campaignStore.ts, which a module may not
 * import, hard rule 6): as the reader, nobody named. Its refusal (⚑ 6) is 'refused'; an error is no answer (null).
 */
export async function readSceneForPlayers(db: Db, campaignId: string): Promise<{ value: PlayersScene; tick: number; kept: unknown } | 'refused' | null> {
  const sent = nextPlayEvent();
  const { data, error } = await db.rpc('scene_for_players', { campaign: campaignId });
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) return null;
  const answer = data as Record<string, unknown>;
  if (answer.refused === true) return 'refused';
  // The device copy keeps the answer as sent (DC2, #886): the value holds functions, which IndexedDB can't keep.
  return { value: playersSceneOf(answer, campaignId, sent), tick: Number(answer.tick ?? 0), kept: answer };
}
/** The same answer for the GM, as this player reads it (none named: his own characters'); null when it can't be read (#2248). */
export async function loadSceneAsPlayer(db: Db, campaignId: string, asPlayer?: string): Promise<PlayersScene | null> {
  const { data, error } = await db.rpc('scene_for_players', readsAs(campaignId, asPlayer));
  return error || !isObject(data) || data.refused === true ? null : playersSceneOf(data, campaignId);
}

/** The players' Scene again from the device copy's answer (DC2, #886). */
readSceneForPlayers.fromKept = (kept: unknown, campaignId: string): PlayersScene | null =>
  kept && typeof kept === 'object' && !Array.isArray(kept) ? playersSceneOf(kept as Record<string, unknown>, campaignId) : null;

/** A small read's answer as the store takes it (src/core/storeFirst.ts), with when it was asked for (`READ_SENT`). */
interface SmallScene {
  tick: number;
  placeAt: number | null;
  restAt: number | null;
  sent: { answer: Record<string, unknown>; at: number };
}
async function readSmall(db: Db, name: 'scene_now_for_players' | 'scene_ways_for_players', campaignId: string): Promise<SmallScene | 'refused' | null> {
  const at = nextPlayEvent();
  const { data, error } = await db.rpc(name, { campaign: campaignId });
  if (error || !isObject(data)) return null;
  if (data.refused === true) return 'refused';
  const told = (value: unknown) => (typeof value === 'number' ? value : null);
  return { tick: Number(data.tick ?? 0), placeAt: told(data.place_at), restAt: told(data.rest_at), sent: { answer: data, at } };
}

/** The parts that say where the reader's groups are and what is shown there: while they stand, so do the ways on. */
const WHERE = ['place_card_for_players', 'known_places_campaign', 'scene_pieces', 'scene_place_rows', 'party_group_members'] as const;
const partsOf = (answer: unknown): Record<string, unknown> => (isObject(answer) && isObject(answer.parts) ? answer.parts : {});

/**
 * The whole answer with a newer small one over it, and `moved`'s parts where they were read (#2318, #2336). Without them
 * the ways on are not read yet (null) when the place changed or what is shown there did: the ways of the old place never
 * stand under the new one, and a way taken back is gone. What is kept of the town stands only while it is still the reader's
 * to read (`townUnder`, #2247). Pure.
 */
function sceneOver(whole: unknown, now: unknown, moved: { sent: unknown } | null, placeChanged: boolean, campaignId: string) {
  const { answer, at } = now as SmallScene['sent'];
  const [before, small] = [partsOf(whole), partsOf(answer)];
  const elsewhere = placeChanged || WHERE.some((part) => JSON.stringify(before[part]) !== JSON.stringify(small[part]));
  const town = townUnder(before, small, placeChanged);
  const ways = moved ? partsOf((moved.sent as SmallScene['sent']).answer) : { ...(elsewhere ? { campaign_ways_on: null } : {}), ...town };
  const kept = { ...(isObject(whole) ? whole : {}), tick: answer.tick, role: answer.role, campaign: answer.campaign, parts: { ...before, ...small, ...ways } };
  return { value: playersSceneOf(kept, campaignId, at), kept, lacks: (elsewhere || town !== null) && !moved };
}
/**
 * The pieces made of the small read's parts alone that a screen reads something beside: the time (the campaign's settings
 * and the pictures: PartyGroups.tsx, MarchingOrder.tsx), the lights (the settings: LightSection.tsx) and the finds' reader
 * (the log's lines: packFinds.ts). A new piece like them, of those parts alone, goes here too.
 */
function keepSmall(shown: PlayersScene, value: PlayersScene): void {
  value.time = shown.time;
  if (shown.shared && value.shared) [value.shared.finds, value.shared.lights] = [shown.shared.finds, shown.shared.lights];
}

/** What a change brings first to a player's Scene (public.scene_now_for_players, public.scene_ways_for_players). */
readSceneForPlayers.first = {
  now: (db: Db, campaignId: string) => readSmall(db, 'scene_now_for_players', campaignId),
  moved: (db: Db, campaignId: string) => readSmall(db, 'scene_ways_for_players', campaignId),
  over: sceneOver,
  keep: keepSmall,
};

/** The scene's places with their pictures, read outside the store (pa-9). Pure. */
export function withPictures(places: ReadonlyMap<number, ScenePlace>, pictures: ReadonlyMap<number, string>): Map<number, ScenePlace> {
  return new Map([...places].map(([group, place]) => [group, { ...place, pictureAssetId: pictures.get(group) ?? null }]));
}
