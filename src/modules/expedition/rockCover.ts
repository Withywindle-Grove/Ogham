// The map's own rock copied over what "the whole level" leaves out (#1816; docs/specs/scene-build.md, SB20; hard rule 5;
// Francis, 23 Dec 2026: "Copy the map's own rock"). On a map whose walls leave the rock open, a room behind a secret door
// not found yet was the only dark box on the players' map. In their copy of the picture its squares, and the rock's
// squares beside them (the room's outline and its hatching are printed there), are painted with rock from elsewhere on
// the same picture.
//   * What the rock is: the cleared squares reached from the grid's edge without crossing a wall, a door, a line printed
//     between two squares, or a room of the pack.
//   * Which rock goes where: by the squares around it. A square with a known room to its left gets rock that has a room
//     to its left, so the outer half of that room's wall and its hatching stay. First whole patches moved together, so
//     hatching runs on; then what is left in quarter squares, turned over where that is needed; last plain rock, short
//     of the known floor.
//   * No open rock on the map: none is copied, and every square left out is dark. The rock is dark there too, so
//     nothing stands out.
// The same map and squares always give the same cover. Pure but for the painter; every example is invented.
import type { GridDoor, Square } from './dungeonMaps.ts';
import { canStep, walkGrid } from './gridPath.ts';
import type { PatchGrid } from './wallPatches.ts';

/** A small copy of the picture: `each` pixels a square both ways, four bytes a pixel, row by row. */
export interface SmallPicture {
  each: number;
  data: Uint8ClampedArray;
}

/** The level's grid; the squares a door touches are never copied from. */
type RockGrid = Omit<PatchGrid, 'doors'> & { doors: readonly (Pick<GridDoor, 'line'> & Partial<Pick<GridDoor, 'squares'>>)[] };

/** A piece of rock copied: a whole square, or a quarter of one (0 or 1 from its left and its top), turned over or not. */
export interface RockPiece {
  to: Square;
  from: Square;
  quarter?: { to: Square; from: Square };
  /** The sides of a quarter that stay as they are, by known floor: a strip along its outer edge, across and down. */
  short?: { x: boolean; y: boolean };
}

/** How alike two squares look: the most their mean colours and their spreads of light may differ (0 to 255). */
const ALIKE = { colour: 22, spread: 14 } as const;
/** How many squares of hatched or marked rock may lie between plain rock and the last square taken as rock. */
const RING = 2;
/** The patches moved together, in squares, and how many places each is tried at. */
const PATCH = 8;
const TRIES = 1500;
/** The strip left beside known floor by the last of the pieces, in squares. */
export const ROCK_STRIP = 0.12;

const AROUND: readonly Square[] = [[0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]];

interface Look {
  colour: readonly [number, number, number];
  spread: number;
}

const light = (data: Uint8ClampedArray, i: number) => 0.3 * data[i]! + 0.59 * data[i + 1]! + 0.11 * data[i + 2]!;

/** A square's look: the mean colour and the spread of light of its middle (its grid lines and walls left out). Pure. */
function lookOf(picture: SmallPicture, width: number, [x, y]: Square): Look {
  const { each, data } = picture;
  const edge = Math.floor(each / 5);
  const sum = [0, 0, 0];
  let [count, lights, squares] = [0, 0, 0];
  for (let v = edge; v < each - edge; v += 1)
    for (let u = edge; u < each - edge; u += 1) {
      const i = ((y * each + v) * width * each + x * each + u) * 4;
      for (let c = 0; c < 3; c += 1) sum[c]! += data[i + c]!;
      const l = light(data, i);
      lights += l;
      squares += l * l;
      count += 1;
    }
  const mean = lights / count;
  return { colour: [sum[0]! / count, sum[1]! / count, sum[2]! / count], spread: Math.sqrt(Math.max(0, squares / count - mean * mean)) };
}
const alike = (a: Look, b: Look) => Math.abs(a.spread - b.spread) <= ALIKE.spread && a.colour.every((c, i) => Math.abs(c - b.colour[i]!) <= ALIKE.colour);

