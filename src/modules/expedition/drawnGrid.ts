// place.drawGrid (#1862; docs/specs/crosshatch-maps.md, CM3, "The command"): a level that has no map file keeps a grid made
// from the pack's squares (`packGrid`), so that it can hold the party, its plan and its doors. A place that has a live grid
// keeps it: the same grid is given back, unchanged. A map file added later (place.addGrid) takes its place.
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import { asJson } from './dungeonMaps.ts';
import type { PackGrid } from './packGrid.ts';

/** place.drawGrid: the GM's alone. Not logged, no Undo: nothing in the game changes. Gives back the place's live grid. */
export const drawLevelGrid = defineCommand({
  name: 'place.drawGrid',
  log: 'none',
  target: (input: { campaignId: string; placeId: string } & PackGrid) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const { data, error } = await db.rpc('draw_level_grid', {
      place: input.placeId,
      width: input.width,
      height: input.height,
      feet: input.feet,
      walls: asJson(input.walls),
      doors: asJson(input.doors),
    });
    return error ? fromError(error) : ok({ id: data.id });
  },
});
