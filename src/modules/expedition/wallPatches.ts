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
const times = ([x, y]: Point, by: number): Point => [x * by, y * by];

/** How far from a strip's middle a wall or door may be drawn and still count as there, in squares. */
const NEAR = 0.35;
/** How far from the door's line a wall that meets its end is drawn again, in squares: the door's own wall keeps its middle. */
const CORE = 0.04;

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

/** How many squares along the wall a whole piece of it is looked for. */
const MOVES = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6] as const;

/**
 * Each side of the door covered with a whole piece of its own wall from some squares along, moved by whole squares, so
 * the grid lines that meet the wall stay as they are and nothing says where the door is (#1816). Only for a door along
 * the grid's lines in a wall that runs on past both its ends; a side has none where every such piece near by has a door
 * in it or a wall that turns away on that side. Pure.
 */
function movedAlong(from: Point, line: Point, length: number, door: Line, scale: { x: number; y: number }, grid: PatchGrid): WallPatch[] {
  if (line[0] !== 0 && line[1] !== 0) return [];
  const across: Point = [-line[1], line[0]];
  const at = (along: number, beside: number): Point => [from[0] + line[0] * along + across[0] * beside, from[1] + line[1] * along + across[1] * beside];
  const stops = [-0.1, ...Array.from({ length: Math.ceil(length * 2) + 1 }, (_, i) => Math.min(length, i / 2)), length + 0.1];
  const others = grid.doors.filter((d) => d !== door);
  /** Whether the wall runs plain, `by` squares along, with no wall turning away on `side`. */
  const plain = (by: number, side: number) =>
    stops.every((s) => {
      const on = at(by + s, 0);
      const itself = by === 0 && s >= 0 && s <= length;
      const inside = on[0] >= 0 && on[1] >= 0 && on[0] <= grid.width && on[1] <= grid.height;
      return inside && (itself || passes(grid.walls, on, line)) && !passes(by === 0 ? others : grid.doors, on) && !passes(grid.walls, at(by + s, side * 0.7), across);
    });
  return [1, -1].flatMap((side): WallPatch[] => {
    const by = plain(0, side) ? MOVES.find((m) => plain(m, side)) : undefined;
    if (by === undefined) return [];
    const corner = (along: number, beside: number) => {
      const [x, y] = at(along, beside * side);
      return { x: x * scale.x, y: y * scale.y };
    };
    const [start, end] = [-PATCH.past, length + PATCH.past];
    return [
      {
        // A little past the wall's middle, so the two sides leave no seam.
        corners: [corner(start, -0.02), corner(end, -0.02), corner(end, PATCH.side), corner(start, PATCH.side)],
        transform: [1, 0, 0, 1, Math.round(-by * line[0] * scale.x), Math.round(-by * line[1] * scale.y)],
      },
    ];
  });
}

/** The strips of the walls that meet the door's end and turn away from its line, each past the patches' own reach. Pure. */
function stripsTurned(end: Point, across: Point, door: Line, grid: PatchGrid): Strip[] {
  return [across, times(across, -1)].flatMap((way) => {
    const strip = stripPast([end[0] + way[0] * PATCH.side, end[1] + way[1] * PATCH.side], way, door, grid);
    return strip?.wall ? [strip] : [];
  });
}

/**
 * A strip painted over a box: the box runs from `at` along `run`, `length` long, from `sides[0]` to `sides[1]` beside
 * it. The strip is stretched to that length; what lies beside it in the picture on the side `beside` points to goes to
 * the side `to` points to. Worked out in squares: a picture's two scales differ by less than a pixel a square. Pure.
 */
