// The wall painted over a secret door not found yet in the players' copy of a level's picture (#1593; hard rule 5;
// dungeon-maps story 30): a picture may print a mark at the door ("S", a lighter gap), and a player must not see it.
import type { GridDoor, GridWall } from './dungeonMaps.ts';

/** A patch of wall over half a secret door: where it is painted, and the canvas transform that brings the wall there. */
export interface WallPatch {
  corners: { x: number; y: number }[];
  transform: [number, number, number, number, number, number];
}

/** A patch's sizes in squares: past the door's end, the strip of wall it takes, and to each side of the line. */
const PATCH = { past: 0.08, strip: 0.08, side: 0.3 } as const;
/** How far past the door's end a strip may start, in squares: see `stripPast`. */
const STRIP_STARTS = [0.08, 0.16, 0.24] as const;

/** What the patches look at besides the door: the grid's size, its walls and all its doors (`GridDoor`, `GridWall`). */
export interface PatchGrid {
  width: number;
  height: number;
  walls: readonly Pick<GridWall, 'line'>[];
  doors: readonly Pick<GridDoor, 'line'>[];
}
type Point = readonly [number, number];
type Line = Pick<GridDoor, 'line'>;

/** How far from a strip's middle a wall or door may be drawn and still count as there, in squares. */
const NEAR = 0.35;

/** Whether one of `lines` passes near `at`, running the way `along` points when it is given. Pure. */
function passes(lines: readonly Line[], at: Point, along?: Point): boolean {
  return lines.some(({ line }) =>
    line.some((b, i) => {
      const a = line[i - 1];
      if (!a) return false;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const length = Math.hypot(dx, dy);
      if (length === 0 || (along && Math.abs(dx * along[1] - dy * along[0]) > 0.3 * length)) return false;
      const reach = ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / length ** 2;
      const t = Math.min(1, Math.max(0, reach));
      // A wall must run on past the strip, not only end near it.
      if (along && Math.abs(reach - t) * length > 0.1) return false;
      return Math.hypot(at[0] - a[0] - t * dx, at[1] - a[1] - t * dy) <= NEAR;
    }),
  );
}

/** Where a strip of the picture is taken: its near end, the way it runs, and whether it holds a wall running that way. */
interface Strip {
  at: Point;
  along: Point;
  wall: boolean;
}

/**
 * The strip past `from`, further along the way `along` points. Of the strips inside the picture, one that holds a wall
 * running on that way (not another door's print), then the one furthest from a printed grid line, so that its print
 * isn't stretched along the wall; null when none is inside. Pure.
 */
function stripPast(from: Point, along: Point, door: Line, grid: PatchGrid): Strip | null {
  const past = (far: number): Point => [from[0] + along[0] * far, from[1] + along[1] * far];
  const inside = ([x, y]: Point) => x >= 0 && y >= 0 && x <= grid.width && y <= grid.height;
  const axis = Math.abs(along[0]) >= Math.abs(along[1]) ? 0 : 1;
  const others = grid.doors.filter((d) => d !== door);
  const strips = STRIP_STARTS.filter((start) => inside(past(start + PATCH.strip))).map((start) => {
    const middle = past(start + PATCH.strip / 2);
    return { at: past(start), along, wall: passes(grid.walls, middle, along) && !passes(others, middle), clear: Math.abs(middle[axis] - Math.round(middle[axis])) };
  });
  return strips.sort((a, b) => Number(b.wall) - Number(a.wall) || b.clear - a.clear)[0] ?? null;
}

/**
 * A strip of a wall that meets the door's end and turns away from its line (a door across a corridor's end), taken
 * past the patch's own reach; null when none does. Pure.
 */
function stripTurned(end: Point, across: Point, door: Line, grid: PatchGrid): Strip | null {
  for (const way of [across, [-across[0], -across[1]] as const]) {
    const strip = stripPast([end[0] + way[0] * PATCH.side, end[1] + way[1] * PATCH.side], way, door, grid);
    if (strip?.wall) return strip;
  }
  return null;
}

