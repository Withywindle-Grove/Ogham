// The hatch of a level that the app draws (crosshatch-maps CM2, step 2; #1861; page 98): small patches of short strokes in
// the rock beside the floor, each patch turned another way. One fixed field over the whole level: a patch's place, turn
// and strokes come from its place alone, and it shows when it lies near a floor of the drawing. So a new room adds patches
// and moves none, the same drawing gives the same hatch on every device, and a part the viewer doesn't know changes
// nothing (hard rule 5: the drawing doesn't hold it). Pure; no random number.
import { placed, UNIT, type OpenEnd, type SquareSet } from './crosshatchUnits.ts';

type Point = readonly [number, number];

/** The strokes of one block of the hatch. */
export interface HatchBlock {
  key: string;
  d: string;
}

/** How the hatch is made at a size: a patch's size and how far from the floor it reaches, in squares, and its strokes. */
export interface HatchGrain {
  cell: number;
  reach: number;
  strokes: number;
}

/** Under this many pixels a square the patches are larger and have three strokes, so that they don't turn grey (98-P1, 98-P2). */
export const SMALL_SQUARE = 22;
const LARGE: HatchGrain = { cell: 0.56, reach: 1.05, strokes: 4 };

/**
 * The grain for a square shown this many pixels wide. On a small map it is set to the screen, a whole pixel at a time, so
 * that a zoom doesn't make a new hatch at every frame.
 */
export function hatchGrain(square: number): HatchGrain {
  if (square >= SMALL_SQUARE) return LARGE;
  const whole = Math.max(1, Math.floor(square));
  return { cell: Math.max(LARGE.cell, 11 / whole), reach: Math.max(1, 13 / whole), strokes: 3 };
}

/** The hatch is given in blocks of this many squares a side, so that a browser draws only those on the screen. */
const BLOCK = 8;
/** No patch stands this near to an open end's middle ground: the dots stand there. */
const END_CLEAR = 1.25;

const text = (n: number) => String(Math.round(n * UNIT * 10) / 10);

/** The neighbours whose patches may cut a patch off, the nearest first, so that the far ones seldom have to. */
const AROUND: readonly Point[] = [-2, -1, 0, 1, 2]
  .flatMap((dy) => [-2, -1, 0, 1, 2].map((dx): Point => [dx, dy]))
  .filter(([dx, dy]) => dx !== 0 || dy !== 0)
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

/** The part of a patch's ground that is nearer to its middle than to another's: what lies on this side of the line between them. */
function nearer(ground: readonly Point[], [x, y]: Point, [u, v]: Point): readonly Point[] {
  const [nx, ny] = [u - x, v - y];
  const half = (u * u + v * v - x * x - y * y) / 2;
  const past = ([p, q]: Point) => p * nx + q * ny - half;
  if (ground.every((at) => past(at) <= 0)) return ground;
  const out: Point[] = [];
  let from = ground[ground.length - 1]!;
  let a = past(from);
  for (const to of ground) {
    const b = past(to);
    if (a * b < 0) out.push([from[0] + ((to[0] - from[0]) * a) / (a - b), from[1] + ((to[1] - from[1]) * a) / (a - b)]);
    if (b <= 0) out.push(to);
    [from, a] = [to, b];
  }
  return out;
}

/** The square of a length: `Math.hypot` is slow, and this runs some hundred thousand times on a large level. */
const squared = (dx: number, dy: number) => dx * dx + dy * dy;

/** Whether a point lies this near to a floor of the set. */
function nearFloor(floor: SquareSet, [x, y]: Point, most: number): boolean {
  for (let row = Math.floor(y - most); row <= y + most; row += 1)
    for (let column = Math.floor(x - most); column <= x + most; column += 1)
      if (floor.has(column, row) && squared(Math.max(column - x, 0, x - column - 1), Math.max(row - y, 0, y - row - 1)) <= most * most) return true;
  return false;
}

/** Whether a patch would lie wholly under straight-walled floor, where nobody sees it. */
function covered(plain: SquareSet, [x, y]: Point, cell: number): boolean {
  for (let row = Math.floor(y - cell); row <= y + cell; row += 1) for (let column = Math.floor(x - cell); column <= x + cell; column += 1) if (!plain.has(column, row)) return false;
  return true;
}

/** How far a point lies from an open end's clear ground: the middle of the first square past it, as wide as the end. */
function fromEnd({ x, y, half, out: [dx, dy] }: OpenEnd, [px, py]: Point): number {
  const along = Math.max(0, half - 0.5);
  const [ex, ey] = [px - (x + dx * 0.9), py - (y + dy * 0.9)];
  return Math.hypot(Math.max(0, Math.abs(ex) - Math.abs(dy) * along), Math.max(0, Math.abs(ey) - Math.abs(dx) * along));
}

