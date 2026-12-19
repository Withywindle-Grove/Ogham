// The fog on a level's grid (dungeon-maps DM5; dxa-2, dxa-10; #958). Each move clears squares: from each square of
// its path, the squares in sight within the party's light radius, the file's walls and closed doors blocking sight;
// the whole outline of any room the path enters; with no light, the path's own squares only. Explored stays explored:
// only the squares not cleared before come back. Pure: a level's grid in, squares out. Sight reads `canStep`
// (gridPath.ts, #957): a square is in sight when the straight line of squares to it can be walked, a closed door
// counting as a wall (dm-f-1, docs/09-new/dm-f-958-fog-logic.md).
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { canStep, openGrid, type OpenGrid } from './gridPath.ts';
import type { LevelRoom } from './levelMap.ts';

/** A level's grid as sight reads it: its size, its walls, and its doors with whether each is closed. */
export interface SightShape {
  width: number;
  height: number;
  walls: readonly Pick<GridWall, 'line'>[];
  doors: readonly Pick<GridDoor, 'line' | 'closed'>[];
}

/** The grid sight walks: walls and closed doors shut it; an open door does not. Build it once a level. */
export function sightGrid(level: SightShape): OpenGrid {
  return openGrid({ width: level.width, height: level.height, walls: [...level.walls, ...level.doors.filter((door) => door.closed)] });
}

/** What one move clears. */
export interface FogMove {
  /** The level's sight grid (`sightGrid`). */
  sight: OpenGrid;
  /** The level's rooms (the pack's outlines, `readLevelMap`). */
  rooms: readonly Pick<LevelRoom, 'squares'>[];
  /** The path's squares, the start included. */
  path: readonly Square[];
  /** How far the party sees, in squares (`sightRadius`); null: no light, the path's own squares only. */
  radius: number | null;
  /** The squares the group has explored on this level already. */
  explored: readonly Square[];
}

/** The squares a move clears that were not explored before, in the order found: the path's own, then those in sight
 *  within the radius (counted in squares as a move counts them: a slanted square is one, dm-f-1), then the rooms the
 *  path enters, whole. A square off the grid is left out.
 *
 *  In sight: a square k squares away is seen when the square one before it on the straight line from the viewer
 *  (rounded to the grid) is seen and the step between them is open (`canStep`: no wall or closed door, and a slanted
 *  step never past a wall's end, dm-e-1). Rings are walked outwards, so each square is asked once per viewer. */
export function fogCleared({ sight, rooms, path, radius, explored }: FogMove): Square[] {
  const { width, height } = sight;
  const seen = new Uint8Array(width * height);
  const onGrid = ([x, y]: Square) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height;
  for (const square of explored) if (onGrid(square)) seen[square[1] * width + square[0]] = 1;
  const cleared: Square[] = [];
  const clear = (x: number, y: number) => {
    if (seen[y * width + x]) return;
    seen[y * width + x] = 1;
    cleared.push([x, y]);
  };
  const walked = path.filter(onGrid);
  for (const [x, y] of walked) clear(x, y);
  const reach = radius !== null && radius > 0 ? Math.floor(radius) : 0;
  if (reach > 0) {
    // lit[i] === the viewer's number: square i is in sight of that viewer (no clearing between viewers).
    const lit = new Int32Array(width * height);
    walked.forEach((from, viewer) => {
      const mark = viewer + 1;
      const [fx, fy] = from;
      lit[fy * width + fx] = mark;
      for (let k = 1; k <= reach; k += 1)
        for (let dy = -k; dy <= k; dy += 1) {
          const y = fy + dy;
          if (y < 0 || y >= height) continue;
          const edge = dy === -k || dy === k;
          for (let dx = -k; dx <= k; dx += edge ? 1 : 2 * k) {
            const x = fx + dx;
            if (x < 0 || x >= width) continue;
            const px = fx + Math.round((dx * (k - 1)) / k);
            const py = fy + Math.round((dy * (k - 1)) / k);
            if (lit[py * width + px] !== mark || !canStep(sight, [px, py], [x, y])) continue;
            lit[y * width + x] = mark;
            clear(x, y);
          }
        }
    });
  }
  for (const room of rooms) {
    const entered = room.squares.some((r) => walked.some(([x, y]) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1));
    if (!entered) continue;
    for (const r of room.squares)
      for (let y = Math.max(0, r.y0); y < Math.min(height, r.y1); y += 1) for (let x = Math.max(0, r.x0); x < Math.min(width, r.x1); x += 1) clear(x, y);
  }
  return cleared;
}

/** A light type's `radius` read to feet: a whole number, with "ft", "feet", "foot" or ' after it or nothing ("30 ft");
 *  words ("as far as the hand") are no radius. */
export function radiusFeet(text: string | null): number | null {
  const match = text === null ? null : /^\s*(\d+)\s*(?:ft\.?|feet|foot|')?\s*$/i.exec(text);
  return match ? Number(match[1]) : null;
}

/** How far the party sees, in whole squares: the brightest of the lit lights the group carries (each light type's
 *  `radius` text), its feet over a square's feet, rounded down (dm-f-2). Null with no lit light or none with a radius
 *  read in feet. Dark sight has no pack field yet, so only light counts (11, G-302). */
export function sightRadius(litRadii: readonly (string | null)[], squareFeet: number): number | null {
  const feet = litRadii.map(radiusFeet).filter((f): f is number => f !== null && f > 0);
  if (!feet.length || !(squareFeet > 0)) return null;
  const squares = Math.floor(Math.max(...feet) / squareFeet);
  return squares > 0 ? squares : null;
}
