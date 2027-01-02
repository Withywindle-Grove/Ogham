// What the map tile of a level that the app draws shows (#1864; crosshatch-maps CM4, 98-4): the GM's drawing of the level the
// place is on, with the doors as they stand, the groups' markers and the floor the party has explored.
import { useEffect, useMemo, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { exploredOn, loadGridMoves, loadRevealed, markersOf, roomMiddle, type BigMapLevels, type GridMoveRow } from '../modules/expedition/bigMap.ts';
import { doorHere, levelNow, loadDoorsKept, type DoorsKept } from '../modules/expedition/doorsStanding.ts';
import { besideUnseen, exploredRuns, gmDrawing, type DrawnTileLevel } from '../modules/expedition/drawnViews.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import { HELD_RETRY_MS } from './heldRetry.ts';

/** A drawn level's tile, the level's place in the pack and its grid. */
export interface DrawnTileHere extends DrawnTileLevel {
  entryId: string;
  gridId: string;
}

/** The tile of the level that `dungeon` stands on; null: the app draws no such level, or it couldn't be read; 'wait':
 *  still being read. It is read again each time the dungeon is. */
export function useDrawnTile(db: Db, campaignId: string, dungeon: BigMapLevels | null, group: number): DrawnTileHere | 'wait' | null {
  const level = dungeon?.levels[dungeon.at] ?? null;
  const gridId = level?.grid && level.squares && level.pictures.gm.from === 'drawing' ? level.grid.id : null;
  const packId = dungeon?.packId ?? '';
  const [read, setRead] = useState<{ gridId: string; value: { moves: GridMoveRow[]; revealed: Square[]; doors: DoorsKept } | null } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!gridId) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void Promise.all([loadGridMoves(db, campaignId), loadRevealed(db, gridId), loadDoorsKept(db, campaignId, packId)]).then(([moves, revealed, doors]) => {
      if (!live) return;
      // A first read that failed is tried again after a while, as the dungeon's own is.
      if (!moves || !revealed || !doors) timer = setTimeout(() => setRound((n) => n + 1), HELD_RETRY_MS);
      setRead((was) => (moves && revealed && doors ? { gridId, value: { moves, revealed, doors } } : was?.gridId === gridId ? was : { gridId, value: null }));
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [db, campaignId, packId, gridId, dungeon, round]);
  const value = read && read.gridId === gridId ? read.value : undefined;
  const tile = useMemo((): DrawnTileHere | null => {
    if (!value || !dungeon || !level?.grid || !level.squares) return null;
    const { moves, revealed, doors } = value;
    const { grid, rooms } = level;
    const drawing = gmDrawing({ ...level, squares: level.squares }, dungeon.shownWays);
    const now = levelNow(level, dungeon.packDoors, doors);
    if (!drawing || !now) return null;
    const unseen = besideUnseen([...exploredOn(moves, grid.id), ...revealed]);
    const here = rooms.find((room) => room.entryId !== null && room.entryId === dungeon.entryId);
    return {
      entryId: level.entryId,
      gridId: grid.id,
      name: level.name,
      map: { drawing, viewer: { kind: 'gm', explored: exploredRuns(moves, revealed, grid.id) }, width: grid.width, height: grid.height, pixels: grid.pixels },
      rooms,
      doors: { doors: now.grid.doors.map((door, i) => ({ ...door, broken: doorHere(level, dungeon.packDoors, doors, i).state === 'broken', unseen: unseen(door) })), unfound: level.walled },
      markers: markersOf(moves).filter((marker) => marker.gridId === grid.id),
      group,
      place: here ? roomMiddle(here) : null,
    };
  }, [value, dungeon, level, group]);
  return gridId && value === undefined ? 'wait' : tile;
}
