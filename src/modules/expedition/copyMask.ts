// The dark over the players' copy of a level's picture (dungeon-maps DM6; sb-1): a square's size in the picture, and the
// dark runs painted on it. `playersMap.ts` makes the copy.
import type { DimRun } from './bigMap.ts';

/** The part of a canvas the mask paints on. */
export interface MaskPainter {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
}

/**
 * A square's size in the copy's picture, each way (review of PR 972, finding 4a): the grid keeps a whole number of
 * pixels a square, rounded when the picture was made smaller, so across a wide map the rounding adds up. When the
 * picture spans the grid's squares (to the nearest square) a square is the picture's size over the squares; a picture
 * wider than its grid keeps the grid's own size. Pure.
 */
export function copyScale(image: { width: number; height: number }, grid: { width: number; height: number; pixels: number }): { x: number; y: number } {
  const along = (size: number, squares: number) => (Math.round(size / grid.pixels) === squares ? size / squares : grid.pixels);
  return { x: along(image.width, grid.width), y: along(image.height, grid.height) };
}

/**
 * Paints every dark run over the picture in the fog's colour, at `scale` pixels a square (a number for both ways),
 * each run rounded outward to whole pixels: a pixel a dark square touches is dark. Pure but for the painter.
 */
export function paintMask(painter: MaskPainter, runs: readonly DimRun[], scale: number | { x: number; y: number }, fill: string): void {
  const { x: sx, y: sy } = typeof scale === 'number' ? { x: scale, y: scale } : scale;
  painter.fillStyle = fill;
  for (const r of runs) {
    const x0 = Math.floor(r.x * sx);
    const y0 = Math.floor(r.y * sy);
    painter.fillRect(x0, y0, Math.ceil((r.x + r.length) * sx) - x0, Math.ceil((r.y + 1) * sy) - y0);
  }
}
