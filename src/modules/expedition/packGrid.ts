// A level's walls and doors from the pack's squares (crosshatch-maps CM4, built with CM2's first step in #1860; 07
// Adventure packs §2 `vtt`), for a level that has no usable map file: what `place.addGrid` keeps from a file, made from
// the rooms, corridors, doors and steps instead. Pure. The GM's alone, as a map file's grid is: it holds the secret doors.
//   * A wall stands along each edge between a floor and what is not floor, and between a room and any other part.
//     Corridor squares side by side are open; steps are open where `stepsOpenTo` says.
//   * A listed door stands in place of the wall, an opening leaves a gap. The pack says nothing of a door's state here,
//     so it is closed, as a file's door is when the file doesn't say.
//   * A hidden way's door is secret: the listed one it names (an opening becomes a door), else a new one there. Where it
//     names no one edge the wall stays: hide too much, never too little.
//   * A door that leads off the level's floor keeps the wall behind it, so nobody walks into the rock; an opening there
//     is a wall.
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { doorOfRoute, readLevelDoor, type LevelMap } from './levelMap.ts';
import { doorSides, lackingToDraw, levelParts, levelSteps, stepsOpenTo, type RoutesOnLevel } from './levelSquares.ts';
import { DEFAULT_SQUARE_FEET, type SquarePoint } from './vttReader.ts';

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

/** The level's grid from the pack's squares; null when they are not complete (`lackingToDraw`). */
export function packGrid(map: LevelMap, routes: RoutesOnLevel): PackGrid | null {
  const { columns: width, rows: height } = map;
  if (!width || !height || lackingToDraw(map, routes).length) return null;

  // Whose floor each square is: a part's, else the steps' that reach past every part; none is rock.
  const parts = levelParts(map);
  const steps = levelSteps(map.stairs, routes.waySquares).map(({ squares }) => ({ squares: [squares], openTo: stepsOpenTo(parts, squares) }));
  type Floor = (typeof parts)[number] | (typeof steps)[number];
  const floors = new Map<number, Floor>();
  for (const floor of [...parts, ...steps])
    for (const r of floor.squares)
      for (let y = r.y0; y < Math.min(r.y1, height); y += 1)
        for (let x = r.x0; x < Math.min(r.x1, width); x += 1) if (!floors.has(y * width + x)) floors.set(y * width + x, floor);
  const inside = ({ x, y }: SquarePoint) => x >= 0 && y >= 0 && x < width && y < height;
  const floorAt = (at: SquarePoint) => (inside(at) ? floors.get(at.y * width + at.x) : undefined);
  const open = (a: Floor, b: Floor): boolean => {
    if (a === b) return true;
    if ('openTo' in a) return !('openTo' in b) && a.openTo.includes(b);
    return 'openTo' in b ? b.openTo.includes(a) : a.room === null && b.room === null;
  };

  const doorOn = new Map(edgeDoors(map, routes.hiddenDoors).map((door) => [`${door.x},${door.y}`, door]));
  const walls: GridWall[] = [];
  const doors: GridDoor[] = [];
  const edge = (middle: SquarePoint, line: GridWall['line']) => {
    const sides = doorSides(middle);
    const [a, b] = [floorAt(sides[0]), floorAt(sides[1])];
    if (!a && !b) return;
    const piece = { line, squares: sides.filter(inside).map(({ x, y }): Square => [x, y]) };
    const door = doorOn.get(`${middle.x},${middle.y}`);
    if (door && !door.opening) doors.push({ ...piece, closed: true, ...(door.secret ? { secret: true } : {}) });
    if (!a || !b || (!door && !open(a, b))) walls.push(piece);
  };
  for (let y = 0; y <= height; y += 1)
    for (let x = 0; x <= width; x += 1) {
      if (x < width) edge({ x: x + 0.5, y }, [[x, y], [x + 1, y]]);
      if (y < height) edge({ x, y: y + 0.5 }, [[x, y], [x, y + 1]]);
    }
  return { width, height, feet: map.squareFeet ?? DEFAULT_SQUARE_FEET, walls, doors };
}
