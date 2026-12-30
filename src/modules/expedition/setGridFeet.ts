// The feet in one square of a level's map, changed after the map was added (tsr-34, #2429;
// supabase/migrations/20270102000250_scene_2429_square_feet.sql). What counts as a size: squareFeet.ts.
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';

/**
 * place.setGridFeet (tsr-34, #2429): the GM changes the feet in one square of a level's grid. The light's reach and a
 * turn's walk count with the new size from then on; the groups' places, the squares they know and the feet of the moves
 * already made stay.
 */
export const setGridFeet = defineCommand({
  name: 'place.setGridFeet',
  // A change logs only what changed (`feet`): the line can't name the level.
  describe: (entry, { by }) => by(`set the squares of a level’s map to ${Number(entry.main.after?.feet)} ft`),
  log: 'simple',
  target: (input: { campaignId: string; gridId: string; feet: number }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  wrote: (input) => ({ table: 'level_grids', id: input.gridId }),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('set_grid_feet', { grid: input.gridId, feet: input.feet });
    return error ? fromError(error) : ok({ id: data.id });
  },
});
