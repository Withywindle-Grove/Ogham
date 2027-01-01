// Invented levels for the gallery and the layout page of the maps the app draws (crosshatch-maps CM2, #1861): the cellar
// of page 98, and three to try the drawing on. Each goes the way a real one does: the pack's squares, the grid made from
// them, and the drawing of what the viewer knows. No name or map of a real book.
import type { Square } from '../modules/expedition/dungeonMaps.ts';
import { levelDrawing, type DrawnLevel, type LevelDrawing, type SquareRun } from '../modules/expedition/levelDrawing.ts';
import { readLevelMap } from '../modules/expedition/levelMap.ts';
import type { WayOnLevel } from '../modules/expedition/levelSquares.ts';
import { packGrid } from '../modules/expedition/packGrid.ts';
import type { SquarePoint } from '../modules/expedition/vttReader.ts';

type Rect = [number, number, number, number];
type Runs = readonly SquareRun[];

export interface Written {
  vtt: Record<string, unknown> & { columns: number; rows: number };
  secrets?: SquarePoint[];
  ways?: WayOnLevel[];
}

/** Rows of a rectangle, as runs of squares. */
const rect = ([x0, y0, x1, y1]: Rect): SquareRun[] => Array.from({ length: y1 - y0 }, (_, i) => [x0, y0 + i, x1 - x0]);
const squaresOf = (runs: Runs): Square[] => runs.flatMap(([x, y, length]) => Array.from({ length }, (_, i): Square => [x + i, y]));

/** A written level: its size, the GM's drawing, and the players' for the squares they know. */
function level({ vtt, secrets = [], ways = [] }: Written) {
  const map = readLevelMap({ vtt });
  const grid = map && packGrid(map, { hiddenDoors: secrets, waySquares: ways });
  if (!map || !grid) throw new Error('This invented level is not complete');
  const drawn: DrawnLevel = { grid, map, ways };
  const unfound = new Set(grid.doors.flatMap((door, i) => (door.secret ? [i] : [])));
  return {
    columns: vtt.columns,
    rows: vtt.rows,
    gm: (): LevelDrawing => levelDrawing(drawn, { kind: 'gm' }),
    players: (known: Runs): LevelDrawing => levelDrawing(drawn, { kind: 'players', known: squaresOf(known), unfound }),
  };
}

/** Page 98's cellar: six rooms, room 5 behind a secret door, room 4 a cave, room 6 a round room with a well. */
export const CELLAR_WRITTEN = {
  vtt: {
    columns: 24,
    rows: 16,
    rooms: [
      { key: '1', squares: [[1, 8, 6, 13]] },
      { key: '2', squares: [[9, 1, 15, 6]] },
      { key: '3', squares: [[18, 1, 22, 5]] },
      { key: '4', squares: [[18, 8, 22, 9], [17, 9, 23, 10], [16, 10, 23, 12], [17, 12, 21, 13]], shape: 'cave' },
      { key: '5', squares: [[1, 3, 5, 6]] },
      { key: '6', squares: [[7, 12, 11, 16]], shape: 'round' },
    ],
    corridors: [[6, 10, 16, 11], [11, 6, 12, 10], [15, 3, 18, 4], [20, 5, 21, 8], [8, 11, 9, 12], [3, 6, 4, 8]],
    doors: [
      { x: 6, y: 10.5 },
      { x: 11.5, y: 6 },
      { x: 15, y: 3.5 },
      { x: 18, y: 3.5 },
      { x: 20.5, y: 5 },
      { x: 3.5, y: 8 },
      { x: 3.5, y: 6, opening: true },
      { x: 16, y: 10.5, opening: true },
      { x: 20.5, y: 8, opening: true },
      { x: 8.5, y: 12, opening: true },
    ],
    stairs: [{ squares: [1, 13, 2, 15], down: 'south' }],
    features: [
      ...[[10, 2], [10, 5], [14, 2], [14, 5]].map((at) => ({ kind: 'pillar', at, seen: true })),
      { kind: 'pit', squares: [19, 2.5, 21, 4], seen: true },
      { kind: 'well', at: [9, 14.5], seen: true },
      { kind: 'water', squares: [17, 11, 20.5, 13], seen: true },
    ],
  },
  secrets: [{ x: 3.5, y: 8 }],
  ways: [{ x: 1, y: 14, hidden: false }],
} satisfies Written;
export const CELLAR = level(CELLAR_WRITTEN);

