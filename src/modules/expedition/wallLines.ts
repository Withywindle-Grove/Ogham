// The straight walls of a level's drawing (crosshatch-maps CM2, step 1; #1860; hard rule 5). A door hidden from players
// must leave no joint in the wall it stands in. So the door and the wall's two parts are made one wall before anything is
// worked out from them, as if the file had never cut it; and at the end the pieces on one line are joined, end to end.

/** A straight wall, end to end, in squares from the grid's top-left. */
export type WallLine = readonly [x0: number, y0: number, x1: number, y1: number];

type Point = readonly [number, number];

// The two measures below are a hair off a round number, so that a file's round numbers never stand right on them.
/** How far a point may lie from a line, in squares, and still be on it: a file's numbers are rounded. */
export const NEAR = 0.00501;
/** A gap in a straight wall no wider than this, in squares, is none: a hidden wall a hair before the known one, once rounded, would leave one. */
const GAP = 0.05001;
/**
 * How far off one line the parts of a straight wall may lie when the file rounded them to a pixel, at 40 pixels a square
 * or more: each point half a pixel out both ways, so a point in the middle twice that off the line of the others.
 */
const PIXEL = Math.SQRT2 / 40;

/**
 * To a hundredth of a square, so that how a file cuts or rounds a slanted wall doesn't show; never -0. In two steps: a
 * half hundredth that the arithmetic misses by a last digit goes the same way.
 */
const fine = (n: number) => Math.round(Math.round(n * 1e6) / 1e4) / 100 + 0;

const startOf = ([x, y]: WallLine): Point => [x, y];
const endOf = ([, , x, y]: WallLine): Point => [x, y];
const apart = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** How far a point lies from the line through a and b, past their ends too. */
const offLine = ([x, y]: Point, a: Point, b: Point) => Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / apart(a, b);

/** How far a file's rounding (to four decimals, or finer) may move a wall's end, in squares, with room to spare. */
const HAIR = 0.0002;
/** The turn (its sine) from a to b to c, when c lies straight on: no more than rounding the shorter one's ends allows; else null. */
function straightOn(a: Point, b: Point, c: Point): number | null {
  const [first, second] = [apart(a, b), apart(b, c)];
  const [ux, uy, vx, vy] = [(b[0] - a[0]) / first, (b[1] - a[1]) / first, (c[0] - b[0]) / second, (c[1] - b[1]) / second];
  const turn = Math.abs(ux * vy - uy * vx);
  return ux * vx + uy * vy > 0 && turn <= (2 * HAIR) / Math.min(first, second) ? turn : null;
}

/** Whether a wall runs along one of the grid's lines. */
export const onGridLine = ([x0, y0, x1, y1]: WallLine) => (x0 === x1 && Number.isInteger(x0)) || (y0 === y1 && Number.isInteger(y0));

/** The walls with the hidden doors closed: each door is one with the wall that goes straight on at each of its ends. */
export function wallsClosed(walls: readonly WallLine[], doors: readonly WallLine[]): WallLine[] {
  const out = walls.filter((wall) => apart(startOf(wall), endOf(wall)) > 0);
  for (const door of doors) {
    let [from, to] = [startOf(door), endOf(door)];
    if (apart(from, to) === 0) continue;
    for (let end = 0; end < 2; end += 1) {
      // Of the walls that start at this end, the straightest on: another may leave it at a small angle.
      let best: { at: number; far: Point; turn: number } | null = null;
      for (const [at, wall] of out.entries())
        for (const [near, far] of [[startOf(wall), endOf(wall)], [endOf(wall), startOf(wall)]] as const) {
          const turn = apart(near, to) <= HAIR ? straightOn(from, to, far) : null;
          if (turn !== null && (!best || turn < best.turn)) best = { at, far, turn };
        }
      if (best) {
        out.splice(best.at, 1);
        to = best.far;
      }
      [from, to] = [to, from];
    }
    out.push([...from, ...to]);
  }
  return out;
}

/** A run of wall: its two ends, every joint in it, and the squares it was found in. */
interface WallRun {
  ends: readonly [Point, Point];
  joints: readonly Point[];
  squares: readonly Point[];
}

/** Two runs made one, when they lie on one line (to `near`) with no gap wider than `gap` between them; else null. */
function oneRun(a: WallRun, b: WallRun, gap: number, near = NEAR): WallRun | null {
  // The line between the two ends furthest apart: a short piece's own turn says little once it is rounded.
  const four = [...a.ends, ...b.ends];
  let ends = a.ends;
  for (const p of four) for (const q of four) if (apart(p, q) > apart(...ends)) ends = [p, q];
  const [from, to] = ends;
  // Together as long as end to end, but for the gap.
  if (apart(from, to) > apart(...a.ends) + apart(...b.ends) + gap) return null;
  if (![...four, ...a.joints, ...b.joints].every((point) => offLine(point, from, to) <= near)) return null;
  return { ends, joints: [...a.joints, ...b.joints, ...four], squares: [...a.squares, ...b.squares] };
}

