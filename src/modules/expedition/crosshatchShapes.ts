// The floor and the walls of a level that the app draws, as paths (crosshatch-maps CM2, step 2; #1861; page 98). From the
// drawing alone (levelDrawing.ts), so the picture can tell players nothing more than the drawing does.
//   * A wall's thickness lies outside the floor it closes in: it is drawn twice as thick, under the floor (`outer`). A wall
//     with floor on both sides, or inside a square, is drawn over the floor (`inner`).
//   * A cave's wall is wavy, by a wobble that comes from the place alone. Where the cave can be passed, or stands against
//     another floor, its edge stays straight and its corners stay put, so that the way stays open.
//   * A round room is the round in its rectangle, with a short passage from each way in to where the round begins.
// Pure.
import { placed, squareSet, UNIT, type OpenEnd, type SquareSet } from './crosshatchUnits.ts';
import type { LevelDrawing, SquareRun } from './levelDrawing.ts';
import type { SquareRect } from './levelMap.ts';
import { onGridLine, type WallLine } from './wallLines.ts';

type Point = readonly [number, number];

/** The level's parts as paths, in the picture's units. */
export interface CrosshatchShapes {
  /** The whole floor, caves and round rooms in their own shape. */
  floor: string;
  /** The caves and round rooms alone. */
  curved: string;
  /** Walls that close the floor in, and their corners (points, to be drawn with a round cap). */
  outer: string;
  corners: string;
  /** Walls with floor on both sides, and walls inside a square. */
  inner: string;
  ends: OpenEnd[];
  floorSquares: SquareSet;
  /** The squares that their floor covers whole. */
  plainSquares: SquareSet;
}

const text = (n: number) => String(Math.round(n * UNIT * 10) / 10);
const pair = ([x, y]: Point) => `${text(x)} ${text(y)}`;
const line = (from: Point, to: Point) => `M${pair(from)}L${pair(to)}`;
const middleKey = (a: Point, b: Point) => `${(a[0] + b[0]) / 2},${(a[1] + b[1]) / 2}`;

const OUT: Record<LevelDrawing['ends'][number]['to'], Point> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };

/** The open ends, those side by side made one. */
function openEnds(ends: LevelDrawing['ends']): OpenEnd[] {
  const out: OpenEnd[] = [];
  for (const { x, y, to } of [...ends].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const way = OUT[to];
    const beside = out.find((end) => end.out === way && Math.abs(x - end.x) === (way[1] ? end.half + 0.5 : 0) && Math.abs(y - end.y) === (way[0] ? end.half + 0.5 : 0));
    if (beside) [beside.x, beside.y, beside.half] = [beside.x + Math.abs(way[1]) / 2, beside.y + Math.abs(way[0]) / 2, beside.half + 0.5];
    else out.push({ x, y, half: 0.5, out: way });
  }
  return out;
}

/** One edge of a square, the floor on its right, and whether it is drawn wavy. */
interface Edge {
  from: Point;
  to: Point;
  wavy: boolean;
}

/** The edges round a set of squares, end to end: one loop round each part, and one round each hole. */
function loopsOf(squares: SquareSet, wavy: (from: Point, to: Point, outside: Point) => boolean): Edge[][] {
  const from = new Map<string, Edge[]>();
  const [x0, y0, x1, y1] = squares.box;
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1) {
      if (!squares.has(x, y)) continue;
      const sides: [Point, Point, Point][] = [
        [[x, y], [x + 1, y], [x, y - 1]],
        [[x + 1, y], [x + 1, y + 1], [x + 1, y]],
        [[x + 1, y + 1], [x, y + 1], [x, y + 1]],
        [[x, y + 1], [x, y], [x - 1, y]],
      ];
      for (const [a, b, outside] of sides) if (!squares.has(...outside)) from.set(String(a), [...(from.get(String(a)) ?? []), { from: a, to: b, wavy: wavy(a, b, outside) }]);
    }
  const loops: Edge[][] = [];
  for (const starts of from.values())
    while (starts.length) {
      const loop = [starts.pop()!];
      for (;;) {
        const last = loop[loop.length - 1]!;
        const next = from.get(String(last.to))!;
        if (!next.length) break;
        // Two squares that touch at a corner only: turn right, round the same square, so each keeps a loop of its own.
        const right = next.findIndex((edge) => edge.to[0] - edge.from[0] === last.from[1] - last.to[1] && edge.to[1] - edge.from[1] === last.to[0] - last.from[0]);
        loop.push(...next.splice(Math.max(0, right), 1));
      }
      loops.push(loop);
    }
  return loops;
}

