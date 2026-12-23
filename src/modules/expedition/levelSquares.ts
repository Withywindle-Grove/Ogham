// Whether a pack's squares are enough for the app to draw a level (crosshatch-maps CM1, #1859; chm-5; 07 Adventure
// packs §2 `vtt`): the level's parts (its rooms and its corridors), what joins them, and what is missing. A level is
// drawn from the pack only when nothing is. Pure. Used by the checker (scripts/pack-drawn-maps.mjs).
import { readLevelDoor, type LevelDoor, type LevelMap, type SquareRect } from './levelMap.ts';
import type { SquarePoint } from './vttReader.ts';

/** A room or a corridor: the room's key, or null for a corridor, and its rectangles. */
export interface LevelPart {
  room: string | null;
  squares: readonly SquareRect[];
}

/** The level's rooms, then its corridors, in the pack's order. */
export const levelParts = (map: Pick<LevelMap, 'rooms' | 'corridors'>): LevelPart[] => [
  ...map.rooms.map((room) => ({ room: room.key, squares: room.squares })),
  ...map.corridors.map((rect) => ({ room: null, squares: [rect] })),
];

/** The two squares a door stands between: either side of the grid line it is on. */
export function doorSides(door: Pick<LevelDoor, 'x' | 'y'>): [SquarePoint, SquarePoint] {
  const x = Math.floor(door.x);
  const y = Math.floor(door.y);
  return Number.isInteger(door.x) ? [{ x: x - 1, y }, { x, y }] : [{ x, y: y - 1 }, { x, y }];
}

/** The part holds the whole square. */
export const partHolds = (part: Pick<LevelPart, 'squares'>, square: SquarePoint): boolean =>
  part.squares.some((r) => square.x >= r.x0 && square.x < r.x1 && square.y >= r.y0 && square.y < r.y1);

/** Two rectangles share some floor. */
export const overlap = (a: SquareRect, b: SquareRect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Two rectangles share floor or a length of edge; a corner alone is not enough to walk through. */
function meet(a: SquareRect, b: SquareRect): boolean {
  const across = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const down = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return across >= 0 && down >= 0 && across + down > 0;
}

/** What the pack's routes add to a level's own squares (07 §3). */
export interface RoutesOnLevel {
  /** The `door` of each secret or hidden way between two places of the level: a way in, listed in `doors` or not (CM4). */
  hiddenDoors: readonly SquarePoint[];
  /** The squares on this level of the ways that lead off it. */
  waySquares: readonly SquarePoint[];
}

/**
 * The parts that nothing leads into. A door, an opening or a hidden way's door joins the two parts either side of it;
 * two corridors that touch are open to each other; a way that leads off the level comes in where its steps lie, or where
 * they stand against when they lie on no part (its one square, with no steps written); a room is walled off from all else
 * that touches it. A level of one part needs no way in.
 */
export function unreachedParts(map: Pick<LevelMap, 'rooms' | 'corridors' | 'doors' | 'stairs'>, routes: RoutesOnLevel): LevelPart[] {
  const parts = levelParts(map);
  if (parts.length < 2) return [];
  const hidden = routes.hiddenDoors.flatMap((at) => readLevelDoor(at) ?? []);
  const doors = [...(map.doors ?? []), ...hidden].map(doorSides);
  const joined = (a: LevelPart, b: LevelPart) =>
    (a.room === null && b.room === null && a.squares.some((r) => b.squares.some((s) => meet(r, s)))) ||
    doors.some(([one, other]) => (partHolds(a, one) && partHolds(b, other)) || (partHolds(a, other) && partHolds(b, one)));
  const landed = new Set(routes.waySquares.flatMap((square) => {
    const written = map.stairs.find((stair) => partHolds({ squares: [stair.squares] }, square));
    const steps = written?.squares ?? { x0: square.x, y0: square.y, x1: square.x + 1, y1: square.y + 1 };
    const under = parts.filter((part) => part.squares.some((r) => overlap(r, steps)));
    return under.length ? under : parts.filter((part) => part.squares.some((r) => meet(r, steps)));
  }));
  return parts.filter((part) => !landed.has(part) && !parts.some((other) => other !== part && joined(part, other)));
}

/** What a level's squares lack before the app can draw it; `ways` is a room that nothing leads into. */
export type Lacking = 'columns' | 'rows' | 'rooms' | 'doors' | 'ways';

/** What is missing to draw the level from the pack's squares; empty when they are complete. */
export function lackingToDraw(map: LevelMap, routes: RoutesOnLevel): Lacking[] {
  const lacking: Lacking[] = [];
  if (!map.columns) lacking.push('columns');
  if (!map.rows) lacking.push('rows');
  if (!map.rooms.length) lacking.push('rooms');
  if (!map.doors) lacking.push('doors');
  else if (unreachedParts(map, routes).some((part) => part.room !== null)) lacking.push('ways');
  return lacking;
}