/** The same cellar as if its secret way and room 5 had never been written: what the players' picture must look like. */
export const CELLAR_WITHOUT_5 = level({
  ...CELLAR_WRITTEN,
  vtt: {
    ...CELLAR_WRITTEN.vtt,
    rooms: CELLAR_WRITTEN.vtt.rooms.filter(({ key }) => key !== '5'),
    corridors: CELLAR_WRITTEN.vtt.corridors.filter(([x0, y0]) => x0 !== 3 || y0 !== 6),
    doors: CELLAR_WRITTEN.vtt.doors.filter(({ x }) => x !== 3.5),
  },
  secrets: [],
});

/** What the party has seen of the cellar on page 98: room 1, its stair and most of the corridor; and room 2 as well. */
export const CELLAR_START: Runs = [...rect([1, 8, 6, 13]), ...rect([1, 13, 2, 15]), [6, 10, 8]];
export const CELLAR_ROOM_2: Runs = [...CELLAR_START, ...rect([11, 6, 12, 10]), ...rect([9, 1, 15, 6])];
/** The whole cellar but the secret way and the room behind it. */
export const CELLAR_WHOLE: Runs = [...CELLAR_ROOM_2, [14, 10, 2], [15, 3, 3], ...rect([18, 1, 22, 5]), ...rect([20, 5, 21, 8]), ...rect([16, 8, 23, 13]), [8, 11, 1], ...rect([7, 12, 11, 16])];

/** One small room, with nothing else. */
export const ONE_ROOM_WRITTEN = { vtt: { columns: 6, rows: 5, rooms: [{ key: '1', squares: [[1, 1, 5, 4]] }], doors: [] } } satisfies Written;
export const ONE_ROOM = level(ONE_ROOM_WRITTEN);

/** A cave with three ways in, one of them two squares wide, and a round room with a wide way in. */
export const THREE_WAYS_WRITTEN = {
  vtt: {
    columns: 20,
    rows: 12,
    rooms: [
      { key: '1', squares: [[5, 3, 10, 5], [4, 5, 11, 8], [6, 8, 10, 10]], shape: 'cave' },
      { key: '2', squares: [[14, 3, 19, 8]], shape: 'round' },
    ],
    corridors: [[1, 5, 4, 7], [7, 1, 8, 3], [11, 5, 14, 7], [16, 8, 17, 11]],
    doors: [
      { x: 4, y: 5.5, opening: true },
      { x: 4, y: 6.5, opening: true },
      { x: 7.5, y: 3 },
      { x: 11, y: 5.5, opening: true },
      { x: 11, y: 6.5, opening: true },
      { x: 14, y: 5.5, opening: true },
      { x: 14, y: 6.5, opening: true },
      { x: 16.5, y: 8, opening: true },
    ],
    features: [{ kind: 'pillar', squares: [7, 6, 8, 7], seen: true }, { kind: 'pit', at: [16.5, 5.5], seen: true }],
  },
} satisfies Written;
export const THREE_WAYS = level(THREE_WAYS_WRITTEN);

/** The largest level the grid allows in practice: 100 by 100 squares, a hundred rooms, corridors both ways. */
export const hundredWritten = (): Written => {
  const tens = Array.from({ length: 10 }, (_, i) => i * 10);
  return {
    vtt: {
      columns: 100,
      rows: 100,
      rooms: tens.flatMap((y) => tens.map((x) => ({ key: `${x / 10 + y + 1}`, squares: [[x + 1, y + 1, x + 7, y + 6]], ...((x + y) % 40 === 0 ? { shape: 'cave' } : {}) }))),
      corridors: tens.flatMap((y) => tens.flatMap((x): Rect[] => [...(x < 90 ? [[x + 7, y + 3, x + 11, y + 4] as Rect] : []), ...(y < 90 ? [[x + 3, y + 6, x + 4, y + 11] as Rect] : [])])),
      doors: tens.flatMap((y) => tens.flatMap((x) => [...(x < 90 ? [{ x: x + 7, y: y + 3.5 }, { x: x + 11, y: y + 3.5 }] : []), ...(y < 90 ? [{ x: x + 3.5, y: y + 6 }, { x: x + 3.5, y: y + 11 }] : [])])),
    },
  };
};
export const HUNDRED = () => level(hundredWritten());
