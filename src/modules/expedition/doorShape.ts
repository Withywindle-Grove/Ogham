// How a door stands on a dungeon map, as an architect draws it (SB21; pts-23, pts-24, pts-32; 97-G101, 97-G102, 97-P31;
// #1793): shut, a block on the wall; open, a leaf with the arc it swings; broken, its leaf in two pieces; secret, a dashed
// block (the GM's alone). The side it swings to goes by the door's line alone, so the GM's map and the players' agree
// and the drawing says nothing of what lies beyond. A door of a square and a half or more has two leaves. In squares. Pure.
import type { GridDoor } from './dungeonMaps.ts';
import type { SquarePoint } from './vttReader.ts';

export type DoorLook = 'shut' | 'open' | 'broken' | 'secret';

/** How thick a shut door stands across its wall, in squares. */
export const DOOR_THICK = 0.4;
/** From this length on, in squares, a door opens in two leaves. */
export const TWO_LEAVES = 1.5;

/** A door's leaf: the end it hangs from, the way to its other jamb and the way it swings (each one long), its length. */
export interface DoorLeaf {
  hinge: SquarePoint;
  along: SquarePoint;
  out: SquarePoint;
  length: number;
}

/** A door's leaves; none for a line with no length. It hangs from its left end (upright, its top one) and swings up or,
 *  upright, to the right; on the map's top or right edge the other way, so that it stays on the picture. `columns`: how
 *  many squares wide the map is. */
export function doorLeaves(line: GridDoor['line'], columns = Infinity): DoorLeaf[] {
  const [a, b] = [line[0], line[line.length - 1]];
  if (!a || !b) return [];
  const flat = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
  const [hinge, far] = (flat ? a[0] <= b[0] : a[1] <= b[1]) ? [a, b] : [b, a];
  const length = Math.hypot(far[0] - hinge[0], far[1] - hinge[1]);
  if (!(length > 0)) return [];
  const along = { x: (far[0] - hinge[0]) / length, y: (far[1] - hinge[1]) / length };
  // Never `-0`, which a drawing would print.
  const inward = flat ? hinge[1] <= 0 : hinge[0] >= columns;
  const out = inward ? { x: -along.y || 0, y: along.x || 0 } : { x: along.y || 0, y: -along.x || 0 };
  const from = { x: hinge[0], y: hinge[1] };
  if (length < TWO_LEAVES) return [{ hinge: from, along, out, length }];
  return [
    { hinge: from, along, out, length: length / 2 },
    { hinge: { x: far[0], y: far[1] }, along: { x: -along.x || 0, y: -along.y || 0 }, out, length: length / 2 },
  ];
}

/** The box a door's drawing takes, for the ring round the one tapped. */
export interface DoorBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function doorBox(line: GridDoor['line'], look: DoorLook, columns = Infinity): DoorBox | null {
  const half = DOOR_THICK / 2;
  const swings = look === 'open' || look === 'broken';
  const points = doorLeaves(line, columns).flatMap(({ hinge, along, out, length }) =>
    [0, length].flatMap((l) => [-half, swings ? length : half].map((o) => ({ x: hinge.x + along.x * l + out.x * o, y: hinge.y + along.y * l + out.y * o }))),
  );
  if (points.length === 0) return null;
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
