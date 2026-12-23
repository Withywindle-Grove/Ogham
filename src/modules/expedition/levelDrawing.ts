// The known part of a level that the app draws (crosshatch-maps CM2, step 1; #1860; hard rule 5): the level's stored
// grid and the pack's squares in, a drawing out that holds only what the viewer may know. The players' drawing leaves the
// GM's device, so it says nothing of the rest: it is the drawing of the same level without its hidden ways and what lies
// behind them. It has no room's number and no door, and marks no square hidden or blank.
//   * The floor is what can be walked to from the rooms, the corridors and the ways in, through every door, by the stored
//     grid, so that the drawing and the marker agree.
//   * A door hidden from the viewer is a wall that runs on unbroken. Any other door is a gap in the wall, for the map
//     draws doors itself: an edge of the floor with neither a wall nor an open end has a door.
//   * Players see steps only where a way they may know uses them. A feature shows once all of its squares
//     are known: one that lies half in the dark would tell of the rest.
//   * A map file's wall may stand inside a square: players get the part that the square's middle looks onto, not what
//     stands behind another wall or a hidden door.
// Pure. The picture (hatch, colours, dots) is made from the drawing (step 2, #1861).
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { canStep, openGrid, segmentsMeet, walkGrid } from './gridPath.ts';
import { wallPieces } from './levelFile.ts';
import type { LevelFeature, LevelMap, LevelStair, SquareRect } from './levelMap.ts';
import { featureSquares, levelParts, levelSteps, partHolds, type WayOnLevel } from './levelSquares.ts';
import type { SquarePoint } from './vttReader.ts';

type Side = LevelStair['down'];
/** Squares side by side on one row: the first one's column and row, then how many. */
export type SquareRun = readonly [x: number, y: number, length: number];
/** A straight wall, end to end, in squares from the grid's top-left. */
export type WallLine = readonly [x0: number, y0: number, x1: number, y1: number];

/** What a viewer may know of a level, as plain data. */
export interface LevelDrawing {
  floor: SquareRun[];
  walls: WallLine[];
  /** The known squares of each cave. */
  caves: SquareRun[][];
  /** The round rooms known whole; one known in part has straight walls. */
  rounds: SquareRect[];
  /** Where the floor goes on into a part the viewer doesn't know: the edge's middle, and the side it goes on to. */
  ends: { x: number; y: number; to: Side }[];
  stairs: { squares: SquareRect; down: Side | null }[];
  features: ({ kind: LevelFeature['kind'] } & ({ at: SquarePoint } | { squares: SquareRect }))[];
}

/** The level as stored: its grid, and what the pack writes of its squares and ways. */
export interface DrawnLevel {
  grid: { width: number; height: number; walls: readonly Pick<GridWall, 'line'>[]; doors: readonly Pick<GridDoor, 'line'>[] };
  map: Pick<LevelMap, 'rooms' | 'corridors' | 'stairs' | 'features'>;
  /** `hidden` here: and not shown to players yet. */
  ways: readonly WayOnLevel[];
}

/**
 * Who looks: the GM knows it all. Players know the squares given (explored or revealed; for a whole level,
 * `openSquares`), and not the doors in `unfound`, the secret ones not found yet (their index in the grid's doors).
 */
export type DrawingViewer = { kind: 'gm' } | { kind: 'players'; known: readonly Square[]; unfound: ReadonlySet<number> };

const AROUND: readonly { side: Side; dx: number; dy: number }[] = [
  { side: 'north', dx: 0, dy: -1 },
  { side: 'east', dx: 1, dy: 0 },
  { side: 'south', dx: 0, dy: 1 },
  { side: 'west', dx: -1, dy: 0 },
];

/** The squares of a rectangle, row by row, cut at the grid's edge. */
const squaresIn = (r: SquareRect, grid: { width: number; height: number }): Square[] => {
  const out: Square[] = [];
  for (let y = Math.max(0, r.y0); y < Math.min(r.y1, grid.height); y += 1) for (let x = Math.max(0, r.x0); x < Math.min(r.x1, grid.width); x += 1) out.push([x, y]);
  return out;
};

