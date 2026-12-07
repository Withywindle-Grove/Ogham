// The players' Scene on the campaign store (perf P2, #725; docs/specs/performance-store.md, The store and Moving the
// screens): public.scene_for_players read once for the Scene's parts, its rows turned into what the screen parts use
// by the same pure readers their own reads use (one copy of each), once per answer, so a part sees the same object
// until the next answer. The screens read it through `usePlayersScene` (src/app/useCampaignStore.ts).
//
// On the store: a player's own Scene. Not on it in this loop (⚑ 17): the GM's Scene and the GM's view as a player.
// Outside the store, each on its own path (pa-9, ⚑ 14): the scene's pictures (scene_pictures), the shared map's file and
// signed link, and the setting rules.
import type { Db } from '../../core/supabase.ts';
import { readWaysOn, type WayOn } from '../library/waysOn.ts';
import { readPlaceCards, readSharedKnowledge, type PlayersPlaceCard, type SharedKnowledge } from './placeKnowledge.ts';
import { readPlayersMaps, type PlayersMap } from './placeMap.ts';
import { readMeeting, readScenePlaces, type ScenePlace } from './placePlay.ts';
import { readPlayersRules, type PlayersRule } from './placeRules.ts';
import { readTownsHere } from './playersTown.ts';
import { readSceneTowns, type SceneTown } from './townPlaces.ts';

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
  /** place_rules_for_players. */
  rules: PlayersRule[];
  /** place_card_for_players. */
  cards: Map<number, PlayersPlaceCard>;
  /** knowledge_for_players. */
  knowledge: SharedKnowledge[];
  /** map_for_players: the shared map's copy and title, by group (its file and link are read outside). */
  maps: Map<number, PlayersMap>;
  /** campaign_ways_on. */
  ways: WayOn[];
}

type Rows = Record<string, unknown>[];
const rowsOf = (parts: Record<string, unknown>, name: string): Rows => (Array.isArray(parts[name]) ? (parts[name] as Rows) : []);

/** The answer of public.scene_for_players turned into the Scene's parts. Pure. */
export function playersSceneOf(answer: { role?: unknown; parts?: unknown }): PlayersScene {
  const parts = (answer.parts && typeof answer.parts === 'object' ? answer.parts : {}) as Record<string, unknown>;
  const rows = (name: string) => rowsOf(parts, name);
  return {
    role: String(answer.role ?? ''),
    meeting: readMeeting(rows('groups_meeting') as { group_number: unknown; meets: unknown }[]),
    places: readScenePlaces(rows('scene_pieces'), new Map(), rows('known_places_campaign') as { piece_id: unknown; place_id: unknown }[]),
    towns: readSceneTowns(rows('scene_town')),
    townsHere: readTownsHere(rows('scene_town_here') as { group_number: unknown }[]),
    rules: readPlayersRules(rows('place_rules_for_players')),
    cards: readPlaceCards(rows('place_card_for_players')),
    knowledge: readSharedKnowledge(rows('knowledge_for_players')),
    maps: readPlayersMaps(rows('map_for_players') as { group_number: unknown; asset_id: unknown; title?: unknown }[]),
    ways: readWaysOn(rows('campaign_ways_on') as unknown as Parameters<typeof readWaysOn>[0]),
  };
}

/**
 * The store's read function for the players' Scene (a StoreReader of src/core/campaignStore.ts, which a module may not
 * import, hard rule 6): as the reader, nobody named. Its refusal (⚑ 6) is 'refused'; an error is no answer (null).
 */
export async function readSceneForPlayers(db: Db, campaignId: string): Promise<{ value: PlayersScene; tick: number } | 'refused' | null> {
  const { data, error } = await db.rpc('scene_for_players', { campaign: campaignId });
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) return null;
  const answer = data as Record<string, unknown>;
  if (answer.refused === true) return 'refused';
  return { value: playersSceneOf(answer), tick: Number(answer.tick ?? 0) };
}

/** The scene's places with their pictures, read outside the store (pa-9). Pure. */
export function withPictures(places: ReadonlyMap<number, ScenePlace>, pictures: ReadonlyMap<number, string>): Map<number, ScenePlace> {
  return new Map([...places].map(([group, place]) => [group, { ...place, pictureAssetId: pictures.get(group) ?? null }]));
}