function paintStrip(
  strip: Strip,
  box: { at: Point; run: Point; length: number; sides: readonly [number, number] },
  [beside, to]: readonly [Point, Point],
  scale: { x: number; y: number },
): WallPatch {
  const { at, run, length, sides } = box;
  const p = strip.along;
  const stretch = length / PATCH.strip;
  const [a, b, c, d] = [
    stretch * run[0] * p[0] + to[0] * beside[0],
    stretch * run[1] * p[0] + to[1] * beside[0],
    stretch * run[0] * p[1] + to[0] * beside[1],
    stretch * run[1] * p[1] + to[1] * beside[1],
  ];
  const corner = (along: number, across: number) => ({ x: (at[0] + run[0] * along - run[1] * across) * scale.x, y: (at[1] + run[1] * along + run[0] * across) * scale.y });
  const source = { x: strip.at[0] * scale.x, y: strip.at[1] * scale.y };
  return {
    corners: [corner(0, sides[0]), corner(length, sides[0]), corner(length, sides[1]), corner(0, sides[1])],
    transform: [a, b, c, d, at[0] * scale.x - a * source.x - c * source.y, at[1] * scale.y - b * source.x - d * source.y],
  };
}

/**
 * The patches that hide secret doors in the copy (#1593; hard rule 5): a whole piece of the same wall on each side that
 * has one (`movedAlong`); elsewhere each half of a door is covered with a thin strip
 * of the picture from just past that end, stretched to the door's middle, so the wall runs on in its own colour and
 * thickness whatever the map's style. Where no wall runs on past that end (a corner, the picture's edge, another door),
 * the strip past the other end covers both halves; where neither end has one (a corridor's end), a strip of a wall that
 * turns away there, turned into the door's line with the corridor's side kept on the corridor's side; with no wall at
 * all, the end's own ground. Then each wall that turns away at an end is drawn again up to the door's line, where the
 * halves lie over it. Works for a wall at any angle; a door with no length gives none. Pure.
 */
export function wallPatches(doors: readonly Line[], scale: { x: number; y: number }, grid: PatchGrid): WallPatch[] {
  return doors.flatMap((door) => {
    const [first, last] = [door.line[0], door.line[door.line.length - 1]];
    if (!first || !last || (first[0] === last[0] && first[1] === last[1])) return [];
    const length = Math.hypot(last[0] - first[0], last[1] - first[1]);
    const line: Point = [(last[0] - first[0]) / length, (last[1] - first[1]) / length];
    const across: Point = [-line[1], line[0]];
    const moved = movedAlong(first, line, length, door, scale, grid);
    if (moved.length === 2) return moved;
    // Each end: the way to the other end, the strip past it and the walls that turn away there.
    const ends = [[first, line] as const, [last, times(line, -1)] as const].map(([at, inward]) => ({
      at,
      inward,
      past: stripPast(at, times(inward, -1), door, grid),
      turned: stripsTurned(at, across, door, grid),
    }));
    const straightWall = ends.some((end) => end.past?.wall);
    const halves = ends.flatMap((end, i): WallPatch[] => {
      const other = ends[1 - i]!;
      const straight = [end.past, other.past].find((s) => s?.wall);
      const corner = [end, other].find((e) => e.turned.length > 0);
      const strip = straight ?? corner?.turned[0] ?? end.past ?? other.past;
      if (!strip) return [];
      // Past the door's end only where its own wall runs on: elsewhere that is another wall's place, or a plain door's.
      const past = strip === end.past ? PATCH.past : 0;
      const start = times(end.inward, -past);
      const box = {
        at: [end.at[0] + start[0], end.at[1] + start[1]] as const,
        run: end.inward,
        // Half a pixel past the middle at least, so the two halves leave no seam.
        length: length / 2 + past + Math.max(0.01, 0.5 / Math.min(scale.x, scale.y)),
        sides: [-PATCH.side, PATCH.side] as const,
      };
      return [paintStrip(strip, box, corner && strip === corner.turned[0] ? [corner.inward, strip.along] : [across, across], scale)];
    });
    // Where the halves are a turned wall themselves, only the walls on their own side: the others' ground would cut them.
    const again = ends.flatMap((end) =>
      (straightWall ? end.turned : end.turned.slice(0, 1)).map((strip) => {
        const at = [end.at[0] + strip.along[0] * CORE, end.at[1] + strip.along[1] * CORE] as const;
        return paintStrip(strip, { at, run: strip.along, length: PATCH.side - CORE, sides: [-PATCH.past, PATCH.past] }, [line, line], scale);
      }),
    );
    return [...halves, ...again, ...moved];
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
