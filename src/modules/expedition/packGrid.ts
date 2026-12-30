// A level's walls and doors from the pack's squares (crosshatch-maps CM4, built with CM2's first step in #1860; 07
// Adventure packs §2 `vtt`), for a level that has no usable map file: what `place.addGrid` keeps from a file, made from
// the rooms, corridors, doors and steps instead. Pure. The GM's alone, as a map file's grid is: it holds the secret doors.
//   * A wall stands along each edge between a floor and what is not floor, and between a room and any other part.
//     Corridor squares side by side are open; steps are open where `stepsOpenTo` says, but never round a secret door.
//   * A listed door stands in place of the wall, an opening leaves a gap. The pack says nothing of a door's state here,
//     so it is closed, as a file's door is when the file doesn't say.
//   * A hidden way's door is secret: the listed one it names (an opening becomes a door), else a new one there. Where it
//     names no one edge the wall stays: hide too much, never too little. A hidden way off the level has a secret door on
//     each edge where its steps would be open, so neither light nor a walk goes through before it is found.
//   * A door that leads off the level's floor keeps the wall behind it, so nobody walks into the rock; an opening there
//     is a wall.
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { doorOfRoute, readLevelDoor, type LevelMap } from './levelMap.ts';
import { doorSides, lackingToDraw, levelParts, levelSteps, stepsOpenTo, type LevelPart, type RoutesOnLevel } from './levelSquares.ts';
import type { SquarePoint } from './vttReader.ts';

/** A square's feet on a level drawn from the pack's own squares, when the pack gives none. No screen keeps such a level
 *  yet; the ticket that does asks the GM, as a map file does (tsr-34, #2429). */
const DEFAULT_SQUARE_FEET = 5;

/** A level's grid made from the pack: its size, a square's feet, its walls (each one edge long) and its doors. */
export interface PackGrid {
  width: number;
  height: number;
  feet: number;
  walls: GridWall[];
  doors: GridDoor[];
}

/** What stands on an edge by the pack's words. */
interface EdgeDoor extends SquarePoint {
  opening: boolean;
  secret: boolean;
}

/** The level's doors, one to an edge: a door wins over an opening written there too, and a hidden way's is secret. */
function edgeDoors(map: LevelMap, hiddenDoors: readonly SquarePoint[]): EdgeDoor[] {
  const doors: EdgeDoor[] = [];
  for (const { x, y, opening } of map.doors ?? []) {
    const same = doors.find((door) => door.x === x && door.y === y);
    if (same) same.opening &&= opening;
    else doors.push({ x, y, opening, secret: false });
  }
  const listed = doors.map((door) => ({ at: door }));
  for (const at of hiddenDoors) {
    const named = doors[doorOfRoute(at, listed) ?? -1];
    if (named) Object.assign(named, { opening: false, secret: true });
    else if (readLevelDoor(at)) doors.push({ x: at.x, y: at.y, opening: false, secret: true });
  }
  return doors;
}

/** The steps' squares that lie on no part: a floor of their own, and the parts they are open to. */
interface StepsFloor {
  hidden: boolean;
  openTo: LevelPart[];
}
type Floor = LevelPart | StepsFloor;
const isSteps = (floor: Floor): floor is StepsFloor => 'openTo' in floor;

/** An edge between two squares with at least one floor: a null side is rock or off the grid. */
interface Edge {
  sides: { floor: Floor | null; square: number }[];
  piece: GridWall;
  /** `open`: a gap the pack doesn't write, where corridors or steps meet; `opening`: one it does. */
  is: 'wall' | 'open' | 'opening' | 'door' | 'secret';
}

/** What stands between two floors, by the parts alone and by the door written there. */
function between(a: Floor, b: Floor, door: EdgeDoor | undefined): Edge['is'] {
  const hidden = a !== b && [a, b].some((floor) => isSteps(floor) && floor.hidden);
  if (door) return door.secret || hidden ? 'secret' : door.opening ? 'opening' : 'door';
  const open = a === b || (isSteps(a) ? !isSteps(b) && a.openTo.includes(b) : isSteps(b) ? b.openTo.includes(a) : a.room === null && b.room === null);
  return !open ? 'wall' : hidden ? 'secret' : 'open';
}

/** Sets of squares that can be walked between: `join` two, or ask for the one square that stands for a set. */
function joinedSquares(size: number) {
  const up = Int32Array.from({ length: size }, (_, i) => i);
  const of = (square: number) => {
    let at = square;
    while (up[at] !== at) at = up[at] = up[up[at]!]!;
    return at;
  };
  return { of, join: (a: number, b: number) => void (up[of(a)] = of(b)) };
}

