// The parts of a map file's walls that players look onto (crosshatch-maps CM2, step 1; #1860; hard rule 5). A file's wall
// may stand inside a square, and the walls of a hidden room may start in the same square, behind it. Players get the part
// of each wall that is in a straight line of sight from the middle of a known square: the wall's own, or one beside it.
// What stands behind a wall changes no line of sight, so it leaves no trace; and where a file cuts a wall says nothing,
// because the parts are worked out to the point and not a piece at a time.
import type { Square } from './dungeonMaps.ts';
import type { WallLine } from './levelDrawing.ts';

/** A piece of wall within one square, or on the edge of two, with the squares it touches (`wallPieces`). */
export interface WallPiece {
  line: WallLine;
  squares: readonly Square[];
}

type Point = readonly [number, number];
/** A part of a piece, from 0 at its first end to 1 at its last. */
type Part = readonly [from: number, to: number];

/** Closer than this to a line, in squares, a point is on it: the arithmetic's own error, far less than a file's. */
const TOUCH = 1e-9;

/** Which side of the line a to b a point lies on, and how far (times the line's length). */
const sideOf = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

/** The part of the wall a to b that the wall c to d hides from an eye; null when it hides none of it. */
function hiddenPart(eye: Point, a: Point, b: Point, c: Point, d: Point): Part | null {
  const turn = Math.sign(sideOf(eye, c, d));
  const eyeSide = sideOf(c, d, eye);
  // Seen end on, a wall hides nothing.
  if (Math.abs(eyeSide) <= TOUCH) return null;
  let [from, to] = [0, 1];
  // Hidden: between the lines of sight past its two ends, and beyond it. Each is a straight measure along a to b.
  for (const measure of [(p: Point) => turn * sideOf(eye, c, p), (p: Point) => -turn * sideOf(eye, d, p), (p: Point) => -Math.sign(eyeSide) * sideOf(c, d, p) - TOUCH]) {
    const [first, last] = [measure(a), measure(b)];
    if (first < 0 && last < 0) return null;
    if (first < 0) from = Math.max(from, first / (first - last));
    else if (last < 0) to = Math.min(to, first / (first - last));
  }
  return from < to ? [from, to] : null;
}

/** The parts between 0 and 1 that none of the given parts covers. */
function leftOver(parts: readonly Part[]): Part[] {
  const out: Part[] = [];
  let at = 0;
  for (const [from, to] of [...parts].sort((a, b) => a[0] - b[0])) {
    if (from > at) out.push([at, from]);
    at = Math.max(at, to);
  }
  if (at < 1) out.push([at, 1]);
  return out;
}

/** How far a point lies from a wall. */
function awayFrom([x0, y0, x1, y1]: WallLine, [x, y]: Point): number {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x0 + t * dx - x, y0 + t * dy - y);
}

const onEdge = ([x0, y0, x1, y1]: WallLine) => (x0 === x1 && Number.isInteger(x0)) || (y0 === y1 && Number.isInteger(y0));

/**
 * What players who know the squares `knows` holds see of each piece. `near`: how far a file's numbers may be off. A piece
 * seen end on, or a part shorter than that, is not seen from there; and nobody looks from a middle that a wall runs through.
 */
export function wallsInSight(pieces: readonly WallPiece[], knows: (square: Square) => boolean, near: number): WallPiece[] {
  const inSquare = new Map<string, WallLine[]>();
  for (const { line, squares } of pieces)
    for (const square of squares) {
      const there = inSquare.get(String(square));
      if (there) there.push(line);
      else inSquare.set(String(square), [line]);
    }
  const wallsIn = (square: Square) => inSquare.get(String(square)) ?? [];

  /** The parts of a wall in a square that are hidden from the middle of another; null when nothing of it is seen. */
  const hiddenFrom = (from: Square, line: WallLine, square: Square): Part[] | null => {
    const eye: Point = [from[0] + 0.5, from[1] + 0.5];
    const [a, b]: [Point, Point] = [[line[0], line[1]], [line[2], line[3]]];
    if (Math.abs(sideOf(a, b, eye)) <= near * Math.hypot(b[0] - a[0], b[1] - a[1])) return null;
    if (wallsIn(from).some((wall) => awayFrom(wall, eye) <= near)) return null;
    const parts: Part[] = [];
    for (let y = Math.min(from[1], square[1]); y <= Math.max(from[1], square[1]); y += 1)
      for (let x = Math.min(from[0], square[0]); x <= Math.max(from[0], square[0]); x += 1)
        for (const [x0, y0, x1, y1] of wallsIn([x, y])) {
          const part = hiddenPart(eye, a, b, [x0, y0], [x1, y1]);
          if (part) parts.push(part);
        }
    return parts;
  };

  return pieces.flatMap((piece): WallPiece[] => {
    const { line, squares } = piece;
    const known = squares.filter(knows);
    // With walls on its edges only, a square's middle looks onto all of them.
    if (known.some((square) => wallsIn(square).every(onEdge))) return [piece];
    // The parts seen, from every known square around: what is left once each eye's hidden parts are taken out.
    const seen: Part[] = [];
    for (const [x, y] of known)
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const hidden = knows([x + dx, y + dy]) ? hiddenFrom([x + dx, y + dy], line, [x, y]) : null;
          if (hidden) seen.push(...leftOver(hidden));
        }
    const [x0, y0, x1, y1] = line;
    const length = Math.hypot(x1 - x0, y1 - y0);
    const at = (t: number): Point => (t === 0 ? [x0, y0] : t === 1 ? [x1, y1] : [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    return leftOver(leftOver(seen))
      .filter(([from, to]) => (from === 0 && to === 1) || (to - from) * length > near)
      .map(([from, to]) => ({ line: [...at(from), ...at(to)], squares }));
  });
}
