// The known part of a level that the app draws (crosshatch-maps CM2, step 1; #1860; hard rule 5): the level's stored
// grid and the pack's squares in, a drawing out that holds only what the viewer may know. The players' drawing leaves the
// GM's device, so it says nothing of the rest: it is the drawing of the same level without its hidden ways and what lies
// behind them. It has no room's number and no door, and marks no square hidden or blank.
//   * The floor is what can be walked to from the rooms through every door, by the stored grid, so that the drawing and
//     the marker agree.
//   * A door hidden from the viewer is a wall that runs on unbroken. Any other door is a gap in the wall, for the map
//     draws doors itself: an edge of the floor with neither a wall nor an open end has a door.
//   * Players see steps only where a way they may know uses them; other steps that reach past every room and corridor
//     are rock. A feature shows once all of its squares are known: one that lies half in the dark would tell of the rest.
// Pure. The picture (hatch, colours, dots) is made from the drawing (step 2, #1861).
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { canStep, openGrid, walkGrid } from './gridPath.ts';
import { wallPieces } from './levelFile.ts';
import type { LevelFeature, LevelMap, LevelStair, SquareRect } from './levelMap.ts';
import { levelParts, levelSteps, partHolds } from './levelSquares.ts';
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

/** The square on this level of a way that leads off it; hidden: a secret or hidden way that players were not shown. */
export interface WayOnLevel extends SquarePoint {
  hidden: boolean;
}

/** The level as stored: its grid, and what the pack writes of its squares and ways. */
export interface DrawnLevel {
  grid: { width: number; height: number; walls: readonly Pick<GridWall, 'line'>[]; doors: readonly Pick<GridDoor, 'line'>[] };
  map: Pick<LevelMap, 'rooms' | 'corridors' | 'stairs' | 'features'>;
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

/** The whole squares a rectangle touches, row by row. */
const squaresIn = (r: SquareRect): Square[] => {
  const out: Square[] = [];
  for (let y = Math.floor(r.y0); y < r.y1; y += 1) for (let x = Math.floor(r.x0); x < r.x1; x += 1) out.push([x, y]);
  return out;
};

/** The whole squares a feature touches: a point on a line touches both sides of it. */
const touched = (feature: LevelFeature): Square[] =>
  'at' in feature
    ? squaresIn({ x0: Math.ceil(feature.at.x) - 1, y0: Math.ceil(feature.at.y) - 1, x1: Math.floor(feature.at.x) + 1, y1: Math.floor(feature.at.y) + 1 })
    : squaresIn(feature.squares);

/** To a thousandth of a square, so that how a file cuts a slanted wall doesn't show; never -0. */
const fine = (n: number) => Math.round(n * 1000) / 1000 + 0;

/** The lines, each run of them that lies end to end made one, so that no joint shows where a door is hidden. */
function joinedLines(lines: readonly WallLine[]): WallLine[] {
  const onOne = new Map<string, { from: number; to: number; line: WallLine }[]>();
  for (const [ax, ay, bx, by] of lines) {
    const line: WallLine = ax < bx || (ax === bx && ay < by) ? [ax, ay, bx, by] : [bx, by, ax, ay];
    const length = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(line[2] - line[0]) / length, (line[3] - line[1]) / length];
    const key = [ux, uy, line[0] * uy - line[1] * ux].map(fine).join(',');
    const pieces = onOne.get(key) ?? [];
    pieces.push({ from: line[0] * ux + line[1] * uy, to: line[2] * ux + line[3] * uy, line });
    onOne.set(key, pieces);
  }
  const out: WallLine[] = [];
  for (const pieces of onOne.values()) {
    pieces.sort((a, b) => a.from - b.from);
    let run = pieces[0]!;
    for (const next of pieces.slice(1)) {
      if (next.from > run.to + 1e-6) {
        out.push(run.line);
        run = next;
      } else if (next.to > run.to) run = { from: run.from, to: next.to, line: [run.line[0], run.line[1], next.line[2], next.line[3]] };
    }
    out.push(run.line);
  }
  return out
    .map(([x0, y0, x1, y1]): WallLine => [fine(x0), fine(y0), fine(x1), fine(y1)])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[3] - b[3] || a[2] - b[2]);
}

