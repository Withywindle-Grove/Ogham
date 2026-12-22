// The wall painted over a secret door not found yet in the players' copy of a level's picture (#1593; hard rule 5;
// dungeon-maps story 30): a picture may print a mark at the door ("S", a lighter gap), and a player must not see it.
import type { GridDoor } from './dungeonMaps.ts';

/** A patch of wall over half a secret door: where it is painted, and the canvas transform that brings the wall there. */
export interface WallPatch {
  corners: { x: number; y: number }[];
  transform: [number, number, number, number, number, number];
}

/** A patch's sizes in squares: past the door's end, the strip of wall it takes, and to each side of the line. */
const PATCH = { past: 0.08, strip: 0.08, side: 0.3 } as const;
/** How far past the door's end the strip may start, in squares: the one furthest from a printed grid line is taken. */
const STRIP_STARTS = [0.08, 0.16, 0.24] as const;

/** Where the strip past `from` starts, in squares, so that a grid line's print isn't stretched along the wall. Pure. */
function stripStart(from: readonly [number, number], to: readonly [number, number]): number {
  const axis = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]) ? 0 : 1;
  const outward = Math.sign(from[axis] - to[axis]);
  const clearOfLine = (start: number) => {
    const at = from[axis] + outward * (start + PATCH.strip / 2);
    return Math.abs(at - Math.round(at));
  };
  return STRIP_STARTS.reduce<number>((best, start) => (clearOfLine(start) > clearOfLine(best) ? start : best), STRIP_STARTS[0]);
}

/**
 * The patches that hide secret doors in the copy (#1593; hard rule 5): each half of a door is covered with a thin strip
 * of the picture from just past that end, stretched to the door's middle, so the wall runs on in its own colour and
 * thickness whatever the map's style. Works for a wall at any angle; a door with no length gives none. Pure.
 */
export function wallPatches(doors: readonly Pick<GridDoor, 'line'>[], scale: { x: number; y: number }): WallPatch[] {
  const square = (scale.x + scale.y) / 2;
  const [past, strip, side] = [PATCH.past * square, PATCH.strip * square, PATCH.side * square];
  return doors.flatMap(({ line }) => {
    const [first, last] = [line[0], line[line.length - 1]];
    if (!first || !last) return [];
    return [[first, last] as const, [last, first] as const].flatMap(([end, other]): WallPatch[] => {
      const from = { x: end[0] * scale.x, y: end[1] * scale.y };
      const to = { x: other[0] * scale.x, y: other[1] * scale.y };
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length === 0) return [];
      const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
      const at = (along: number, across: number) => ({ x: from.x + ux * along - uy * across, y: from.y + uy * along + ux * across });
      // Half a pixel past the middle, so the two halves leave no seam.
      const middle = length / 2 + 0.5;
      const stretch = (middle + past) / strip;
      const [a, b, d] = [stretch * ux * ux + uy * uy, (stretch - 1) * ux * uy, stretch * uy * uy + ux * ux];
      const source = at(-stripStart(end, other) * square - strip, 0);
      const target = at(-past, 0);
      return [{
        corners: [at(-past, -side), at(middle, -side), at(middle, side), at(-past, side)],
        transform: [a, b, b, d, target.x - a * source.x - b * source.y, target.y - b * source.x - d * source.y],
      }];
    });
  });
}

/** Paints the patches of `doors` over the picture drawn on `context`, each from the picture itself. */
export function paintWalls(context: CanvasRenderingContext2D, image: ImageBitmap, doors: readonly Pick<GridDoor, 'line'>[], scale: { x: number; y: number }): void {
  for (const patch of wallPatches(doors, scale)) {
    context.save();
    context.beginPath();
    for (const corner of patch.corners) context.lineTo(corner.x, corner.y);
    context.clip();
    context.setTransform(...patch.transform);
    context.drawImage(image, 0, 0);
    context.restore();
  }
}