/** To a hundredth of a square, so that how a file cuts or rounds a slanted wall doesn't show; never -0. */
const fine = (n: number) => Math.round(n * 100) / 100 + 0;
/** How far a point may lie from a line, in squares, and still be on it: a file's numbers are rounded. */
const NEAR = 0.005;

type Point = readonly [number, number];
const startOf = ([x, y]: WallLine): Point => [x, y];
const endOf = ([, , x, y]: WallLine): Point => [x, y];
const apart = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** Whether a point lies on the line through a and b, past their ends too. */
const isOn = ([x, y]: Point, a: Point, b: Point) => Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) <= NEAR * apart(a, b);

/** A run of wall: its two ends, and every joint in it. */
interface WallRun {
  ends: readonly [Point, Point];
  joints: Point[];
}

/** Two runs made one, when they lie on one line and touch; else null. */
function oneRun(a: WallRun, b: WallRun): WallRun | null {
  // The line between the two ends furthest apart: a short piece's own turn says little once it is rounded.
  const four = [...a.ends, ...b.ends];
  let ends = a.ends;
  for (const p of four) for (const q of four) if (apart(p, q) > apart(...ends)) ends = [p, q];
  const [from, to] = ends;
  if (![...four, ...a.joints, ...b.joints].every((point) => isOn(point, from, to))) return null;
  // Together no longer than end to end: no gap between them.
  return apart(from, to) <= apart(...a.ends) + apart(...b.ends) + NEAR ? { ends, joints: [...a.joints, ...b.joints, ...four] } : null;
}

const inOrder = (a: WallLine, b: WallLine) => a[1] - b[1] || a[0] - b[0] || a[3] - b[3] || a[2] - b[2];

/** The lines, each run of them that lies end to end made one, so that no joint shows where a door is hidden. */
function joinedLines(lines: readonly WallLine[]): WallLine[] {
  // On the grid's lines: the runs of each line, from its first point on.
  const onGridLine = (line: WallLine) => (line[0] === line[2] && Number.isInteger(line[0])) || (line[1] === line[3] && Number.isInteger(line[1]));
  const spans = new Map<string, [number, number][]>();
  for (const [x0, y0, x1, y1] of lines.filter(onGridLine)) {
    const key = x0 === x1 ? `x${x0}` : `y${y0}`;
    const span: [number, number] = x0 === x1 ? [Math.min(y0, y1), Math.max(y0, y1)] : [Math.min(x0, x1), Math.max(x0, x1)];
    const there = spans.get(key);
    if (there) there.push(span);
    else spans.set(key, [span]);
  }
  const out: WallLine[] = [];
  for (const [key, on] of spans) {
    const at = Number(key.slice(1));
    const runs: [number, number][] = [];
    for (const [from, to] of on.sort((a, b) => a[0] - b[0])) {
      const last = runs.at(-1);
      if (last && from <= last[1] + NEAR) last[1] = Math.max(last[1], to);
      else runs.push([from, to]);
    }
    for (const [from, to] of runs) out.push(key.startsWith('x') ? [at, from, at, to] : [from, at, to, at]);
  }
  // A file's other walls: each piece joins the runs it lies on.
  let others: WallRun[] = [];
  for (const line of lines.filter((l) => !onGridLine(l)).sort(inOrder)) {
    let run: WallRun = { ends: [startOf(line), endOf(line)], joints: [] };
    for (let joined = true; joined; ) {
      joined = false;
      const apartFromIt: WallRun[] = [];
      for (const other of others) {
        const one = oneRun(run, other);
        if (one) [run, joined] = [one, true];
        else apartFromIt.push(other);
      }
      others = apartFromIt;
    }
    others.push(run);
  }
  for (const { ends: [a, b] } of others) out.push([...a, ...b]);
  return out
    .map(([x0, y0, x1, y1]): WallLine => [fine(x0), fine(y0), fine(x1), fine(y1)])
    // The order of its two ends is settled once they are rounded, so that it tells nothing either.
    .map((line): WallLine => (line[0] < line[2] || (line[0] === line[2] && line[1] < line[3]) ? line : [...endOf(line), ...startOf(line)]))
    .filter(([x0, y0, x1, y1]) => x0 !== x1 || y0 !== y1)
    .sort(inOrder);
}

