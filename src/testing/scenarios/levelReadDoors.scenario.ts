// The doors in a player's read of a level are its `looks` alone (#2166; docs/specs/scene-build.md, SB18 and SB21): the old
// field `doors` is not sent, and a level with nothing hidden reads its doors once the GM's device has sent them. What the
// read keeps from players is in dungeonDoors.scenario.ts. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { CISTERN_DOOR, keepMap, level, linesOf, ROAD, sendTies, STORE_DOOR, STORE_WAY, tower, walkIn } from './gullTower.ts';
import type { Scenario, ScenarioContext } from './scenario.ts';

const mirrors = { rule: 'public.level_for_players in supabase/migrations/20270102002400_scene_2166_no_doors_field.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

/** The names of the fields that Player A is sent of the level, as they come. */
async function fieldsSent(ctx: ScenarioContext, gridId: string): Promise<string[]> {
  const { data, error } = await ctx.read('playerA', async (db) => await db.rpc('level_for_players', { grid: gridId }));
  if (error || !data) throw new Error(`Player A reads no level: ${error?.message ?? 'nothing sent'}`);
  return Object.keys(data as Record<string, unknown>).sort();
}

export const scenarios: Scenario[] = [
  {
    says: 'a level with no hidden way sends no wall in the place of its doors before the GM opens the map, and its doors after',
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId);
      const doors = linesOf([STORE_DOOR, CISTERN_DOOR]);
      const before = await level(ctx, gridId);
      expect(linesOf(before.walls).filter((line) => doors.includes(line)), `no wall there (${ctx.side})`).toEqual([]);
      expect(before.looks, `not sent yet (${ctx.side})`).toEqual([]);
      await sendTies(ctx, t);
      expect(linesOf((await level(ctx, gridId)).looks), `sent (${ctx.side})`).toEqual(doors);
    },
  },
  {
    says: 'a player’s read of a level holds no field `doors`, before the GM’s device has sent its doors and after, and the GM’s level keeps them',
    mirrors,
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR]);
      await walkIn(ctx, t, gridId);
      const fields = ['drawn', 'feet', 'found', 'fresh', 'grid', 'height', 'held', 'looks', 'markers', 'pixels', 'place', 'rooms', 'squares', 'view', 'views', 'walls', 'width'];
      expect(await fieldsSent(ctx, gridId), `no ties (${ctx.side})`).toEqual(fields);
      await sendTies(ctx, t);
      expect(await fieldsSent(ctx, gridId), `with ties (${ctx.side})`).toEqual(fields);
      const [kept] = await ctx.stored('level_grids', { id: gridId });
      expect(linesOf(kept!.doors as { line: unknown }[]), `the GM's (${ctx.side})`).toEqual(linesOf([STORE_DOOR]));
    },
  },
];