/** Whether a solid line is printed along the edge between two squares side by side: much darker than plain rock. Pure. */
function lineBetween(picture: SmallPicture, width: number, height: number, a: Square, b: Square, plain: number): boolean {
  const { each, data } = picture;
  const across = a[1] === b[1];
  const at = (across ? Math.max(a[0], b[0]) : Math.max(a[1], b[1])) * each;
  const start = (across ? a[1] : a[0]) * each;
  const most = (across ? width : height) * each;
  for (let off = -2; off <= 1; off += 1) {
    const line = at + off;
    if (line < 0 || line >= most) continue;
    let dark = 0;
    for (let n = 0; n < each; n += 1) {
      const [px, py] = across ? [line, start + n] : [start + n, line];
      if (light(data, (py * width * each + px) * 4) < plain - 60) dark += 1;
    }
    if (dark >= each * 0.9) return true;
  }
  return false;
}

/** The commonest look among `squares`, and how many share it. Pure. */
function commonest(squares: readonly number[], look: (i: number) => Look): Look | null {
  let best: { look: Look; count: number } | null = null;
  // Enough of them, evenly spread, on a very large map.
  const step = Math.max(1, Math.floor(squares.length / 400));
  const some = squares.filter((_, n) => n % step === 0).map(look);
  for (const l of some) {
    const count = some.filter((other) => alike(l, other)).length;
    if (!best || count > best.count) best = { look: l, count };
  }
  return best?.look ?? null;
}

/** An even spread of numbers from a square, so the pieces beside each other are not the same one again. */
const spreadOf = ([x, y]: Square, more: number) => ((x * 73856093) ^ (y * 19349663) ^ (more * 83492791)) >>> 0;

/**
 * The pieces of rock that cover every square not `cleared`; null when no open rock is found (all of it stays dark).
 * `rooms`: the squares of the pack's rooms on the level, never taken for rock. Pure.
 */
