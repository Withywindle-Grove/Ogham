// A level that the app draws, as a player's own map and tile show it (#1865; crosshatch-maps CM5, 98-2, 98-5): the drawing
// that the GM's device sent to the reader's group, and nothing worked out here. While there is none (held back after a
// take-back, or not sent yet) this is null and the frame waits; the last one is not kept (hard rule 5).
import { useMemo } from 'react';
import type { DrawnMap, DrawnTileLevel } from '../modules/expedition/drawnViews.ts';
import type { LevelDrawing } from '../modules/expedition/levelDrawing.ts';
import { playersDoors } from '../modules/expedition/playersLine.ts';
import type { PlayersLevelShown } from '../modules/expedition/playersMap.ts';

/** The level in a picture's place; the same object until the drawing changes, though each read brings a new one. */
export function usePlayersDrawing({ level, drawing }: PlayersLevelShown): DrawnMap | null {
  const { width, height, pixels } = level;
  const sent = drawing && JSON.stringify(drawing);
  return useMemo(() => (sent === null ? null : { drawing: JSON.parse(sent) as LevelDrawing, viewer: { kind: 'players' }, width, height, pixels }), [sent, width, height, pixels]);
}

const NONE: ReadonlySet<number> = new Set();

/** The tile: the part round the group's own marker. No room has a number on a player's map (sfm-3). */
export const playersTile = ({ name, level }: PlayersLevelShown, map: DrawnMap, group: number): DrawnTileLevel => ({
  name,
  map,
  rooms: [],
  doors: { doors: playersDoors(level), unfound: NONE },
  markers: level.markers,
  group,
  place: null,
});
