// A level that the app draws, from what the GM's device reads of the pack (crosshatch-maps CM4, #1864; chm-5): what the
// pack's routes add to the level's squares, and whether the squares are enough to draw it. What each side sees of it is
// drawnViews.ts's. Pure.
import { levelOf, type LevelPlace } from './levelFile.ts';
import { readDoorPoint, readSquare, type LevelMap, type SquareRect } from './levelMap.ts';
import { lackingToDraw, levelSteps, partHolds, type RoutesOnLevel, type WayOnLevel } from './levelSquares.ts';
import { isHiddenWay } from './packWays.ts';

/** A way that leads off a level, by its id in the pack, with its square on the level. */
export interface LevelWayOff extends WayOnLevel {
  route: string;
}

/** A level's squares as the pack writes them, enough to draw it; `hidden` on a way is the pack's mark, found since or not. */
export interface DrawnSquares {
  map: LevelMap;
  routes: Pick<RoutesOnLevel, 'hiddenDoors'> & { waySquares: readonly LevelWayOff[] };
}

type Route = { packEntryId: string; data: Record<string, unknown> };
const word = (value: unknown): string => (typeof value === 'string' ? value : '');

/** What the routes add to a level's squares: the checker reads them the same way (scripts/pack-dungeon-maps.mjs). */
export function routesOnLevel(levelId: string, places: ReadonlyMap<string, LevelPlace>, routes: readonly Route[]): DrawnSquares['routes'] {
  const hiddenDoors: RoutesOnLevel['hiddenDoors'][number][] = [];
  const waySquares: LevelWayOff[] = [];
  for (const { packEntryId: route, data } of routes) {
    const [from, to] = [data.from, data.to].map((id) => levelOf(word(id), places) === levelId);
    const hidden = isHiddenWay(data);
    if (from && to) {
      const door = hidden ? readDoorPoint(data.door) : null;
      if (door) hiddenDoors.push(door);
    } else {
      const square = from ? readSquare(data.fromSquare) : to ? readSquare(data.toSquare) : null;
      if (square) waySquares.push({ ...square, hidden, route });
    }
  }
  return { hiddenDoors, waySquares };
}

/** The level's squares where they are enough for the app to draw it; null where they are not. */
export function drawnSquares(map: LevelMap | null, routes: DrawnSquares['routes']): DrawnSquares | null {
  return map && lackingToDraw(map, routes).length === 0 ? { map, routes } : null;
}

/** The steps that a hidden way uses on a level: the doors a drawn grid puts round them are that way's own (`doorTies`). */
export const hiddenSteps = ({ map, routes }: DrawnSquares): { route: string; squares: SquareRect }[] =>
  levelSteps(map.stairs, routes.waySquares).flatMap(({ squares }) =>
    routes.waySquares.filter((way) => way.hidden && partHolds({ squares: [squares] }, way)).map(({ route }) => ({ route, squares })),
  );