export function rockCover(grid: RockGrid, cleared: readonly Square[], rooms: readonly Square[], picture: SmallPicture): RockPiece[] | null {
  const { width, height } = grid;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  const squareOf = (i: number): Square => [i % width, Math.floor(i / width)];
  const marked = (squares: readonly Square[]) => {
    const out = new Uint8Array(width * height);
    for (const [x, y] of squares) if (on(x, y)) out[y * width + x] = 1;
    return out;
  };
  const clear = marked(cleared);
  const room = marked(rooms);
  const looks = new Map<number, Look>();
  const look = (i: number) => {
    const known = looks.get(i) ?? lookOf(picture, width, squareOf(i));
    looks.set(i, known);
    return known;
  };

  // The rock: from the grid's edge, where most of what is cleared looks the same.
  const edge: number[] = [];
  for (let i = 0; i < width * height; i += 1) {
    const [x, y] = squareOf(i);
    if ((x === 0 || y === 0 || x === width - 1 || y === height - 1) && clear[i] && !room[i]) edge.push(i);
  }
  const plain = commonest(edge, look);
  if (!plain) return null;
  const plainLight = 0.3 * plain.colour[0] + 0.59 * plain.colour[1] + 0.11 * plain.colour[2];
  const walk = walkGrid(grid, new Set(grid.doors.keys()));
  // Per square: 0 not rock, else 1 plus how many squares of marked rock lie since the last plain one.
  const rock = new Uint8Array(width * height);
  let queue = edge.filter((i) => alike(look(i), plain));
  for (const i of queue) rock[i] = 1;
  while (queue.length > 0) {
    const next: number[] = [];
    for (const i of queue) {
      const from = squareOf(i);
      for (const [dx, dy] of AROUND.slice(0, 4)) {
        const to: Square = [from[0] + dx, from[1] + dy];
        const n = to[1] * width + to[0];
        if (!on(to[0], to[1]) || !clear[n] || room[n] || !canStep(walk, from, to)) continue;
        const far = alike(look(n), plain) ? 1 : rock[i]! + 1;
        if (far > RING + 1 || (rock[n] && rock[n] <= far) || lineBetween(picture, width, height, from, to, plainLight)) continue;
        rock[n] = far;
        next.push(n);
      }
    }
    queue = next;
  }

  const near = (i: number, is: (n: number) => boolean) => {
    const [x, y] = squareOf(i);
    return AROUND.some(([dx, dy]) => on(x + dx, y + dy) && is((y + dy) * width + x + dx));
  };
  // Each square's surroundings: known floor on each of the eight sides, and the grid's own edge.
  const around = (i: number) => {
    const [x, y] = squareOf(i);
    return AROUND.reduce((bits, [dx, dy], side) => {
      if (!on(x + dx, y + dy)) return side < 4 ? bits | (256 << side) : bits;
      const n = (y + dy) * width + x + dx;
      return clear[n] && !rock[n] ? bits | (1 << side) : bits;
    }, 0);
  };
  const targets: number[] = [];
  const doors = marked(grid.doors.flatMap((d) => d.squares ?? []));
  const sources = new Map<number, number[]>();
  const source = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    if (!clear[i] || (rock[i] && near(i, (n) => !clear[n]))) targets.push(i);
    else if (rock[i] && !doors[i]) {
      const bits = around(i);
      // Rock with no floor beside it is plain: anything else printed there (a title, the scale) is not copied.
      if ((bits & 255) === 0 && rock[i] !== 1) continue;
      source[i] = 1;
      sources.set(bits, [...(sources.get(bits) ?? []), i]);
    }
  }
  if (targets.length === 0) return [];
  // Two patches of quarters by what is beside them: across, down, and at the corner where neither is floor.
  const besides = (bits: number, [qx, qy]: Square) => {
    const across = (bits >> (qx ? 1 : 3)) & 1;
    const down = (bits >> (qy ? 2 : 0)) & 1;
    const corner = (bits >> (qy ? (qx ? 6 : 7) : qx ? 5 : 4)) & 1;
    return across | (down << 1) | (across || down ? 0 : corner << 2);
  };
  const QUARTERS: readonly Square[] = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const quarters = new Map<number, { from: Square; quarter: Square }[]>();
  for (const [bits, list] of sources)
    for (const quarter of QUARTERS) {
      const kind = besides(bits, quarter);
      quarters.set(kind, (quarters.get(kind) ?? []).concat(list.map((i) => ({ from: squareOf(i), quarter }))));
    }
  const openRock = quarters.get(0);
  if (!openRock) return null;

  const pieces: RockPiece[] = [];
  const bitsOf = new Map(targets.map((i) => [i, around(i)]));
  const patches = new Map<string, number[]>();
  for (const i of targets) {
    const key = squareOf(i).map((n) => Math.floor(n / PATCH)).join();
    patches.set(key, [...(patches.get(key) ?? []), i]);
  }
  for (const patch of patches.values()) {
    let left = patch;
    while (left.length > 0) {
      // The square with the fewest places to come from decides where the patch is tried.
      const places = (i: number) => sources.get(bitsOf.get(i)!)?.length ?? 0;
      const rarest = left.filter((i) => places(i) > 0).sort((a, b) => places(a) - places(b))[0];
      if (rarest === undefined) break;
      const list = sources.get(bitsOf.get(rarest)!)!;
      const step = Math.max(1, Math.floor(list.length / TRIES));
      const start = spreadOf(squareOf(rarest), 0) % list.length;
      const [ax, ay] = squareOf(rarest);
      const lands = (i: number, [dx, dy]: Square) => {
        const [x, y] = squareOf(i);
        const n = (y + dy) * width + x + dx;
        return on(x + dx, y + dy) && source[n] === 1 && around(n) === bitsOf.get(i);
      };
      let best: { by: Square; count: number } | null = null;
      for (let n = 0; n < list.length; n += step) {
        const [sx, sy] = squareOf(list[(n + start) % list.length]!);
        const by: Square = [sx - ax, sy - ay];
        const count = left.filter((i) => lands(i, by)).length;
        if (!best || count > best.count) best = { by, count };
        if (best.count === left.length) break;
      }
      const { by } = best!;
      for (const i of left.filter((n) => lands(n, by))) {
        const [x, y] = squareOf(i);
        pieces.push({ to: [x, y], from: [x + by[0], y + by[1]] });
      }
      left = left.filter((i) => !lands(i, by));
    }
    for (const i of left)
      for (const quarter of QUARTERS) {
        const to = squareOf(i);
        const kind = besides(bitsOf.get(i)!, quarter);
        const of = quarters.get(kind);
        const list = of ?? openRock;
        // Not turned over where one can be had, so a map lit from one side stays so.
        const same = list.filter((q) => q.quarter[0] === quarter[0] && q.quarter[1] === quarter[1]);
        const from = same.length > 0 ? same : list;
        const taken = from[spreadOf(to, quarter[0] + 2 * quarter[1]) % from.length]!;
        pieces.push({ to, from: taken.from, quarter: { to: quarter, from: taken.quarter }, ...(of ? {} : { short: { x: (kind & 1) === 1, y: (kind & 2) === 2 } }) });
      }
  }
  return pieces;
}

