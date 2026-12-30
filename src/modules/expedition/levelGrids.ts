// A level's live grid as the GM's map reads it (level_grids; place.addGrid), and the read of several levels' grids by way
// of the campaign's places of them. The GM's alone: players read a level through public.level_for_players.
import type { Db } from '../../core/supabase.ts';
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { idsOf, loadLevelPlaces } from './renamedLevels.ts';

/** A level's live grid as the GM reads it (level_grids). */
export interface LevelGridRow {
  id: string;
  placeId: string;
  /** The map's campaign copy, from the level's map file: the picture of a level whose pack names no other (`pictures`).
   *  Null on a grid made from the pack's squares (place.drawGrid): it has no picture. */
  assetId: string | null;
  width: number;
  height: number;
  feet: number;
  pixels: number;
  walls: GridWall[];
  doors: GridDoor[];
  /** The players' copy of the picture (sb-1, map.sendView); null until the GM's device has sent one. */
  viewAssetId: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : Number(value));
export const squaresOf = (value: unknown): Square[] =>
  Array.isArray(value) ? value.filter((s): s is [number, number] => Array.isArray(s) && s.length === 2 && s.every((n) => typeof n === 'number')).map((s) => [s[0], s[1]] as const) : [];

/** A level_grids row as stored; null when it isn't one. Pure. */
export function readGridRow(row: unknown): LevelGridRow | null {
  if (!isRecord(row) || typeof row.id !== 'string') return null;
  const pieces = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);
  return {
    id: row.id,
    placeId: String(row.place_id),
    assetId: typeof row.asset_id === 'string' ? row.asset_id : null,
    width: num(row.width),
    height: num(row.height),
    feet: num(row.feet),
    pixels: num(row.pixels),
    walls: pieces(row.walls).map((w) => ({ line: squaresOf(w.line), squares: squaresOf(w.squares) })),
    doors: pieces(row.doors).map((d) => ({ line: squaresOf(d.line), squares: squaresOf(d.squares), closed: d.closed !== false, ...(d.secret === true ? { secret: true } : {}) })),
    viewAssetId: typeof row.view_asset_id === 'string' ? row.view_asset_id : null,
  };
}

const GRID_FIELDS = 'id, place_id, asset_id, width, height, feet, pixels, doors, view_asset_id';

/** The campaign's place of each of these levels, by the level's id, and each place's live grid; `walls`: with its walls,
 *  the most of its size. Null when they can't be read. */
export async function loadLevelGrids(db: Db, campaignId: string, { packId, locations }: { packId: string; locations: Parameters<typeof idsOf>[0] }, levels: readonly string[], walls: boolean) {
  const placeOf = await loadLevelPlaces(db, campaignId, packId, levels, idsOf(locations));
  if (!placeOf) return null;
  const placeIds = [...placeOf.values()];
  const grids = placeIds.length
    ? await db.from('level_grids').select(walls ? `${GRID_FIELDS}, walls` : GRID_FIELDS).in('place_id', placeIds).eq('replaced', false).eq('undone', false)
    : { data: [], error: null };
  if (grids.error) return null;
  const gridOf = new Map((grids.data ?? []).flatMap((row) => {
    const grid = readGridRow(row);
    return grid ? [[grid.placeId, grid] as const] : [];
  }));
  return { placeOf, gridOf };
}