/** A patch's strokes, as a path: side by side across its ground, each a little shorter than the ground and a little bent. */
function strokesOf(ground: readonly Point[], [x, y]: Point, [i, j]: Point, { cell, strokes }: HatchGrain): string {
  const turn = placed(i, j, 6) * Math.PI;
  const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
  const across = ground.map(([p, q]) => -(p - x) * dy + (q - y) * dx);
  const along = ground.map(([p, q]) => (p - x) * dx + (q - y) * dy);
  const [low, high] = [Math.min(...across), Math.max(...across)];
  const bend = (placed(i, j, 60) - 0.5) * 0.06 * cell;
  const at = (t: number, off: number) => `${text(x + dx * t - dy * off)} ${text(y + dy * t + dx * off)}`;
  let path = '';
  for (let n = 0; n < strokes; n += 1) {
    const off = low + ((high - low) * (n + 0.5)) / strokes;
    const met: number[] = [];
    ground.forEach((_, m) => {
      const next = (m + 1) % ground.length;
      const [a, b] = [across[m]! - off, across[next]! - off];
      if (a * b < 0) met.push(along[m]! + ((along[next]! - along[m]!) * a) / (a - b));
    });
    if (met.length < 2) continue;
    const [first, last] = [Math.min(...met), Math.max(...met)];
    const from = first + (last - first) * (0.03 + 0.1 * placed(i, j, 20 + n));
    const to = last - (last - first) * (0.03 + 0.1 * placed(i, j, 40 + n));
    if (to - from >= 0.1 * cell) path += `M${at(from, off)}Q${at((from + to) / 2, off + bend)} ${at(to, off)}`;
  }
  return path;
}

/**
 * The hatch round a floor, as one path a block. `plain`: the squares that the floor covers whole (a cave or a round room
 * doesn't cover its squares' corners).
 */
function makeHatch(floor: SquareSet, plain: SquareSet, ends: readonly OpenEnd[], grain: HatchGrain): HatchBlock[] {
  const { cell, reach } = grain;
  // Each patch's middle, worked out once: the patches round it ask for it too.
  const middles = new Map<number, Point>();
  const middle = (i: number, j: number): Point => {
    const key = j * 65536 + i;
    const known = middles.get(key);
    if (known) return known;
    const at: Point = [(i + 0.5 + (placed(i, j, 3) - 0.5) * 0.8) * cell, (j + 0.5 + (placed(i, j, 4) - 0.5) * 0.8) * cell];
    middles.set(key, at);
    return at;
  };
  const blocks = new Map<string, string>();
  const [x0, y0, x1, y1] = floor.box;
  const past = reach * 1.22 + cell;
  for (let j = Math.floor((y0 - past) / cell); j <= (y1 + past) / cell; j += 1)
    for (let i = Math.floor((x0 - past) / cell); i <= (x1 + past) / cell; i += 1) {
      const seed = middle(i, j);
      // A ragged edge: each patch has a reach of its own.
      const own = reach * (0.72 + 0.5 * placed(i, j, 5));
      if (!nearFloor(floor, seed, own) || covered(plain, seed, cell) || ends.some((end) => fromEnd(end, seed) < END_CLEAR)) continue;
      const [x, y] = seed;
      let ground: readonly Point[] = [[x - cell, y - cell], [x + cell, y - cell], [x + cell, y + cell], [x - cell, y + cell]];
      // The square of how far the ground reaches from the middle.
      let farthest = Infinity;
      for (const [di, dj] of AROUND) {
        const other = middle(i + di, j + dj);
        // The line between the two middles lies past all of the ground: nothing to cut.
        if (squared(other[0] - x, other[1] - y) >= farthest * 4) continue;
        const left = nearer(ground, seed, other);
        if (left !== ground) farthest = left.reduce((most, [p, q]) => Math.max(most, squared(p - x, q - y)), 0);
        ground = left;
      }
      const path = ground.length < 3 ? '' : strokesOf(ground, seed, [i, j], grain);
      const key = `${Math.floor(x / BLOCK)},${Math.floor(y / BLOCK)}`;
      if (path) blocks.set(key, (blocks.get(key) ?? '') + path);
    }
  return [...blocks].map(([key, d]) => ({ key, d }));
}

/** The hatches made, by floor and by patch size: kept while the drawing is, so that zooming back makes none again. */
const made = new WeakMap<SquareSet, Map<number, readonly HatchBlock[]>>();

/** The hatch round a drawing's floor (`makeHatch`). */
export function hatchPaths(floor: SquareSet, plain: SquareSet, ends: readonly OpenEnd[], grain: HatchGrain): readonly HatchBlock[] {
  const sizes = made.get(floor) ?? new Map<number, readonly HatchBlock[]>();
  made.set(floor, sizes);
  const hatch = sizes.get(grain.cell) ?? makeHatch(floor, plain, ends, grain);
  sizes.set(grain.cell, hatch);
  return hatch;
}
