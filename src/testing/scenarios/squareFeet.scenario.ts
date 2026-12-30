// The feet in one square of a level's map (tsr-34, #2429): the GM alone changes them, and nothing else on the map moves.
// Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { stepParty } from '../../modules/expedition/dungeonMaps.ts';
import { setGridFeet } from '../../modules/expedition/setGridFeet.ts';
import { keepMap, ROAD, sendCopy, STORE_DOOR, STORE_WAY, tower, walkIn } from './gullTower.ts';
import { logRead, newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102000250_scene_2429_square_feet.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** Everything Player A is sent of the level, as it comes. */
async function sent(ctx: ScenarioContext, gridId: string): Promise<Record<string, unknown>> {
  const { data, error } = await ctx.read('playerA', async (db) => await db.rpc('level_for_players', { grid: gridId }));
  if (error || !data) throw new Error(`Player A reads no level: ${error?.message ?? 'nothing sent'}`);
  return data as Record<string, unknown>;
}

export const scenarios: Scenario[] = [
  {
    says: 'a new size of the squares changes the feet alone: the group stays where it is, with all it has seen, its walk so far and its painted copy; Undo gives the old size back',
    mirrors: mirrors('public.set_grid_feet and private.level_grid_rules'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const campaignId = t.campaign.id;
      const gridId = await keepMap(ctx, t, [STORE_DOOR]);
      await walkIn(ctx, t, gridId, { doors: [0], rooms: [] });
      const copy = await sendCopy(ctx, campaignId, gridId, 'the ground floor');
      const before = await sent(ctx, gridId);
      expect(before).toMatchObject({ feet: 5 });
      expect(JSON.stringify(before)).toContain(copy);
      const moves = async () => (await ctx.stored('grid_moves', { campaign_id: campaignId })).map((m) => [m.id, m.feet, m.explored, m.undone]).sort();
      const walked = await moves();

      await ctx.as('gm', setGridFeet, { campaignId, gridId, feet: 10 });
      expect(await sent(ctx, gridId), `only the feet differ for a player (${ctx.side})`).toEqual({ ...before, feet: 10 });
      expect(await moves(), `the moves stay (${ctx.side})`).toEqual(walked);
      expect(await ctx.stored('level_grids', { id: gridId })).toMatchObject([{ feet: 10, replaced: false, undone: false }]);
      // The line is the GM's: a player's log has nothing of it.
      expect((await logRead(ctx, 'playerA', campaignId)).events.some((e) => e.type === 'place.setGridFeet')).toBe(false);

      const eventId = await newestLine(ctx, { campaignId, table: 'level_grids', id: gridId }, 'place.setGridFeet');
      // The next step counts with the new size.
      const { id } = await ctx.as('gm', stepParty, { campaignId, group: 1, gridId, path: [[4, 0]] });
      expect(await ctx.stored('grid_moves', { id })).toMatchObject([{ feet: 10 }]);
      await ctx.undo('gm', { campaignId, eventId });
      expect(await sent(ctx, gridId)).toMatchObject({ feet: 5 });
    },
  },
  {
    says: 'a player can’t change the size of the squares, not by a direct write either, and a size of 0 or of 1001 is refused',
    mirrors: mirrors('public.set_grid_feet'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR]);
      await walkIn(ctx, t, gridId);
      for (const who of ['playerA', 'gm'] as const) {
        for (const feet of who === 'gm' ? [0, 1001] : [10]) {
          const answer = await ctx.read(who, async (db) => await db.rpc('set_grid_feet', { grid: gridId, feet }));
          expect(answer.error, `${who}, ${feet} ft (${ctx.side})`).toBeTruthy();
        }
      }
      expect(await ctx.stored('level_grids', { id: gridId })).toMatchObject([{ feet: 5 }]);
    },
  },
];
