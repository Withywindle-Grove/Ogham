// The GM's way of exploring for a place, and what the database says of each group's (M4 of the Scene build, #1663;
// docs/specs/scene-build.md, SB1; scn-2, scn-12; …_m4_1663_region_switches_and_way.sql). Data and logic only: the ⋯ menu's
// Exploration row and Start's come with their own tickets. The rule itself is `wayOfExploring`; the database works it out
// for the players, whose devices read neither a place's marks nor the GM's choices.
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { chooseWaySentence } from './placeLog.ts';
import { readsAs } from './placePlay.ts';
import { WAYS_OF_EXPLORING, wayOfExploring, type ExploredPlace, type WayOfExploring } from './wayOfExploring.ts';

/** The choice's row, as the database answers it: null where the place had none and the GM picked the pack's own way. */
export async function chooseWayInRequest(db: Db, placeId: string, way: WayOfExploring): Promise<CommandResult<string | null>> {
  const { data, error } = await db.rpc('choose_exploration', { place: placeId, way });
  if (error) return fromError(error);
  // A null row comes back as one with every column null.
  const id = (data as { id?: unknown } | null)?.id;
  return ok(typeof id === 'string' ? id : null);
}

/**
 * The GM's way of exploring for one of the campaign's places and the places inside it (scn-12). The database keeps
 * whether a pack's mark covered the place then; to pick the pack's own way ends the choice. At once, logged, with Undo.
 */
export const chooseExploration = defineCommand({
  name: 'exploration.choose',
  describe: chooseWaySentence,
  // The first choice of a place makes its row; Undo marks it undone; the database lists it in public.undoable_makings.
  undo: ['making'],
  target: (input: { place: { id: string; campaignId: string }; way: WayOfExploring }) => input.place,
  allowed: (user, place) => isGm(user, place.campaignId),
  wrote: (_input, choiceId: string | null) => (choiceId ? { table: 'exploration_choices', id: choiceId } : null),
  run: (db, _user, input) => chooseWayInRequest(db, input.place.id, input.way),
});

export const EXPLORATION_COMMANDS = [chooseExploration] as const;

/** Each group that stands at a place, with its way of exploring; null where the expedition's method says it (`known`). */
export type GroupWays = ReadonlyMap<number, WayOfExploring | null>;

/** The rows of public.group_exploration, by group, the lowest first. Pure. */
export function readGroupWays(rows: readonly Record<string, unknown>[]): GroupWays {
  return new Map(rows.map((r) => [Number(r.group_number), WAYS_OF_EXPLORING.find((way) => way === r.way) ?? null]));
}

/** The way of the first of those groups: for what is one for the whole party (the weather). Pure. */
export const firstWay = (ways: GroupWays | null | undefined): WayOfExploring | null => [...(ways?.values() ?? [])][0] ?? null;

/**
 * One group's own way, for what each group of a split party has for itself (its dark): its row, and with no row the
 * method's, never another group's. With no ways read at all, `unread`. Pure.
 */
export const wayOfGroup = (ways: GroupWays | null | undefined, group: number, method: ExploredPlace['method'], unread: WayOfExploring): WayOfExploring =>
  ways?.size ? wayOfExploring({ chain: [], known: ways.get(group), method }) : unread;

/** Each of the reader's groups' ways (the GM's: every group's); null when they can't be read. `asPlayer`: see `readsAs`. */
export async function loadGroupWays(db: Db, campaignId: string, asPlayer?: string): Promise<GroupWays | null> {
  const { data, error } = await db.rpc('group_exploration', readsAs(campaignId, asPlayer));
  return error ? null : readGroupWays((data ?? []) as Record<string, unknown>[]);
}

/** A place a group has visited, by the name its players know; nothing else of it. */
export interface VisitedPlace {
  group: number;
  placeId: string;
  name: string;
}

/** The rows of public.visited_place_names, in the order each group first came. Pure. */
export const readVisitedPlaces = (rows: readonly Record<string, unknown>[]): VisitedPlace[] =>
  rows.map((r) => ({ group: Number(r.group_number), placeId: String(r.place_id), name: String(r.place_name ?? '') }));

/** The places the reader's groups have visited; null when they can't be read. `asPlayer`: see `readsAs`. */
export async function loadVisitedPlaces(db: Db, campaignId: string, asPlayer?: string): Promise<VisitedPlace[] | null> {
  const { data, error } = await db.rpc('visited_place_names', readsAs(campaignId, asPlayer));
  return error ? null : readVisitedPlaces((data ?? []) as Record<string, unknown>[]);
}
