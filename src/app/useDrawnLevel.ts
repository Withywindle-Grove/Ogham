// What the GM's dungeon map shows of a level that the app draws (DungeonMap.tsx; crosshatch-maps CM4, #1864): the GM's own
// drawing, or the players' while Players' view is on.
import { useMemo } from 'react';
import { exploredRuns, gmDrawing, playersDrawing, type DrawnMap } from '../modules/expedition/drawnViews.ts';
import type { BigMapLevel } from '../modules/expedition/bigMap.ts';
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import type { MapRead } from './dungeonMapRead.ts';

/**
 * The level as the app draws it for one side; null: that side has a picture of it, or nothing. `revealed`: the squares
 * that the GM's own map shows as revealed. `missing`: the pack's picture for the GM is not there, so the GM gets the
 * drawing; the players' side never falls back by itself, as with a picture (hard rule 5).
 */
export function useDrawnLevel({ level, read, revealed, side, group, missing }: {
  level: BigMapLevel | null;
  read: MapRead | null;
  revealed: readonly Square[] | null;
  side: 'gm' | 'players';
  group: number;
  missing: boolean;
}): DrawnMap | null {
  const grid = level?.grid;
  const from = level?.pictures[side].from;
  const draws = from === 'drawing' || (side === 'gm' && missing && grid?.assetId === null);
  return useMemo(() => {
    if (!draws || !level?.squares || !grid || !read) return null;
    const { shownWays } = read.levels;
    const size = { width: grid.width, height: grid.height, pixels: grid.pixels };
    if (side === 'players') {
      const drawing = playersDrawing({ ...level, squares: level.squares }, shownWays, read.moves, read.reveals ?? [], group);
      return drawing && { drawing, viewer: { kind: 'players' }, ...size };
    }
    const drawing = gmDrawing({ ...level, squares: level.squares }, shownWays);
    return drawing && { drawing, viewer: { kind: 'gm', explored: exploredRuns(read.moves, revealed ?? [], grid.id) }, ...size };
  }, [draws, level, grid, read, revealed, side, group]);
}
