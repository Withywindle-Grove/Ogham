// What the parts of the crosshatch picture share (crosshatch-maps CM2, step 2; #1861): the picture's unit, a number that
// comes from a place, an open end and a set of squares. Pure.
import type { SquareRun } from './levelDrawing.ts';

/** A square's side in the picture's own units. */
export const UNIT = 40;

/** A number from 0 to 1 that depends on its place (and on which number of that place it is) alone. */
export function placed(a: number, b: number, which: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(which | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Where the floor goes on into the unknown: the middle of the gap, half its width, and the way out. */
export interface OpenEnd {
  x: number;
  y: number;
  half: number;
  out: readonly [dx: number, dy: number];
}

/** Squares to look up, and the box round them. */
export interface SquareSet {
  has: (x: number, y: number) => boolean;
  /** From the first column and row up to, not including, the last. */
  box: readonly [x0: number, y0: number, x1: number, y1: number];
}

/** The runs as squares to look up. */
export function squareSet(runs: readonly SquareRun[]): SquareSet {
  const rows = new Map<number, Set<number>>();
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y, length] of runs) {
    const row = rows.get(y) ?? new Set<number>();
    for (let i = 0; i < length; i += 1) row.add(x + i);
    rows.set(y, row);
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + length), Math.max(y1, y + 1)];
  }
  return { has: (x, y) => rows.get(y)?.has(x) ?? false, box: rows.size ? [x0, y0, x1, y1] : [0, 0, 0, 0] };
}
