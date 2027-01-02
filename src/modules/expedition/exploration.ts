// The GM's way of exploring for a place, and what the database says of each group's (M4 of the Scene build, #1663;
// docs/specs/scene-build.md, SB1; scn-2, scn-12; …_m4_1663_region_switches_and_way.sql). Data and logic only: the ⋯ menu's
// Exploration row and Start's come with their own tickets. The rule itself is `wayOfExploring`; the database works it out
// for the players, whose devices read neither a place's marks nor the GM's choices.
import { defineCommand, failed, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { chooseWaySentence, markOutdoorsSentence } from './placeLog.ts';
import { readsAs } from './placePlay.ts';
import { skyWay, wayInTheOpen, WAYS_OF_EXPLORING, wayOfExploring, type ExploredPlace, type WayOfExploring } from './wayOfExploring.ts';

/** The second half of a change from Point to point was refused: the place has its way, the expedition its old method. */
export const METHOD_NOT_CHANGED = 'The way is kept for this place, but the expedition still plays point to point. Pick the way again.';

/** The id of a place's row of choices; a null row comes back as one with every column null. */
function rowId({ data, error }: { data: unknown; error: Parameters<typeof fromError>[0] | null }): CommandResult<string | null> {
  if (error) return fromError(error);
  const id = (data as { id?: unknown } | null)?.id;
  return ok(typeof id === 'string' ? id : null);
}

/** The choice's row, as the database answers it: null where the place had none and the GM picked the pack's own way. */
export async function chooseWayInRequest(db: Db, placeId: string, way: WayOfExploring): Promise<CommandResult<string | null>> {
  return rowId(await db.rpc('choose_exploration', { place: placeId, way }));
}

/**
 * The GM's way of exploring for one of the campaign's places and the places inside it (scn-12). The database keeps
 * whether a pack's mark covered the place then; to pick the pack's own way ends the choice. At once, logged, with Undo.
 * `method` (#2296): the expedition's method changes with it, from Point to point, in the same request: one line, one Undo.
 */
export const chooseExploration = defineCommand({
  name: 'exploration.choose',
  describe: chooseWaySentence,
  // The first choice of a place makes its row; Undo marks it undone; the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { place: { id: string; campaignId: string }; way: WayOfExploring; method?: { expeditionId: string; mode: string } }) => input.place,
  allowed: (user, place) => isGm(user, place.campaignId),
  wrote: ({ method }, choiceId: string | null) => (choiceId ? { table: 'exploration_choices', id: choiceId } : method ? { table: 'expeditions', id: method.expeditionId } : null),
  run: async (db, _user, { place, way, method }) => {
    const chosen = await chooseWayInRequest(db, place.id, way);
    if (!chosen.ok || !method) return chosen;
    const changed = await db.rpc('change_expedition_method', { expedition: method.expeditionId, mode_id: method.mode });
    return changed.error ? failed(METHOD_NOT_CHANGED) : chosen;
  },
});

/**
 * The GM's mark on one of the campaign's places, and with it the places inside: outdoors or indoors (#2432; tsr-24). It
 * goes before the pack's mark on the same place, and an Update keeps it. The answer the place has without it ends the
 * mark. At once, logged, with Undo.
 */
export const markOutdoors = defineCommand({
  name: 'exploration.outdoors',
  describe: markOutdoorsSentence,
  // The first choice of a place makes its row, as `chooseExploration` does.
  undo: ['making'],
  target: (input: { place: { id: string; campaignId: string }; outdoors: boolean }) => input.place,
  allowed: (user, place) => isGm(user, place.campaignId),
  wrote: (_input, choiceId: string | null) => (choiceId ? { table: 'exploration_choices', id: choiceId } : null),
  run: async (db, _user, { place, outdoors }) => rowId(await db.rpc('mark_outdoors', { place: place.id, outdoors })),
});

export const EXPLORATION_COMMANDS = [chooseExploration, markOutdoors] as const;

/** Each group that stands at a place, with its way of exploring; null where the expedition's method says it (`known`). */
export type GroupWays = ReadonlyMap<number, WayOfExploring | null>;

/** The rows of public.group_exploration, by group, the lowest first. Pure. */
export function readGroupWays(rows: readonly Record<string, unknown>[]): GroupWays {
  return new Map(rows.map((r) => [Number(r.group_number), WAYS_OF_EXPLORING.find((way) => way === r.way) ?? null]));
}

/**
 * The same rows, each group's way as the weather goes by it (`skyWay`; #2438). A row with no `outdoors`, from
 * before the column, gives its way. A place with no way of its own takes the GM's mark alone (#2432); null: the method
 * says it. Pure.
 */
export function readGroupSkies(rows: readonly Record<string, unknown>[]): GroupWays {
  const outdoors = new Map(rows.map((r) => [Number(r.group_number), typeof r.outdoors === 'boolean' ? r.outdoors : null]));
  return new Map([...readGroupWays(rows)].map(([group, way]) => {
    const mark = outdoors.get(group) ?? null;
    return [group, way || mark !== null ? skyWay(way ?? 'dungeon', mark) : null];
  }));
}

/** The way of the first of those groups: for what is one for the whole party (the weather). Pure. */
export const firstWay = (ways: GroupWays | null | undefined): WayOfExploring | null => [...(ways?.values() ?? [])][0] ?? null;

/**
 * One group's own way, for what each group of a split party has for itself (its dark): its row, and with no row the
 * method's, never another group's. With no ways read at all, `unread`. Pure.
 */
export const wayOfGroup = (ways: GroupWays | null | undefined, group: number, method: ExploredPlace['method'], unread: WayOfExploring): WayOfExploring =>
  ways?.size ? wayOfExploring({ chain: [], known: ways.get(group), method }) : unread;

/** The first group's way as a day's travel reads its weather by it (`wayInTheOpen`); null where the database doesn't say. */
export async function loadTravelWay(db: Db, campaignId: string): Promise<WayOfExploring | null> {
  const { data, error } = await db.rpc('group_exploration', readsAs(campaignId));
  const rows = error ? [] : ((data ?? []) as Record<string, unknown>[]);
  return wayInTheOpen(firstWay(readGroupWays(rows)), firstWay(readGroupSkies(rows)));
}

/** Each of the reader's groups' ways as the weather goes by them (`readGroupSkies`); null when they can't be read. */
export async function loadGroupSkies(db: Db, campaignId: string): Promise<GroupWays | null> {
  const { data, error } = await db.rpc('group_exploration', readsAs(campaignId));
  return error ? null : readGroupSkies((data ?? []) as Record<string, unknown>[]);
}

/** Each of the reader's groups' ways (the GM's: every group's); null when they can't be read. `asPlayer`: see `readsAs`. */
export async function loadGroupWays(db: Db, campaignId: string, asPlayer?: string): Promise<GroupWays | null> {
  const { data, error } = await db.rpc('group_exploration', readsAs(campaignId, asPlayer));
  return error ? null : readGroupWays((data ?? []) as Record<string, unknown>[]);
}

/** A place that holds a visited one, whose name the group may know. */
export interface PlaceAbove {
  /** Its number in this answer, among its group's: the visited place of the same number, if there is one, is this one. */
  at: number;
  name: string;
  /** What it is in the pack's words (region, area, floor…); null when the pack doesn't say, or keeps it for the GM. */
  kind: string | null;
}

/** A place a group has visited, by what its players may know of it: no id of the pack's, no sign of a place not known. */
export interface VisitedPlace {
  group: number;
  /** Its number in this answer, counted from 1 for each group in the order it first came. Never kept: it can change. */
  at: number;
  placeId: string;
  name: string;
  kind: string | null;
  /** The places it sits in that the group may know, outermost first. */
  above: PlaceAbove[];
}

const wordOrNull = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

/** The rows of public.visited_place_names, in the order each group first came. Pure. */
export const readVisitedPlaces = (rows: readonly Record<string, unknown>[]): VisitedPlace[] =>
  rows.map((r, index) => ({
    group: Number(r.group_number),
    // An answer from before #1924, a copy kept on the device say, has no numbers and no places above: its order stands in.
    at: r.at === undefined ? index + 1 : Number(r.at),
    placeId: String(r.place_id),
    name: String(r.place_name ?? ''),
    kind: wordOrNull(r.kind),
    above: (Array.isArray(r.above) ? (r.above as Record<string, unknown>[]) : []).map((a) => ({ at: Number(a.at), name: String(a.name ?? ''), kind: wordOrNull(a.kind) })),
  }));

/** The places the reader's groups have visited; null when they can't be read. `asPlayer`: see `readsAs`. */
export async function loadVisitedPlaces(db: Db, campaignId: string, asPlayer?: string): Promise<VisitedPlace[] | null> {
  const { data, error } = await db.rpc('visited_place_names', readsAs(campaignId, asPlayer));
  return error ? null : readVisitedPlaces((data ?? []) as Record<string, unknown>[]);
}

/**
 * The places a player may suggest to go to (#2255; Start expedition's sheet for a player): those their groups have been
 * at, as `loadVisitedPlaces` gives them, less the ones that only one character found on their own in a town. The database
 * takes a suggestion of these and no other. Null when they can't be read. `asPlayer`: see `readsAs`.
 */
export async function loadPlacesToSuggest(db: Db, campaignId: string, asPlayer?: string): Promise<VisitedPlace[] | null> {
  const { data, error } = await db.rpc('places_to_suggest', readsAs(campaignId, asPlayer));
  return error ? null : readVisitedPlaces((data ?? []) as Record<string, unknown>[]);
}
