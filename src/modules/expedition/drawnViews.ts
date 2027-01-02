// What each side sees of a level that the app draws (crosshatch-maps CM4, #1864): the GM's drawing and the floor that it
// shows as explored, and the drawing of a group's players. What is sent to the players (#1865) is made by the same
// `playersDrawing`, so that the GM's Players' view shows what they get. Pure.
import { exploredOn, type GridMoveRow } from './bigMap.ts';
import type { DrawnSquares } from './drawnLevels.ts';
import type { GridDoor, Square } from './dungeonMaps.ts';
import { levelDrawing, type LevelDrawing, type SquareRun } from './levelDrawing.ts';
import type { LevelGridRow } from './levelGrids.ts';
import type { LevelRoom } from './levelMap.ts';
import { copyCleared, type RevealRow } from './playersMap.ts';
import type { SquarePoint } from './vttReader.ts';

/** What the drawings of a level are made from: its grid, the pack's squares, and its doors not found yet. */
export interface LevelToDraw {
  grid: LevelGridRow | null;
  squares: DrawnSquares;
  unfound: ReadonlySet<number>;
}

/** The level as `levelDrawing` takes it; `shown`: the hidden ways the GM showed. Null: the app doesn't draw it. */
const asDrawn = ({ grid, squares }: LevelToDraw, shown: ReadonlySet<string>) =>
  grid && { grid, map: squares.map, ways: squares.routes.waySquares.map((way) => ({ ...way, hidden: way.hidden && !shown.has(way.route) })) };

/** The GM's drawing of a level: all of it. */
export function gmDrawing(level: LevelToDraw, shown: ReadonlySet<string>): LevelDrawing | null {
  const drawn = asDrawn(level, shown);
  return drawn && levelDrawing(drawn, { kind: 'gm' });
}

/** The drawing a group's players may have: what the group explored or the GM revealed, and no door or way still to be
 *  found. It marks nothing as hidden (hard rule 5). */
export function playersDrawing(level: LevelToDraw, shown: ReadonlySet<string>, moves: readonly GridMoveRow[], reveals: readonly RevealRow[], group: number): LevelDrawing | null {
  const drawn = asDrawn(level, shown);
  return drawn && levelDrawing(drawn, { kind: 'players', known: copyCleared(moves, reveals, drawn.grid.id, group), unfound: level.unfound });
}

/** Squares as runs along each row, each square once: few shapes to draw. */
export function squareRuns(squares: readonly Square[]): SquareRun[] {
  const rows = new Map<number, Set<number>>();
  for (const [x, y] of squares) rows.set(y, (rows.get(y) ?? new Set()).add(x));
  return [...rows].sort(([a], [b]) => a - b).flatMap(([y, columns]) => {
    const runs: [number, number, number][] = [];
    for (const x of [...columns].sort((a, b) => a - b)) {
      const last = runs[runs.length - 1];
      if (last && last[0] + last[2] === x) last[2] += 1;
      else runs.push([x, y, 1]);
    }
    return runs;
  });
}

/** The squares that the GM's map shows as explored: those that some player sees. */
export const exploredRuns = (moves: readonly GridMoveRow[], revealed: readonly Square[], gridId: string): SquareRun[] => squareRuns([...exploredOn(moves, gridId), ...revealed]);

/** Whether a door stands beside floor that the GM's drawing shows as not explored: its gap takes that floor's colour. */
export function besideUnseen(explored: readonly Square[]): (door: Pick<GridDoor, 'squares'>) => boolean {
  const seen = new Set(explored.map(([x, y]) => `${x},${y}`));
  return ({ squares }) => squares.some(([x, y]) => !seen.has(`${x},${y}`));
}

// What the screens are given ------------------------------------------------------------------------------------------

/** Whose map it is: the GM's, with the floor that the party has explored; or the players' (and the Players' view). */
export type CrosshatchViewer = { kind: 'gm'; explored: readonly SquareRun[] } | { kind: 'players' };

/** A level that the app draws, in the place of a map's picture: its size in squares, and how many pixels of the map's own
 *  picture a square stands for. */
export interface DrawnMap {
  drawing: LevelDrawing;
  viewer: CrosshatchViewer;
  width: number;
  height: number;
  pixels: number;
}

/** A drawn level as its tile shows it. */
export interface DrawnTileLevel {
  name: string;
  map: DrawnMap;
  rooms: readonly LevelRoom[];
  doors: { doors: readonly (Pick<GridDoor, 'line' | 'closed'> & { broken?: boolean; unseen?: boolean })[]; unfound: ReadonlySet<number> };
  markers: readonly { group: number; at: Square }[];
  /** The page's group. */
  group: number;
  /** The middle of the page's place, in squares; null: it has none on this level. */
  place: SquarePoint | null;
}
