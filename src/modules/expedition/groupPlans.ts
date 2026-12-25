// A group's plan on a dungeon map, and a turn that carries plans out (M10 of the Scene build, #1790;
// docs/specs/scene-build.md, SB20 and SB22; …_m10_1790_group_plans.sql). Data and logic only: the drag, the foot and the
// stair come with the map's own ticket (#1792), which also works out how far a turn's feet take each group.
//   * plan.set / plan.clear: the GM's. The marker stays and no time passes. Each is kept as an event the GM alone reads;
//     the log shows no line of it (`shownInLog`) and offers no Undo: a new plan or Clear does that work.
//   * Next turn (`advanceTime`, play.ts) takes a part for each group (`TurnPart`) and sends all of them with the clock's
//     step in one call, so a turn is carried out whole or not at all, and its one Undo gives each group its plan back.
//   * A plan stands while its group is where it was drawn: the database works that out at each read, so nothing here ends one.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogEntry } from '../../core/events.ts';
import { groupName } from '../../core/partyGroups.ts';
import type { Db } from '../../core/supabase.ts';
import type { MoveSight, Square } from './dungeonMaps.ts';

/** A group's plan that stands. */
export interface GroupPlan {
  group: number;
  gridId: string;
  /** The squares to move into, in order from the marker, the marker's own left out; empty when only the way is left. */
  path: Square[];
  /** The way taken at their end: the route's id in the level's pack. */
  way: string | null;
}

/** What a walk or an arrival brings into view (#1791): kept with its move, and taken back with it. */
export interface TurnSight {
  /** The doors in the group's sight where it stops, by number (`doorsInSight`). */
  doors?: MoveSight['doors'];
  /** The rooms it entered (`roomsEntered`). */
  rooms?: MoveSight['rooms'];
}

/** What a turn does with one group. A group that does nothing has no part. */
export interface TurnPart extends TurnSight {
  group: number;
  /** The squares moved into this turn: the first of its plan. */
  walked?: readonly Square[];
  /** The squares that walk clears (`fogCleared`). */
  explored?: readonly Square[];
  /** Where the group is then: a place of the campaign. Left out: where it was. */
  placeId?: string;
  /** The way at its plan's end, taken this turn: once the whole path is walked, and with a `placeId`. */
  way?: string;
  /** The square it comes out on, when the far level has a map. */
  arrives?: { gridId: string; at: Square; explored?: readonly Square[] } & TurnSight;
}

const gmOnly = (user: CurrentUser, target: { campaignId: string }) => isGm(user, target.campaignId);
const target = (input: { campaignId: string }) => ({ campaignId: input.campaignId });
const whose = (entry: LogEntry) => {
  const group = Number(entry.main.after?.group_number ?? 1);
  return group === 1 ? 'the party' : groupName(group);
};
/** The row a command wrote; null for none (the database answers it with every column null). */
const written = (data: unknown): string | null => {
  const id = (data as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : null;
};

// Neither command declares the row it wrote (`wrote`): that is a toast's Undo, and a plan has none.

/** plan.set: the group's plan, in place of the one before. */
export const setGroupPlan = defineCommand({
  name: 'plan.set',
  describe: (entry, { by }) => by(`drew a plan for ${whose(entry)} on the map`),
  log: 'verbose',
  target: (input: { campaignId: string } & GroupPlan) => target(input),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    const { data, error } = await db.rpc('set_group_plan', {
      campaign: input.campaignId,
      party_group: input.group,
      grid: input.gridId,
      path: input.path as unknown as Json,
      ...(input.way === null ? {} : { way: input.way }),
    });
    return error ? fromError(error) : ok(written(data));
  },
});

/** plan.clear: the group has no plan. With none there it changes nothing, and answers null. */
export const clearGroupPlan = defineCommand({
  name: 'plan.clear',
  describe: (entry, { by }) => by(`cleared the plan of ${whose(entry)} on the map`),
  log: 'verbose',
  target: (input: { campaignId: string; group: number }) => target(input),
  allowed: gmOnly,
  run: async (db, _user, input): Promise<CommandResult<string | null>> => {
    const { data, error } = await db.rpc('clear_group_plan', { campaign: input.campaignId, party_group: input.group });
    return error ? fromError(error) : ok(written(data));
  },
});

export const GROUP_PLAN_COMMANDS = [setGroupPlan, clearGroupPlan] as const;

/** The rows of public.group_plans_now, by group. Pure. */
export const readGroupPlans = (rows: readonly Record<string, unknown>[]): Map<number, GroupPlan> =>
  new Map(
    rows.map((r) => [
      Number(r.group_number),
      {
        group: Number(r.group_number),
        gridId: String(r.grid_id),
        path: (Array.isArray(r.path) ? r.path : []).map((s: unknown) => [Number((s as number[])[0]), Number((s as number[])[1])] as const),
        way: typeof r.way === 'string' ? r.way : null,
      },
    ]),
  );

/** The plans that stand, by group (the GM's; anyone else's answer is empty). Null when they can't be read. */
export async function loadGroupPlans(db: Db, campaignId: string): Promise<Map<number, GroupPlan> | null> {
  const { data, error } = await db.rpc('group_plans_now', { campaign: campaignId });
  return error ? null : readGroupPlans((data ?? []) as Record<string, unknown>[]);
}

/** The parts as public.take_turn reads them: a key left out here is left out there. Pure. */
export const turnPartsSent = (parts: readonly TurnPart[]): Json =>
  parts.map(({ group, walked, explored, doors, rooms, placeId, way, arrives }) => ({
    group,
    walked,
    explored,
    doors,
    rooms,
    place: placeId,
    way,
    arrives: arrives && { grid: arrives.gridId, at: arrives.at, explored: arrives.explored, doors: arrives.doors, rooms: arrives.rooms },
  })) as unknown as Json;
