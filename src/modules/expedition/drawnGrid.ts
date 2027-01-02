// The commands of a level that the app draws.
// place.drawGrid (#1862; docs/specs/crosshatch-maps.md, CM3, "The command"): a level that has no map file keeps a grid made
// from the pack's squares (`packGrid`), so that it can hold the party, its plan and its doors. A place that has a live grid
// keeps it: the same grid is given back, unchanged. A map file added later (place.addGrid) takes its place.
// map.sendDrawing (#1863): each group's players' drawing, in the place of the picture that a map file's level has.
import { defineCommand, fromError, isGm, ok, stale, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { asJson } from './dungeonMaps.ts';
import type { LevelDrawing } from './levelDrawing.ts';
import type { PackGrid } from './packGrid.ts';
import { makePlaceInRequest, type PackPlaceEntry } from './placeFromPack.ts';

/** The place of the level: the campaign's own, or the pack's place that it is made from where nobody has been there yet. */
export type PlaceToDraw = { placeId: string } | { entry: PackPlaceEntry; regionalTables?: Record<string, unknown> | undefined };

/** place.drawGrid: the GM's alone. Not logged, no Undo: nothing in the game changes. Gives back the place's live grid. A
 *  level's place is made in the same request where the campaign has none (#1864), unseen by the players as any other. */
export const drawLevelGrid = defineCommand({
  name: 'place.drawGrid',
  log: 'none',
  target: (input: { campaignId: string } & PlaceToDraw & PackGrid) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const made = 'entry' in input ? await makePlaceInRequest(db, input.campaignId, input.entry, input.regionalTables) : null;
    if (made && !made.ok) return made;
    const { data, error } = await db.rpc('draw_level_grid', {
      place: made ? made.value.id : (input as { placeId: string }).placeId,
      width: input.width,
      height: input.height,
      feet: input.feet,
      walls: asJson(input.walls),
      doors: asJson(input.doors),
    });
    return error ? fromError(error) : ok({ id: data.id });
  },
});

/**
 * map.sendDrawing (crosshatch-maps CM3, #1863): the GM's device sends what a group's players may know of a level that the
 * app draws (`levelDrawing`, for its players), in the place of the group's drawing or picture. Stale when something was
 * taken back since `asOf`: the drawing is made again from a fresh read. Not logged, as a picture is not: a line that held
 * it would keep a room after a take-back.
 */
export const sendLevelDrawing = defineCommand({
  name: 'map.sendDrawing',
  log: 'none',
  target: (input: { campaignId: string; gridId: string; group: number; drawing: LevelDrawing; asOf: number | null }) => ({ campaignId: input.campaignId }),
  allowed: (user, target: { campaignId: string }) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<null>> => {
    if (input.asOf === null) return stale();
    const { error } = await db.rpc('send_level_drawing', { grid: input.gridId, party_group: input.group, drawing: asJson(input.drawing), as_of: input.asOf });
    return error ? fromError(error) : ok(null);
  },
});

/** Whether the GM added a map file here and took it back; null when that can't be read. */
export async function tookFileBack(db: Db, placeId: string): Promise<boolean | null> {
  const { data, error } = await db.from('level_grids').select('asset_id').eq('place_id', placeId).eq('undone', true);
  return error ? null : data.some((grid) => grid.asset_id !== null);
}
