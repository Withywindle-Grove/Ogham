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
/** How far past the door's end the strip may start, in squares: see `stripPast`. */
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

/**
 * The strip past the door's end `from`: how far past it starts, in squares, and whether it holds a wall that runs on in
 * the door's line (not another door's print). Of the strips inside the picture, the one furthest from a printed grid
 * line is taken, so that its print isn't stretched along the wall; null when none is inside. Pure.
 */
function stripPast(from: Point, to: Point, door: Line, grid: PatchGrid): { start: number; wall: boolean } | null {
  const length = Math.hypot(from[0] - to[0], from[1] - to[1]);
  const out: Point = [(from[0] - to[0]) / length, (from[1] - to[1]) / length];
  const past = (far: number): Point => [from[0] + out[0] * far, from[1] + out[1] * far];
  const inside = ([x, y]: Point) => x >= 0 && y >= 0 && x <= grid.width && y <= grid.height;
  const axis = Math.abs(out[0]) >= Math.abs(out[1]) ? 0 : 1;
  const toLine = (start: number) => {
    const at = past(start + PATCH.strip / 2)[axis];
    return Math.abs(at - Math.round(at));
  };
  const start = STRIP_STARTS.filter((s) => inside(past(s + PATCH.strip))).sort((a, b) => toLine(b) - toLine(a))[0];
  if (start === undefined) return null;
  const middle = past(start + PATCH.strip / 2);
  return { start, wall: passes(grid.walls, middle, out) && !passes(grid.doors.filter((d) => d !== door), middle) };
}

/**
 * The patches that hide secret doors in the copy (#1593; hard rule 5): each half of a door is covered with a thin strip
 * of the picture from just past that end, stretched to the door's middle, so the wall runs on in its own colour and
 * thickness whatever the map's style. Where no wall runs on past that end (a corner, the picture's edge, another door),
 * the other end's strip covers both halves; where neither end has one, the end's own ground does. Works for a wall at
 * any angle; a door with no length gives none. Pure.
 */
export function wallPatches(doors: readonly Line[], scale: { x: number; y: number }, grid: PatchGrid): WallPatch[] {
  const square = (scale.x + scale.y) / 2;
  const [past, strip, side] = [PATCH.past * square, PATCH.strip * square, PATCH.side * square];
  return doors.flatMap((door) => {
    const [first, last] = [door.line[0], door.line[door.line.length - 1]];
    if (!first || !last || (first[0] === last[0] && first[1] === last[1])) return [];
    return [[first, last] as const, [last, first] as const].flatMap(([end, other]): WallPatch[] => {
      const from = { x: end[0] * scale.x, y: end[1] * scale.y };
      const to = { x: other[0] * scale.x, y: other[1] * scale.y };
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
      const at = (along: number, across: number) => ({ x: from.x + ux * along - uy * across, y: from.y + uy * along + ux * across });
      const own = stripPast(end, other, door, grid);
      const far = stripPast(other, end, door, grid);
      // Where the strip starts, along the door from this end.
      const ownAt = own && -(own.start * square) - strip;
      const farAt = far && length + far.start * square;
      const start = own?.wall ? ownAt : far?.wall ? farAt : (ownAt ?? farAt);
      if (start === null) return [];
      // Half a pixel past the middle, so the two halves leave no seam.
      const middle = length / 2 + 0.5;
      const stretch = (middle + past) / strip;
      const [a, b, d] = [stretch * ux * ux + uy * uy, (stretch - 1) * ux * uy, stretch * uy * uy + ux * ux];
      const source = at(start, 0);
      const target = at(-past, 0);
      return [{
        corners: [at(-past, -side), at(middle, -side), at(middle, side), at(-past, side)],
        transform: [a, b, b, d, target.x - a * source.x - b * source.y, target.y - b * source.x - d * source.y],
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