/** The most pixels of the small copy (about 32 MB while it is read) and the most a square has in it. */
const SMALL = { pixels: 8_000_000, each: 16 } as const;

/** The small copy the rock is looked for on; null when it can't be made. */
export function smallPicture(image: ImageBitmap, scale: { x: number; y: number }, grid: Pick<PatchGrid, 'width' | 'height'>): SmallPicture | null {
  const each = Math.min(SMALL.each, Math.floor(Math.sqrt(SMALL.pixels / (grid.width * grid.height))));
  const canvas = document.createElement('canvas');
  canvas.width = grid.width * each;
  canvas.height = grid.height * each;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, grid.width * scale.x, grid.height * scale.y, 0, 0, canvas.width, canvas.height);
  return { each, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
}

/** Paints the pieces over the picture drawn on `context`, each from the picture itself, whole pixels to whole pixels. */
export function paintRock(context: CanvasRenderingContext2D, image: ImageBitmap, pieces: readonly RockPiece[], scale: { x: number; y: number }): void {
  /** A square's (or its half's) first pixel and size along one way. */
  const span = (square: number, half: number | null, size: number): [number, number] => {
    const a = Math.round((square + (half === 1 ? 0.5 : 0)) * size);
    const b = Math.round((square + (half === 0 ? 0.5 : 1)) * size);
    return [a, b - a];
  };
  for (const { to, from, quarter, short } of pieces) {
    let [x, w] = span(to[0], quarter ? quarter.to[0] : null, scale.x);
    let [y, h] = span(to[1], quarter ? quarter.to[1] : null, scale.y);
    const [sx, sw] = span(from[0], quarter ? quarter.from[0] : null, scale.x);
    const [sy, sh] = span(from[1], quarter ? quarter.from[1] : null, scale.y);
    if (!quarter) {
      context.drawImage(image, sx, sy, sw, sh, x, y, w, h);
      continue;
    }
    if (short?.x) {
      const strip = Math.ceil(ROCK_STRIP * scale.x);
      if (quarter.to[0] === 0) x += strip;
      w -= strip;
    }
    if (short?.y) {
      const strip = Math.ceil(ROCK_STRIP * scale.y);
      if (quarter.to[1] === 0) y += strip;
      h -= strip;
    }
    const [fx, fy] = [quarter.to[0] === quarter.from[0] ? 1 : -1, quarter.to[1] === quarter.from[1] ? 1 : -1];
    context.save();
    context.translate(fx === 1 ? x : x + w, fy === 1 ? y : y + h);
    context.scale(fx, fy);
    context.drawImage(image, sx, sy, sw, sh, 0, 0, w, h);
    context.restore();
  }
}
