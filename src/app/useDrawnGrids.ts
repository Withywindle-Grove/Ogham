// The grids of the levels that the app draws (crosshatch-maps CM4, #1864): a level whose pack's squares are enough, and that
// keeps no grid, gets one from them (place.drawGrid), so that it can hold the party, its plan and its doors. The GM's
// place page makes them for every level of the dungeon it stands in, before its map can open: the level buttons and the
// stairs then work at once.
//   * A level where nobody has been has no place in the campaign yet: it is made with the grid.
//   * A level whose map file the GM added and took back keeps none until a file is added again: the file's grid could
//     not come back beside a drawn one (the Undo of that Undo).
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { BigMapLevel, BigMapLevels } from '../modules/expedition/bigMap.ts';
import { drawLevelGrid, tookFileBack } from '../modules/expedition/drawnGrid.ts';
import { packGrid } from '../modules/expedition/packGrid.ts';
import { readableEntryAtHand } from '../modules/expedition/placePlay.ts';
import { HELD_RETRY_MS } from './heldRetry.ts';
import { registry } from './services.ts';

/** The levels that wait for a grid of the app's. */
const levelsToDraw = (dungeon: BigMapLevels | null): BigMapLevel[] => dungeon?.levels.filter((level) => !level.grid && level.squares) ?? [];

/** Keeps a grid for each of these levels that waits for one: how many it kept, and how many failed and stay as they were. */
export async function drawGrids(db: Db, user: CurrentUser, campaignId: string, packId: string, levels: readonly BigMapLevel[], regionalTables: Record<string, unknown> | undefined): Promise<{ kept: number; failed: number }> {
  const count = { kept: 0, failed: 0 };
  for (const { entryId, placeId, grid, squares } of levels) {
    const made = !grid && squares && packGrid(squares.map, squares.routes);
    if (!made) continue;
    const back = placeId ? await tookFileBack(db, placeId) : false;
    if (back) continue;
    const entry = placeId ? null : await readableEntryAtHand(db, { userId: user.id, campaignId }, packId, entryId);
    const place = placeId ? { placeId } : entry ? { entry, regionalTables } : null;
    const ok = back !== null && !!place && (await runCommand(registry, db, user, drawLevelGrid, { campaignId, ...place, ...made })).ok;
    count[ok ? 'kept' : 'failed'] += 1;
  }
  return count;
}

/**
 * Keeps the grids of a dungeon's levels that wait for one, each time it is read (`dungeon`; null: not now), and asks for
 * it to be read again where one was made (`onDrawn`), or after a while where one failed. True while it is at work on
 * this dungeon for the first time.
 */
export function useDrawnGrids(db: Db, user: CurrentUser, campaignId: string, dungeon: BigMapLevels | null, regionalTables: Record<string, unknown> | undefined, onDrawn: () => void): boolean {
  const key = levelsToDraw(dungeon).map((level) => level.entryId).join(' ');
  const [done, setDone] = useState('');
  const latest = useRef({ user, regionalTables, onDrawn });
  useEffect(() => {
    latest.current = { user, regionalTables, onDrawn };
  });
  useEffect(() => {
    const levels = levelsToDraw(dungeon);
    if (!dungeon || levels.length === 0) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const now = latest.current;
    void drawGrids(db, now.user, campaignId, dungeon.packId, levels, now.regionalTables)
      .catch(() => ({ kept: 0, failed: 1 }))
      .then(({ kept, failed }) => {
        if (!live) return;
        if (kept > 0) latest.current.onDrawn();
        else if (failed > 0) timer = setTimeout(() => latest.current.onDrawn(), HELD_RETRY_MS);
        setDone(key);
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // Each read of the dungeon: one that failed is tried again with the next.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [db, campaignId, dungeon]);
  return key !== '' && done !== key;
}
