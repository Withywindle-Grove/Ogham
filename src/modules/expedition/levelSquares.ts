// Whether a pack's squares are enough for the app to draw a level (crosshatch-maps CM1, #1859; chm-5; 07 Adventure
// packs §2 `vtt`): the level's parts (its rooms and its corridors), what joins them, and what is missing. A level is
// drawn from the pack only when nothing is. Pure. Used by the checker (scripts/pack-drawn-maps.mjs), by the level's walls
// and doors (packGrid.ts) and by its drawing (levelDrawing.ts), so that they follow one rule.
import { readLevelDoor, type LevelDoor, type LevelFeature, type LevelMap, type LevelStair, type SquareRect } from './levelMap.ts';
import type { SquarePoint } from './vttReader.ts';

/** A room or a corridor: the room's key, or null for a corridor, and its rectangles. */
export interface LevelPart {
  room: string | null;
  squares: readonly SquareRect[];
}

/** The level's rooms, then its corridors, in the pack's order. */
export const levelParts = (map: Pick<LevelMap, 'rooms' | 'corridors'>): LevelPart[] => [
  ...map.rooms.map((room) => ({ room: room.key, squares: room.squares })),
  ...map.corridors.map((rect) => ({ room: null, squares: [rect] })),
];

/** The two squares a door stands between: either side of the grid line it is on. */
export function doorSides(door: Pick<LevelDoor, 'x' | 'y'>): [SquarePoint, SquarePoint] {
  const x = Math.floor(door.x);
  const y = Math.floor(door.y);
  return Number.isInteger(door.x) ? [{ x: x - 1, y }, { x, y }] : [{ x, y: y - 1 }, { x, y }];
}

/** The part holds the whole square. */
export const partHolds = (part: Pick<LevelPart, 'squares'>, square: SquarePoint): boolean =>
  part.squares.some((r) => square.x >= r.x0 && square.x < r.x1 && square.y >= r.y0 && square.y < r.y1);

/** Two rectangles share some floor. */
export const overlap = (a: SquareRect, b: SquareRect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Two rectangles share floor or a length of edge; a corner alone is not enough to walk through. */
function meet(a: SquareRect, b: SquareRect): boolean {
  const across = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const down = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return across >= 0 && down >= 0 && across + down > 0;
}

/** The whole squares a feature touches, as a rectangle: a point on a line touches both sides of it. */
export function featureSquares(feature: LevelFeature): SquareRect {
  if ('squares' in feature) {
    const { x0, y0, x1, y1 } = feature.squares;
    return { x0: Math.floor(x0), y0: Math.floor(y0), x1: Math.ceil(x1), y1: Math.ceil(y1) };
  }
  const { x, y } = feature.at;
  return { x0: Math.ceil(x) - 1, y0: Math.ceil(y) - 1, x1: Math.floor(x) + 1, y1: Math.floor(y) + 1 };
}

/** What the pack's routes add to a level's own squares (07 §3). */
export interface RoutesOnLevel {
  /** The `door` of each secret or hidden way between two places of the level: a way in, listed in `doors` or not (CM4). */
  hiddenDoors: readonly SquarePoint[];
  waySquares: readonly WayOnLevel[];
}

/** The square on this level of a way that leads off it; hidden: a secret or hidden way. */
export interface WayOnLevel extends SquarePoint {
  hidden: boolean;
}

/** One flight of steps on a level: its squares, the side it goes down (null: not written), and the ways that use it. */
export interface LevelSteps {
  squares: SquareRect;
  down: LevelStair['down'] | null;
  ways: WayOnLevel[];
}

/** The level's steps: each written stair with the ways whose square is on it, then one square for each other way. */
export function levelSteps(stairs: readonly LevelStair[], ways: readonly WayOnLevel[]): LevelSteps[] {
  const steps: LevelSteps[] = stairs.map(({ squares, down }) => ({ squares, down, ways: [] }));
  for (const way of ways) {
    const on = steps.find((flight) => partHolds({ squares: [flight.squares] }, way));
    if (on) on.ways.push(way);
    else steps.push({ squares: { x0: way.x, y0: way.y, x1: way.x + 1, y1: way.y + 1 }, down: null, ways: [way] });
  }
  return steps;
}

/** The parts that some of the steps' squares lie on. */
const partsUnder = (parts: readonly LevelPart[], steps: SquareRect) => parts.filter((part) => part.squares.some((r) => overlap(r, steps)));

/**
 * The parts that the squares of steps outside every part are open to: the part the steps lie on, else the one they stand
 * against. Between two parts, unless all are corridors, they are open to none, because they would lead round the wall
 * between them (and round a secret door in it): a door or an opening of the level's list then says where they lead.
 */
export function stepsOpenTo(parts: readonly LevelPart[], steps: SquareRect): LevelPart[] {
  const under = partsUnder(parts, steps);
  const beside = under.length ? under : parts.filter((part) => part.squares.some((r) => meet(r, steps)));
  return beside.length === 1 || beside.every((part) => part.room === null) ? beside : [];
}

/**
 * The parts that nothing leads into. A door, an opening or a hidden way's door joins the two parts either side of it;
 * two corridors that touch are open to each other; a room is walled off from all else that touches it. A way that leads
 * off the level comes in by its steps (the written stair, else its one square): into each part they lie on, are open to
 * (`stepsOpenTo`) or have a door to. A level of one part needs no way in.
 */
export function unreachedParts(map: Pick<LevelMap, 'rooms' | 'corridors' | 'doors' | 'stairs'>, routes: RoutesOnLevel): LevelPart[] {
  const parts = levelParts(map);
  if (parts.length < 2) return [];
  const hidden = routes.hiddenDoors.flatMap((at) => readLevelDoor(at) ?? []);
  const doors = [...(map.doors ?? []), ...hidden].map(doorSides);
  const doorBetween = (a: Pick<LevelPart, 'squares'>, b: Pick<LevelPart, 'squares'>) =>
    doors.some(([one, other]) => (partHolds(a, one) && partHolds(b, other)) || (partHolds(a, other) && partHolds(b, one)));
  const joined = (a: LevelPart, b: LevelPart) =>
    (a.room === null && b.room === null && a.squares.some((r) => b.squares.some((s) => meet(r, s)))) || doorBetween(a, b);
  const landed = new Set(levelSteps(map.stairs, routes.waySquares).filter((steps) => steps.ways.length).flatMap(({ squares }) => [
    ...partsUnder(parts, squares),
    ...stepsOpenTo(parts, squares),
    ...parts.filter((part) => doorBetween({ squares: [squares] }, part)),
  ]));
  return parts.filter((part) => !landed.has(part) && !parts.some((other) => other !== part && joined(part, other)));
}

/** What a level's squares lack before the app can draw it; `ways` is a room that nothing leads into. */
export type Lacking = 'columns' | 'rows' | 'rooms' | 'doors' | 'ways';

/** What is missing to draw the level from the pack's squares; empty when they are complete. */
export function lackingToDraw(map: LevelMap, routes: RoutesOnLevel): Lacking[] {
  const lacking: Lacking[] = [];
  if (!map.columns) lacking.push('columns');
  if (!map.rows) lacking.push('rows');
  if (!map.rooms.length) lacking.push('rooms');
  if (!map.doors) lacking.push('doors');
  else if (unreachedParts(map, routes).some((part) => part.room !== null)) lacking.push('ways');
  return lacking;
}