/**
 * The patches that hide secret doors in the copy (#1593; hard rule 5): each half of a door is covered with a thin strip
 * of the picture from just past that end, stretched to the door's middle, so the wall runs on in its own colour and
 * thickness whatever the map's style. Where no wall runs on past that end (a corner, the picture's edge, another door),
 * the strip past the other end covers both halves; where neither end has one (a corridor's end), a strip of the wall
 * that turns away there, turned into the door's line with the corridor's side kept on the corridor's side; with no wall
 * at all, the end's own ground. Works for a wall at any angle; a door with no length gives none. Pure.
 */
export function wallPatches(doors: readonly Line[], scale: { x: number; y: number }, grid: PatchGrid): WallPatch[] {
  const square = (scale.x + scale.y) / 2;
  return doors.flatMap((door) => {
    const [first, last] = [door.line[0], door.line[door.line.length - 1]];
    if (!first || !last || (first[0] === last[0] && first[1] === last[1])) return [];
    return [[first, last] as const, [last, first] as const].flatMap(([end, other]): WallPatch[] => {
      const length = Math.hypot(other[0] - end[0], other[1] - end[1]);
      const u: Point = [(other[0] - end[0]) / length, (other[1] - end[1]) / length];
      const v: Point = [-u[1], u[0]];
      const own = stripPast(end, [-u[0], -u[1]], door, grid);
      const far = stripPast(other, u, door, grid);
      const turnedHere = stripTurned(end, v, door, grid);
      const strip = [own, far, turnedHere, stripTurned(other, v, door, grid)].find((s) => s?.wall) ?? own ?? far;
      if (!strip) return [];
      // Past the door's end only where its own wall runs on: elsewhere that is another wall's, or a plain door's.
      const past = strip === own ? PATCH.past : 0;
      // Half a pixel past the middle, so the two halves leave no seam.
      const middle = length / 2 + 0.5 / square;
      const at = (along: number, across: number) => ({ x: (end[0] + u[0] * along + v[0] * across) * scale.x, y: (end[1] + u[1] * along + v[1] * across) * scale.y });
      // The strip's length is stretched along the door; what lies beside it (`beside`) goes beside the door (`to`).
      const p = strip.along;
      const turned = Math.abs(p[0] * u[0] + p[1] * u[1]) < 0.5;
      const into: Point = strip === turnedHere ? u : [-u[0], -u[1]];
      const [beside, to] = turned ? [into, p] : [v, v];
      const stretch = (middle + past) / PATCH.strip;
      const way: Point = turned || strip === far ? u : [-u[0], -u[1]];
      const [a, b, c, d] = [
        stretch * way[0] * p[0] + to[0] * beside[0],
        stretch * way[1] * p[0] + to[1] * beside[0],
        stretch * way[0] * p[1] + to[0] * beside[1],
        stretch * way[1] * p[1] + to[1] * beside[1],
      ];
      // The strip's near end goes to the patch's start when it is drawn towards the middle, else to the middle.
      const target = at(way === u ? -past : middle, 0);
      const source = { x: strip.at[0] * scale.x, y: strip.at[1] * scale.y };
      const side = PATCH.side;
      return [{
        corners: [at(-past, -side), at(middle, -side), at(middle, side), at(-past, side)],
        transform: [a, b, c, d, target.x - a * source.x - c * source.y, target.y - b * source.x - d * source.y],
      }];
    });
  });
}

/** Paints the patches of `doors` over the picture drawn on `context`, each from the picture itself. */
export function paintWalls(context: CanvasRenderingContext2D, image: ImageBitmap, doors: readonly Line[], scale: { x: number; y: number }, grid: PatchGrid): void {
  for (const patch of wallPatches(doors, scale, grid)) {
    context.save();
    context.beginPath();
    for (const corner of patch.corners) context.lineTo(corner.x, corner.y);
    context.clip();
    context.setTransform(...patch.transform);
    context.drawImage(image, 0, 0);
    context.restore();
  }
}