/** Every square that can be walked to from the rooms, doors open, as a flag a square. */
function floorOf({ grid, map }: DrawnLevel): Uint8Array {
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
  for (const room of map.rooms) room.squares.flatMap(squaresIn).forEach(reach);
  for (let from = queue.pop(); from; from = queue.pop())
    for (let dy = -1; dy <= 1; dy += 1)
      for (let dx = -1; dx <= 1; dx += 1) {
        const to: Square = [from[0] + dx, from[1] + dy];
        if (canStep(open, from, to)) reach(to);
      }
  return floor;
}

/** The known floor's edges: where a wall stands before what the viewer doesn't know, and where the floor goes on. */
function edgesOf(grid: DrawnLevel['grid'], unfound: ReadonlySet<number>, floor: readonly SquareRun[], knows: (square: Square) => boolean, isRock: (square: Square) => boolean) {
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
        if (isRock(to) || !canStep(walked, [x, y], to)) walls.set(`${middle.x},${middle.y}`, dx ? [middle.x, y, middle.x, y + 1] : [x, middle.y, x + 1, middle.y]);
        else if (canStep(doorways, [x, y], to)) ends.push({ ...middle, to: side });
      }
  return { walls, ends };
}

/** What the viewer may know of the level. */
export function levelDrawing(level: DrawnLevel, viewer: DrawingViewer): LevelDrawing {
  const { grid, map, ways } = level;
  const { width, height } = grid;
  const index = ([x, y]: Square) => (x >= 0 && y >= 0 && x < width && y < height ? y * width + x : -1);
  const all = squaresIn({ x0: 0, y0: 0, x1: width, y1: height });
  const holds = (part: { squares: readonly SquareRect[] }, [x, y]: Square) => partHolds(part, { x, y });

  // Steps the viewer may not know are rock, but for a square where a room, a corridor or other steps lie.
  const steps = levelSteps(map.stairs, ways).map((flight) => ({ ...flight, shown: viewer.kind === 'gm' || flight.ways.some((way) => !way.hidden) }));
  const lain = [...levelParts(map), ...steps.filter((s) => s.shown).map((s) => ({ squares: [s.squares] }))];
  const rock = new Set(steps.filter((s) => !s.shown).flatMap((s) => squaresIn(s.squares)).filter((square) => !lain.some((part) => holds(part, square))).map(index));
  const isRock = (square: Square) => rock.has(index(square));

  const floor = floorOf(level);
  const known = new Uint8Array(width * height);
  for (const square of viewer.kind === 'gm' ? all : viewer.known) if (index(square) >= 0 && !isRock(square)) known[index(square)] = floor[index(square)]!;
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
  const { walls, ends } = edgesOf(grid, unfound, floorRuns, knows, isRock);

  // The walls between known squares, and a file's walls off the grid's lines, as they are stored.
  const stored = [...grid.walls, ...grid.doors.filter((_, i) => unfound.has(i))].flatMap(({ line }) =>
    line.slice(1).map(([x, y], i) => ({ from: { x: line[i]![0], y: line[i]![1] }, to: { x, y } })),
  );
  const within = wallPieces(stored, width, height).flatMap(({ line, squares }): WallLine[] => {
    const [[x0, y0], [x1, y1]] = [line[0]!, line[1]!];
    const edge = x0 === x1 && Number.isInteger(x0) ? `${x0},${Math.floor((y0 + y1) / 2) + 0.5}` : y0 === y1 && Number.isInteger(y0) ? `${Math.floor((x0 + x1) / 2) + 0.5},${y0}` : '';
    return squares.some(knows) && !walls.has(edge) ? [[x0, y0, x1, y1]] : [];
  });

  /** Players see a thing once all of its squares are known; the GM, wherever some of it lies on the floor. */
  const sees = (squares: readonly Square[]) => (viewer.kind === 'gm' ? squares.some(knows) : squares.every(knows));
  return {
    floor: floorRuns,
    walls: joinedLines([...walls.values(), ...within]),
    caves: map.rooms.filter((room) => room.shape === 'cave').map((room) => runs(all.filter((square) => knows(square) && holds(room, square)))).filter((cave) => cave.length > 0),
    rounds: map.rooms.filter((room) => room.shape === 'round').flatMap((room) => room.squares).filter((r) => squaresIn(r).every(knows)),
    ends,
    stairs: steps.filter((s) => s.shown && sees(squaresIn(s.squares))).map(({ squares, down }) => ({ squares, down })),
    features: map.features
      .filter((feature) => (viewer.kind === 'gm' || feature.seen) && sees(touched(feature)))
      .map((feature) => ('at' in feature ? { kind: feature.kind, at: feature.at } : { kind: feature.kind, squares: feature.squares })),
  };
}