/** Every square that can be walked to from a room, a corridor or a way in, doors open, as a flag a square. */
function floorOf({ grid, map, ways }: DrawnLevel): Uint8Array {
  const { width, height } = grid;
  const open = openGrid(grid);
  const floor = new Uint8Array(width * height);
  const queue: Square[] = [];
  const reach = (square: Square) => {
    const [x, y] = square;
    if (x >= width || y >= height || floor[y * width + x]) return;
    floor[y * width + x] = 1;
    queue.push(square);
  };
  for (const part of levelParts(map)) part.squares.flatMap((r) => squaresIn(r, grid)).forEach(reach);
  for (const way of ways) reach([way.x, way.y]);
  for (let from = queue.pop(); from; from = queue.pop())
    for (let dy = -1; dy <= 1; dy += 1)
      for (let dx = -1; dx <= 1; dx += 1) {
        const to: Square = [from[0] + dx, from[1] + dy];
        if (canStep(open, from, to)) reach(to);
      }
  return floor;
}

/** The known floor's edges: where a wall stands before what the viewer doesn't know, and where the floor goes on. */
function edgesOf(grid: DrawnLevel['grid'], unfound: ReadonlySet<number>, floor: readonly SquareRun[], knows: (square: Square) => boolean) {
  const walked = walkGrid(grid, unfound);
  const doorways = openGrid({ width: grid.width, height: grid.height, walls: grid.doors.filter((_, i) => !unfound.has(i)) });
  const walls = new Map<string, WallLine>();
  const ends: LevelDrawing['ends'] = [];
  for (const [first, y, length] of floor)
    for (let x = first; x < first + length; x += 1)
      for (const { side, dx, dy } of AROUND) {
        const to: Square = [x + dx, y + dy];
        if (knows(to)) continue;
        const middle = { x: x + (1 + dx) / 2, y: y + (1 + dy) / 2 };
        if (!canStep(walked, [x, y], to)) walls.set(`${middle.x},${middle.y}`, dx ? [middle.x, y, middle.x, y + 1] : [x, middle.y, x + 1, middle.y]);
        else if (canStep(doorways, [x, y], to)) ends.push({ ...middle, to: side });
      }
  return { walls, ends };
}

/**
 * The walls between known squares, and a file's walls off the grid's lines, as they are stored; a door not found is one.
 * `edges`: the edges that have their wall already. `all`: the GM, who sees what stands behind a wall too.
 */
function wallsWithin(grid: DrawnLevel['grid'], unfound: ReadonlySet<number>, edges: ReadonlySet<string>, knows: (square: Square) => boolean, all: boolean): WallLine[] {
  const stored = [...grid.walls, ...grid.doors.filter((_, i) => unfound.has(i))].flatMap(({ line }) =>
    line.slice(1).map(([x, y], i) => ({ from: { x: line[i]![0], y: line[i]![1] }, to: { x, y } })),
  );
  const pieces = wallPieces(stored, grid.width, grid.height).map(({ line, squares }): { line: WallLine; squares: readonly Square[] } => ({ line: [line[0]![0], line[0]![1], line[1]![0], line[1]![1]], squares }));
  const inSquare = new Map<string, WallLine[]>();
  for (const { line, squares } of pieces)
    for (const square of squares) {
      const there = inSquare.get(String(square));
      if (there) there.push(line);
      else inSquare.set(String(square), [line]);
    }
  /** Whether a square's middle looks onto a wall, up to just before it: another wall may start there. The wall's own line hides none of it, also where it runs through the middle. */
  const faces = ([x, y]: Square, line: WallLine) => {
    const middle: Point = [x + 0.5, y + 0.5];
    const target: Point = [(line[0] + line[2]) / 2, (line[1] + line[3]) / 2];
    const short = 1 - 1e-6;
    const before: Point = [middle[0] + (target[0] - middle[0]) * short, middle[1] + (target[1] - middle[1]) * short];
    return !inSquare.get(String([x, y]))!.some((other) => {
      const [a, b] = [startOf(other), endOf(other)];
      return !(isOn(middle, a, b) && isOn(target, a, b)) && !(isOn(startOf(line), a, b) && isOn(endOf(line), a, b)) && segmentsMeet(...middle, ...before, ...other);
    });
  };
  return pieces.flatMap(({ line, squares }) => {
    const [x0, y0, x1, y1] = line;
    const edge = x0 === x1 && Number.isInteger(x0) ? `${x0},${Math.floor((y0 + y1) / 2) + 0.5}` : y0 === y1 && Number.isInteger(y0) ? `${Math.floor((x0 + x1) / 2) + 0.5},${y0}` : '';
    return !edges.has(edge) && squares.some((square) => knows(square) && (all || faces(square, line))) ? [line] : [];
  });
}

