// The GM's read of a level's map file (dungeon-maps DM1; 82-7; crosshatch-maps CM6): the pack's `vtt` block, its routes,
// whether the level keeps a grid already, and whether the app draws the level, so that a picked file is judged first.
// What a picked file holds and keeps is levelFile.ts's. Every example is invented.
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { drawnSquares, routesOnLevel } from './drawnLevels.ts';
import { secretDoorsOn } from './levelFile.ts';
import { readLevelMap } from './levelMap.ts';
import { drawsForGm } from './levelPictures.ts';
import { idNow, keptAsHidden, ROUTE_FIELDS, withEndsNow } from './packWays.ts';
import type { SquarePoint } from './vttReader.ts';

/** A level's map file as the GM's place page reads it. */
export interface LevelFile {
  /** The file's name, as the pack writes its path's last part ("gull-ground.uvtt"); null on a level that the app draws
   *  and whose pack names none (#1864), or asks for the drawing whatever file there is (`draw: true`; dam-3). */
  file: string | null;
  /** Feet a square from the pack, when it gives one. */
  squareFeet: number | null;
  /** The pack's secret doors on this level. */
  secrets: SquarePoint[];
  /** The pack's squares each way, where the GM's map of the level is the app's drawing: a picked file is then judged
   *  before it is kept (`fileLeftOut`). Null where the app doesn't draw it. */
  drawnSize: { columns: number; rows: number } | null;
  /** The pack writes room outlines on this level. */
  rooms: boolean;
  /** The grid the level keeps (place.addGrid or place.drawGrid, not undone) and its feet a square; null when it keeps
   *  none. `drawn`: the app's own, so a map file can still be added. */
  grid: { id: string; feet: number; drawn: boolean } | null;
}

/** Whether the level's page has the tile: for a map file still to add, or for a map whose size the pack doesn't give. */
export const levelFileShows = ({ file, grid, squareFeet }: LevelFile): boolean => (file !== null && (!grid || grid.drawn)) || (!!grid && !squareFeet);

/**
 * The level's map file: 'none' when the place is not a level with a `vtt` block, or its level names no file and
 * keeps no grid (there is nothing to add; crosshatch-maps CM1); null when it couldn't be read. The GM's
 * alone (a place entry, its routes and the level's grid are the GM's to read).
 */
export async function loadLevelFile(db: Db, place: { id: string; pack?: { packId: string; entryId: string } | null }): Promise<LevelFile | 'none' | null> {
  if (!place.pack) return 'none';
  const { packId, entryId } = place.pack;
  const [locations, wholeRoutes, openRoutes, grids] = await Promise.all([
    readEntries(db, { packIds: [packId], kinds: ['location'], fields: ['parentId', 'vtt', 'replaces'], hidden: true }).then(rowsOf),
    readEntries(db, { packIds: [packId], kinds: ['route'], fields: ROUTE_FIELDS, hidden: true }).then(rowsOf),
    readEntries(db, { packIds: [packId], kinds: ['route'], fields: ROUTE_FIELDS }).then(rowsOf),
    db.from('level_grids').select('id, feet, asset_id').eq('place_id', place.id).eq('replaced', false).eq('undone', false).limit(1),
  ]);
  if (!locations || !wholeRoutes || !openRoutes || grids.error) return null;
  const now = idNow(locations);
  const [kept] = grids.data ?? [];
  // The place keeps the id it was made with; the pack may call it something else by now.
  const levelId = now(entryId);
  const own = locations.find((row) => row.packEntryId === levelId && row.packId === packId);
  const level = own ? readLevelMap(own.data) : null;
  if (!own || !level) return 'none';
  const places = locations.map((row) => ({
    id: row.packEntryId,
    parentId: now(row.data.parentId),
    vtt: readLevelMap(row.data) !== null,
  }));
  const routes = keptAsHidden(wholeRoutes, openRoutes).map((route) => withEndsNow(route, now));
  const squares = drawnSquares(level, routesOnLevel(own.packEntryId, new Map(places.map((p) => [p.id, p])), routes));
  const path = level.draw && squares ? null : level.file;
  if (!path && !kept) return 'none';
  const { columns, rows } = level;
  return {
    file: path ? path.split('/').pop() || path : null,
    squareFeet: level.squareFeet,
    secrets: secretDoorsOn(own.packEntryId, places, routes),
    drawnSize: squares && columns && rows && drawsForGm(own.data.vtt) ? { columns, rows } : null,
    rooms: level.rooms.length > 0,
    grid: kept ? { id: String(kept.id), feet: Number(kept.feet), drawn: kept.asset_id === null } : null,
  };
}