/** The runs, those on one line made one wherever the gap between them is no wider than `gap`. */
function joinedRuns(runs: readonly WallRun[], gap: number): WallRun[] {
  // By square, so that a run is tried against those beside it only: a big map has thousands.
  const inSquare = new Map<string, Set<WallRun>>();
  const beside = (run: WallRun): Set<WallRun> => {
    const found = new Set<WallRun>();
    for (const [x, y] of run.squares) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) for (const other of inSquare.get(`${x + dx},${y + dy}`) ?? []) found.add(other);
    return found;
  };
  const out = new Set<WallRun>();
  for (const next of runs) {
    let run = next;
    for (let joined = true; joined; ) {
      joined = false;
      for (const other of beside(run)) {
        const one = oneRun(run, other, gap);
        if (!one) continue;
        out.delete(other);
        for (const square of other.squares) inSquare.get(String(square))!.delete(other);
        [run, joined] = [one, true];
      }
    }
    out.add(run);
    for (const square of run.squares) {
      const there = inSquare.get(String(square));
      if (there) there.add(run);
      else inSquare.set(String(square), new Set([run]));
    }
  }
  return [...out];
}

/** Two runs that meet end to end, made one, and how far their joint lies off its line. */
interface Mend {
  pair: readonly [WallRun, WallRun];
  one: WallRun;
  off: number;
}

/**
 * The runs, those that meet end to end made one where they go straight on but for a pixel's rounding: the straightest
 * first. Every wall is treated alike, with a hidden door in it or not: a wall mended at its door only would stand out.
 * That closes a door in a straight wall. It does not for each wall that a file could hold: a door cut inside a piece of a
 * round wall, or in a wall a degree or two off a grid line, may still leave a joint. No level is drawn from a file's own
 * walls today (crosshatch-maps CM6, left out): the ticket that brings it has to close these first.
 */
function mendedRuns(runs: readonly WallRun[]): WallRun[] {
  // By where they end, so that a run is tried against those that meet it only.
  const ending = new Map<string, Set<WallRun>>();
  const places = ({ ends }: WallRun) => ends.map(([x, y]): Point => [Math.round(x), Math.round(y)]);
  const meeting = (run: WallRun): Set<WallRun> => {
    const found = new Set(places(run).flatMap(([x, y]) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].flatMap((dx) => [...(ending.get(`${x + dx},${y + dy}`) ?? [])]))));
    found.delete(run);
    return found;
  };
  const add = (run: WallRun) => {
    for (const place of places(run)) ending.set(String(place), (ending.get(String(place)) ?? new Set()).add(run));
  };
  const mends = (run: WallRun): Mend[] =>
    [...meeting(run)].flatMap((other) => {
      const joint = run.ends.find((end) => other.ends.some((at) => apart(end, at) <= NEAR));
      const one = joint ? oneRun(run, other, NEAR, PIXEL) : null;
      return one ? [{ pair: [run, other] as const, one, off: offLine(joint!, ...one.ends) }] : [];
    });
  const left = new Set(runs);
  let waiting: Mend[] = [];
  for (const run of runs) {
    waiting.push(...mends(run));
    add(run);
  }
  while (waiting.length > 0) {
    const { pair, one } = waiting.reduce((best, mend) => (mend.off < best.off ? mend : best));
    for (const run of pair) {
      left.delete(run);
      for (const place of places(run)) ending.get(String(place))!.delete(run);
    }
    waiting = [...waiting.filter((mend) => !mend.pair.some((run) => pair.includes(run))), ...mends(one)];
    left.add(one);
    add(one);
  }
  return [...left];
}

/** The same for spans of one grid line. */
function joinedSpans(spans: readonly (readonly [number, number])[], gap: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1] + gap) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

const inOrder = (a: WallLine, b: WallLine) => a[1] - b[1] || a[0] - b[0] || a[3] - b[3] || a[2] - b[2];

/**
 * The pieces (each within one square, or on the edge of two), those that lie end to end on one line made one. A run
 * shorter than a file's own error is dropped, but only once the touching ones are joined: a wall may be cut anywhere.
 */
export function joinedLines(pieces: readonly WallLine[]): WallLine[] {
  const out: WallLine[] = [];
  // On the grid's lines: by line, from its first point on.
  const spans = new Map<string, [number, number][]>();
  for (const [x0, y0, x1, y1] of pieces.filter(onGridLine)) {
    const key = x0 === x1 ? `x${x0}` : `y${y0}`;
    const span: [number, number] = x0 === x1 ? [Math.min(y0, y1), Math.max(y0, y1)] : [Math.min(x0, x1), Math.max(x0, x1)];
    const there = spans.get(key);
    if (there) there.push(span);
    else spans.set(key, [span]);
  }
  for (const [key, on] of spans) {
    const at = Number(key.slice(1));
    const long = joinedSpans(on, NEAR).filter(([from, to]) => to - from > NEAR);
    for (const [from, to] of joinedSpans(long, GAP)) out.push(key.startsWith('x') ? [at, from, at, to] : [from, at, to, at]);
  }
  // A file's other walls: each piece joins the runs it lies on.
  const others = pieces.filter((line) => !onGridLine(line)).sort(inOrder).map((line): WallRun => {
    const [x0, y0, x1, y1] = line;
    return { ends: [startOf(line), endOf(line)], joints: [], squares: [[Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2)]] };
  });
  const long = joinedRuns(others, NEAR).filter(({ ends }) => apart(...ends) > NEAR);
  for (const { ends: [a, b] } of mendedRuns(joinedRuns(long, GAP))) out.push([...a, ...b]);
  return out
    .map(([x0, y0, x1, y1]): WallLine => [fine(x0), fine(y0), fine(x1), fine(y1)])
    // The order of its two ends is settled once they are rounded, so that it tells nothing either.
    .map((line): WallLine => (line[0] < line[2] || (line[0] === line[2] && line[1] < line[3]) ? line : [...endOf(line), ...startOf(line)]))
    .filter(([x0, y0, x1, y1]) => x0 !== x1 || y0 !== y1)
    .sort(inOrder);
}