/** What the viewer may know of the level. */
export function levelDrawing(level: DrawnLevel, viewer: DrawingViewer): LevelDrawing {
  const { grid, map, ways } = level;
  const { width, height } = grid;
  const index = ([x, y]: Square) => (x >= 0 && y >= 0 && x < width && y < height ? y * width + x : -1);
  const all = squaresIn({ x0: 0, y0: 0, x1: width, y1: height }, grid);

  const floor = floorOf(level);
  const known = new Uint8Array(width * height);
  for (const square of viewer.kind === 'gm' ? all : viewer.known) if (index(square) >= 0) known[index(square)] = floor[index(square)]!;
  const knows = (square: Square) => known[index(square)] === 1;
  const runs = (squares: readonly Square[]): SquareRun[] => {
    const out: [number, number, number][] = [];
    for (const [x, y] of squares) {
      const last = out[out.length - 1];
      if (last && last[1] === y && last[0] + last[2] === x) last[2] += 1;
      else out.push([x, y, 1]);
    }
    return out;
  };
  const floorRuns = runs(all.filter(knows));
  const unfound: ReadonlySet<number> = viewer.kind === 'gm' ? new Set<number>() : viewer.unfound;
  const { walls, ends } = edgesOf(grid, unfound, floorRuns, knows);

  /** Players see a thing once all of its squares are known; the GM, wherever some of it lies on the floor. */
  const sees = (r: SquareRect) => {
    const inGrid = r.x0 >= 0 && r.y0 >= 0 && r.x1 <= width && r.y1 <= height;
    return viewer.kind === 'gm' ? squaresIn(r, grid).some(knows) : inGrid && squaresIn(r, grid).every(knows);
  };
  return {
    floor: floorRuns,
    walls: joinedLines([...walls.values(), ...wallsWithin(grid, unfound, new Set(walls.keys()), knows, viewer.kind === 'gm')]),
    caves: map.rooms.filter((room) => room.shape === 'cave').map((room) => runs(all.filter((square) => knows(square) && partHolds(room, { x: square[0], y: square[1] })))).filter((cave) => cave.length > 0),
    rounds: map.rooms.filter((room) => room.shape === 'round').flatMap((room) => room.squares).filter((r) => r.x1 <= width && r.y1 <= height && squaresIn(r, grid).every(knows)),
    ends,
    stairs: levelSteps(map.stairs, ways)
      .filter((steps) => (viewer.kind === 'gm' || steps.ways.some((way) => !way.hidden)) && sees(steps.squares))
      .map(({ squares, down }) => ({ squares, down })),
    features: map.features
      .filter((feature) => (viewer.kind === 'gm' || feature.seen) && sees(featureSquares(feature)))
      .map((feature) => ('at' in feature ? { kind: feature.kind, at: feature.at } : { kind: feature.kind, squares: feature.squares })),
  };
}