/** A straight outline as a path, only its corners written. */
const straightLoop = (loop: readonly Edge[]) => {
  const corners = loop.filter((edge, i) => {
    const before = loop[(i || loop.length) - 1]!;
    return before.to[0] - before.from[0] !== edge.to[0] - edge.from[0] || before.to[1] - before.from[1] !== edge.to[1] - edge.from[1];
  });
  return `M${corners.map((edge) => pair(edge.from)).join('L')}Z`;
};

/** The outline of some squares, with straight edges. */
export const outlineOf = (runs: readonly SquareRun[]) => loopsOf(squareSet(runs), () => false).map(straightLoop).join('');

/** A point on a cave's edge: one that is not free stays put, and the line comes to a corner there. */
interface EdgePoint {
  at: Point;
  free: boolean;
}

/** How far a cave's wall may leave its square's edge, in squares, to each side. */
const WOBBLE = 0.17;
const wobbled = ([x, y]: Point): Point => [x + (placed(x * 8, y * 8, 1) - 0.5) * 2 * WOBBLE, y + (placed(x * 8, y * 8, 2) - 0.5) * 2 * WOBBLE];
const between = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** A line through the points, bent round each free one. It starts at a fixed point, or, all of them free, closes on itself. */
function curveThrough(points: readonly EdgePoint[], closed: boolean): string {
  const next = (i: number) => points[(i + 1) % points.length]!;
  const allFree = points.every(({ free }) => free);
  let path = `M${pair(allFree ? between(points[points.length - 1]!.at, points[0]!.at) : points[0]!.at)}`;
  points.forEach(({ at, free }, i) => {
    if (free) path += `Q${pair(at)} ${pair(next(i).free ? between(at, next(i).at) : next(i).at)}`;
    else if (i > 0 && !points[i - 1]!.free) path += `L${pair(at)}`;
  });
  return closed ? `${path}Z` : path;
}

/** A cave's outline, and the parts of it that are wavy wall, each with its two ends. */
function caveShape(squares: SquareSet, wavy: Parameters<typeof loopsOf>[1]) {
  let floor = '';
  const walls: { d: string; ends: Point[] }[] = [];
  for (const loop of loopsOf(squares, wavy)) {
    // Start at a point that stays put, where there is one.
    const first = loop.findIndex((edge, i) => !edge.wavy || !loop[(i || loop.length) - 1]!.wavy);
    const edges = [...loop.slice(Math.max(0, first)), ...loop.slice(0, Math.max(0, first))];
    const points = edges.flatMap((edge, i): EdgePoint[] => {
      const free = edge.wavy && edges[(i || edges.length) - 1]!.wavy;
      return [{ at: free ? wobbled(edge.from) : edge.from, free }, ...(edge.wavy ? [{ at: wobbled(between(edge.from, edge.to)), free: true }] : [])];
    });
    const outline = curveThrough(points, true);
    floor += outline;
    if (first < 0) {
      walls.push({ d: outline, ends: [] });
      continue;
    }
    // From each fixed point that a wavy part starts at, to the next fixed point.
    points.forEach((point, i) => {
      if (point.free || !points[(i + 1) % points.length]!.free) return;
      const part = [point];
      for (let k = i + 1; part.length === 1 || part[part.length - 1]!.free; k += 1) part.push(points[k % points.length]!);
      walls.push({ d: curveThrough(part, false), ends: [part[0]!.at, part[part.length - 1]!.at] });
    });
  }
  return { floor, walls };
}

const TURN = 2 * Math.PI;

