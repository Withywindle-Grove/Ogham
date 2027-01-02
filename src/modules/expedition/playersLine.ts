// A player's line on the dungeon map (spec scene-build, SB23; pts-8, pts-11, pts-12; 97-P32 to P34; #1794): what may stop
// it, its words, and which line stands. Pure. It is a suggestion and never the plan.
//   * Hard rule 5: it is made of the players' own read of the level alone. That read sends a hidden door as the wall that
//     players see there, so a stop beside one is the stop of any wall. A wall stops the line only between two squares
//     that players see, a door only where they see it shut; every other step, into the dark or in it, is open. Nothing
//     says that a line stopped, or at what.
import type { PathAsk } from '../requests/moveOnAsk.ts';
import type { PlayersLevel, Square } from './dungeonMaps.ts';
import type { LevelDrawing } from './levelDrawing.ts';
import { footWords } from './bigMapWords.ts';
import { pathFeet } from './gridFeet.ts';
import { openBeyond, openGrid, shutWhereEither } from './gridPath.ts';
import type { LineLevel } from './planLine.ts';
import type { SceneSuggestion } from './sceneSuggestions.ts';

export const PLAYERS_LINE_WORDS = {
  suggestTo: (who: LineTo) => `Suggest to ${who}`,
  suggestedTo: (who: LineTo) => `Suggested to ${who}`,
  notNow: 'Not now',
  takeBack: 'Take back',
  /** What a drag of the marker does, for its spoken name. */
  drags: 'drag it to draw a way to suggest',
} as const;

/** Who gets it, as the buttons say it. */
export type LineTo = 'Caller' | 'GM';

/** The doors as players see them (SB21; pts-24, pts-34): open or shut, as the group last saw each. None until the GM's
 *  device has sent the level's doors: the map's file alone never says how a door stands. */
export const playersDoors = (level: Pick<PlayersLevel, 'looks'>) => level.looks.map(({ line, open }) => ({ line, closed: !open }));

/** The level as a player's finger meets it. `drawing`: what the app draws of it for them (#1865), which then holds the
 *  squares they see and the walls; the floor and the walls that the drawing shows, and nothing else, are what stops a line. */
export function playersLineLevel(level: Pick<PlayersLevel, 'width' | 'height' | 'squares' | 'walls' | 'looks'>, drawing: LevelDrawing | null = null): LineLevel {
  const { width, height } = level;
  const seen = new Set(level.squares.map(([x, y]) => y * width + x));
  for (const [x, y, length] of drawing?.floor ?? []) for (let i = 0; i < length; i += 1) seen.add(y * width + x + i);
  const drawn = (drawing?.walls ?? []).map(([x0, y0, x1, y1]) => ({ line: [[x0, y0], [x1, y1]] as [number, number][] }));
  const walls = openBeyond(openGrid({ width, height, walls: [...level.walls, ...drawn] }), seen);
  const doors = openGrid({ width, height, walls: level.looks.filter((d) => !d.open) });
  return { grid: { width, height }, walls, open: shutWhereEither(walls, doors) };
}

/** A line as it is sent: the start left out, and of the doors the squares on it of those that players see. */
export function lineAsk(level: Pick<PlayersLevel, 'gridId' | 'looks'>, squares: readonly Square[]): PathAsk {
  const path = squares.slice(1).map(([x, y]): [number, number] => [x, y]);
  const atDoors = new Set(level.looks.flatMap((d) => d.squares.map(([x, y]) => `${x},${y}`)));
  const doors = path.filter(([x, y], i) => atDoors.has(`${x},${y}`) && path.findIndex((p) => p[0] === x && p[1] === y) === i);
  return { grid: level.gridId, path, doors: doors.slice(0, DOORS_MOST) };
}
/** The most door squares that the database takes with a path (`private.move_on_path`). */
const DOORS_MOST = 50;

/** The foot: how far the line goes. As the GM's, but never that it stops, or where. With no distance for a turn known
 *  here, its whole length alone. */
export function lineWords({ squares, squareFeet, left, unit }: { squares: number; squareFeet: number; left: number | null; unit: string }): string {
  return left === null ? `${pathFeet(squares, squareFeet)} ${unit}` : footWords({ squares, squareFeet, left, unit });
}

/** Whether a sent line still starts at the group's marker: a move ends it, and this device may hear of the move first. */
export function startsAt(path: readonly Square[], marker: Square): boolean {
  const first = path[0];
  return first !== undefined && Math.max(Math.abs(first[0] - marker[0]), Math.abs(first[1] - marker[1])) <= 1;
}

/** What this person has with somebody now, the newest first: a player their own; the caller what is with the GM, their
 *  own or one they passed on. */
export const sentFrom = (standing: readonly SceneSuggestion[], group: number, isCaller: boolean): SceneSuggestion[] =>
  standing.filter((s) => s.group === group && (isCaller ? s.to === 'gm' && (s.mine || s.passed) : s.mine));