/** Walls off the steps that would lead round a secret door: both its sides could be reached over them. */
function shutWaysRound(edges: readonly Edge[], size: number): void {
  // Where one can walk before the secret doors are found, and after.
  const [before, after] = [joinedSquares(size), joinedSquares(size)];
  const join = ({ sides: [a, b], is }: Edge) => {
    if (is === 'wall' || !a!.floor || !b!.floor) return;
    if (is !== 'secret') before.join(a!.square, b!.square);
    after.join(a!.square, b!.square);
  };
  const ofSteps = new Map<StepsFloor, Edge[]>();
  for (const edge of edges) {
    const steps = edge.sides.flatMap(({ floor }) => (floor && isSteps(floor) ? [floor] : []));
    if (!steps[0] || steps[0] === steps[1]) join(edge);
    else if (edge.is !== 'wall') for (const flight of steps) if (!flight.hidden) ofSteps.set(flight, [...(ofSteps.get(flight) ?? []), edge]);
  }
  for (const [steps, touching] of ofSteps) {
    const beyond = touching.flatMap(({ sides, is }) => (is === 'secret' ? [] : sides.filter(({ floor }) => floor && floor !== steps).map(({ square }) => square)));
    const round = beyond.some((a) => beyond.some((b) => before.of(a) !== before.of(b) && after.of(a) === after.of(b)));
    if (round) for (const edge of touching) if (edge.is === 'open') edge.is = 'wall';
    touching.forEach(join);
  }
}

/** The level's grid from the pack's squares; null when they are not complete (`lackingToDraw`). */
export function packGrid(map: LevelMap, routes: RoutesOnLevel): PackGrid | null {
  const { columns: width, rows: height } = map;
  if (!width || !height || lackingToDraw(map, routes).length) return null;

  // Whose floor each square is: a part's, else that of steps a way uses. Any other square is rock.
  const floors = new Map<number, Floor>();
  const lay = (floor: Floor, squares: LevelPart['squares']) => {
    for (const r of squares)
      for (let y = r.y0; y < Math.min(r.y1, height); y += 1)
        for (let x = r.x0; x < Math.min(r.x1, width); x += 1) if (!floors.has(y * width + x)) floors.set(y * width + x, floor);
  };
  const parts = levelParts(map);
  for (const part of parts) lay(part, part.squares);
  for (const { squares, ways } of levelSteps(map.stairs, routes.waySquares)) if (ways.length) lay({ hidden: ways.every((way) => way.hidden), openTo: stepsOpenTo(parts, squares) }, [squares]);

  const doorOn = new Map(edgeDoors(map, routes.hiddenDoors).map((door) => [`${door.x},${door.y}`, door]));
  const inside = ({ x, y }: SquarePoint) => x >= 0 && y >= 0 && x < width && y < height;
  const edges: Edge[] = [];
  const addEdge = (middle: SquarePoint, line: GridWall['line']) => {
    const squares = doorSides(middle);
    const sides = squares.map((s) => ({ square: s.y * width + s.x, floor: (inside(s) && floors.get(s.y * width + s.x)) || null }));
    const [a, b] = [sides[0]!.floor, sides[1]!.floor];
    if (!a && !b) return;
    const door = doorOn.get(`${middle.x},${middle.y}`);
    const is = a && b ? between(a, b, door) : door && !door.opening ? (door.secret || [a, b].some((f) => f && isSteps(f) && f.hidden) ? 'secret' : 'door') : 'wall';
    edges.push({ sides, is, piece: { line, squares: squares.filter(inside).map(({ x, y }): Square => [x, y]) } });
  };
  for (let y = 0; y <= height; y += 1)
    for (let x = 0; x <= width; x += 1) {
      if (x < width) addEdge({ x: x + 0.5, y }, [[x, y], [x + 1, y]]);
      if (y < height) addEdge({ x, y: y + 0.5 }, [[x, y], [x, y + 1]]);
    }
  shutWaysRound(edges, width * height);

  return {
    width,
    height,
    feet: map.squareFeet ?? DEFAULT_SQUARE_FEET,
    walls: edges.filter(({ is, sides }) => is === 'wall' || sides.some(({ floor }) => !floor)).map(({ piece }) => piece),
    doors: edges.flatMap(({ is, piece }) => (is === 'door' || is === 'secret' ? [{ ...piece, closed: true, ...(is === 'secret' ? { secret: true } : {}) }] : [])),
  };
}