/** A round room: its floor with a short passage at each way in, and its wall. `passed`: the edge has no wall. */
function roundShape({ x0, y0, x1, y1 }: SquareRect, passed: (a: Point, b: Point) => boolean) {
  const [cx, cy, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  const at = (turn: number): Point => [cx + rx * Math.cos(turn), cy + ry * Math.sin(turn)];
  const arc = (from: number, to: number) => `A${text(rx)} ${text(ry)} 0 ${to - from > Math.PI ? 1 : 0} 1 ${pair(at(to))}`;
  let floor = `M${pair(at(0))}${arc(0, Math.PI)}${arc(Math.PI, TURN)}Z`;
  const walls: { d: string; ends: Point[] }[] = [];
  // Where the round is open, by its turn from the east, clockwise.
  const open: [number, number][] = [];
  const sides = [
    { from: x0, to: x1, point: (n: number, deep: number): Point => [n, y0 + deep], turn: (n: number) => -Math.acos((n - cx) / rx), deep: (n: number) => ry - ry * Math.sqrt(1 - ((n - cx) / rx) ** 2) },
    { from: x0, to: x1, point: (n: number, deep: number): Point => [n, y1 - deep], turn: (n: number) => Math.acos((n - cx) / rx), deep: (n: number) => ry - ry * Math.sqrt(1 - ((n - cx) / rx) ** 2) },
    { from: y0, to: y1, point: (n: number, deep: number): Point => [x0 + deep, n], turn: (n: number) => Math.PI - Math.asin((n - cy) / ry), deep: (n: number) => rx - rx * Math.sqrt(1 - ((n - cy) / ry) ** 2) },
    { from: y0, to: y1, point: (n: number, deep: number): Point => [x1 - deep, n], turn: (n: number) => Math.asin((n - cy) / ry), deep: (n: number) => rx - rx * Math.sqrt(1 - ((n - cy) / ry) ** 2) },
  ];
  for (const { from, to, point, turn, deep } of sides)
    for (let a = from; a < to; a += 1) {
      if (!passed(point(a, 0), point(a + 1, 0))) continue;
      let b = a + 1;
      while (b < to && passed(point(b, 0), point(b + 1, 0))) b += 1;
      const inward = Math.max(deep(a), deep(b));
      const corners = [point(a, 0), point(b, 0), point(b, inward), point(a, inward)] as const;
      // Clockwise, as the round is, so that where the two lie on each other they fill, and don't cancel.
      const clockwise = (corners[1][0] - corners[0][0]) * (corners[2][1] - corners[1][1]) - (corners[1][1] - corners[0][1]) * (corners[2][0] - corners[1][0]) > 0;
      floor += `M${(clockwise ? corners : [...corners].reverse()).map(pair).join('L')}Z`;
      for (const n of [a, b]) if (deep(n) > 0) walls.push({ d: line(point(n, 0), point(n, deep(n))), ends: [point(n, 0), point(n, deep(n))] });
      const [first, last] = [turn(a), turn(b)].sort((p, q) => p - q) as [number, number];
      const start = ((first % TURN) + TURN) % TURN;
      const end = start + last - first;
      open.push([start, Math.min(end, TURN)]);
      if (end > TURN) open.push([0, end - TURN]);
      a = b;
    }
  let shut = 0;
  for (const [from, to] of [...open.sort((p, q) => p[0] - q[0]), [TURN, TURN] as const]) {
    if (from - shut > 1e-6) walls.push({ d: `M${pair(at(shut))}${from - shut >= TURN ? arc(0, Math.PI) + arc(Math.PI, TURN) : arc(shut, from)}`, ends: from - shut >= TURN ? [] : [at(shut), at(from)] });
    shut = Math.max(shut, to);
  }
  return { floor, walls };
}

/** The grid-line walls cut into pieces no longer than a square's edge. */
function edgePieces([x0, y0, x1, y1]: WallLine): [Point, Point][] {
  const down = x0 === x1;
  const [from, to] = down ? [Math.min(y0, y1), Math.max(y0, y1)] : [Math.min(x0, x1), Math.max(x0, x1)];
  const stops = [from, ...Array.from({ length: Math.max(0, Math.ceil(to) - Math.floor(from) - 1) }, (_, i) => Math.floor(from) + 1 + i), to];
  const at = (n: number): Point => (down ? [x0, n] : [n, y0]);
  return stops.slice(1).map((stop, i) => [at(stops[i]!), at(stop)]);
}

/** Pieces on the grid's lines, given in order along each line, those that touch made one. */
function joinedPieces(pieces: readonly [Point, Point][]): [Point, Point][] {
  const out: [Point, Point][] = [];
  for (const [from, to] of pieces) {
    const last = out[out.length - 1];
    if (last && last[1][0] === from[0] && last[1][1] === from[1] && (last[0][0] === last[1][0]) === (from[0] === to[0])) last[1] = to;
    else out.push([from, to]);
  }
  return out;
}

/** The level's floor and walls as paths. */
export function crosshatchShapes(drawing: LevelDrawing): CrosshatchShapes {
  const floorSquares = squareSet(drawing.floor);
  const caves = drawing.caves.map(squareSet);
  const { has: isCurved } = squareSet([...drawing.caves.flat(), ...drawing.rounds.flatMap((r) => Array.from({ length: r.y1 - r.y0 }, (_, i): SquareRun => [r.x0, r.y0 + i, r.x1 - r.x0]))]);
  const plainRuns = drawing.floor.flatMap(([x, y, length]) => Array.from({ length }, (_, i): SquareRun => [x + i, y, 1]).filter(([column]) => !isCurved(column, y)));

  const outer: [Point, Point][] = [];
  const inner: [Point, Point][] = [];
  const slanted: [Point, Point][] = [];
  /** The edges with a wall, by their middle: a piece that holds an edge's middle walls it off. */
  const walled = new Set<string>();
  for (const wall of drawing.walls) {
    if (!onGridLine(wall)) {
      slanted.push([[wall[0], wall[1]], [wall[2], wall[3]]]);
      continue;
    }
    for (const [from, to] of edgePieces(wall)) {
      const [x, y] = [Math.floor((from[0] + to[0]) / 2), Math.floor((from[1] + to[1]) / 2)];
      const down = from[0] === to[0];
      const middle = down ? y + 0.5 : x + 0.5;
      if (from[down ? 1 : 0] <= middle && to[down ? 1 : 0] >= middle) walled.add(down ? `${x},${middle}` : `${middle},${y}`);
      const sides = [down ? [x - 1, y] as const : [x, y - 1] as const, [x, y] as const].filter(([sx, sy]) => floorSquares.has(sx, sy));
      if (sides.length !== 1) inner.push([from, to]);
      // A cave's or a round room's own wall is drawn in its shape, below.
      else if (!isCurved(...sides[0]!)) outer.push([from, to]);
    }
  }

  const caveShapes = caves.map((cave) => caveShape(cave, (a, b, outside) => walled.has(middleKey(a, b)) && !floorSquares.has(...outside)));
  const roundShapes = drawing.rounds.map((round) => roundShape(round, (a, b) => !walled.has(middleKey(a, b))));
  const shapes = [...caveShapes, ...roundShapes];
  const straight = joinedPieces(outer);
  const ends = openEnds(drawing.ends);

  // A round cap at each wall's end, but not beside an open end, where a wall that stands alone stops short.
  const beside = new Set(ends.flatMap(({ x, y, half, out: [dx, dy] }) => [-half, half].map((by) => String([x + Math.abs(dy) * by, y + Math.abs(dx) * by]))));
  const met = new Map<string, number>();
  const wallEnds = [...straight.flat(), ...shapes.flatMap(({ walls }) => walls.flatMap((wall) => wall.ends))];
  for (const at of wallEnds) met.set(String(at), (met.get(String(at)) ?? 0) + 1);
  const corners = [...new Map(wallEnds.map((at) => [String(at), at]))].filter(([key]) => !beside.has(key) || met.get(key)! > 1).map(([, at]) => `M${pair(at)}h0`);

  const curved = shapes.map(({ floor }) => floor).join('');
  return {
    floor: outlineOf(plainRuns) + curved,
    curved,
    outer: straight.map(([from, to]) => line(from, to)).join('') + shapes.flatMap(({ walls }) => walls.map(({ d }) => d)).join(''),
    corners: corners.join(''),
    inner: [...joinedPieces(inner), ...slanted].map(([from, to]) => line(from, to)).join(''),
    ends,
    floorSquares,
    plainSquares: squareSet(plainRuns),
  };
}
