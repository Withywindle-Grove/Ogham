// Where the marks on the GM's dungeon map stand (spec scene-build, SB20 and SB22; 97-G60 to G64, 97-H21 to H25; #1792):
// a room's number clear of the markers and the lines, two lines that share their squares side by side, and the stair's
// small group clear of the stair and the zoom buttons. Pure: points in the frame's pixels.
import type { Point } from '../modules/expedition/mapView.ts';
import type { DrawnTileLevel } from '../modules/expedition/drawnViews.ts';
import type { LevelDrawing } from '../modules/expedition/levelDrawing.ts';
import type { LevelRoom } from '../modules/expedition/levelMap.ts';

/** The words on the map: never under 14 px on the screen, larger where the squares are (97-G60). */
export const wordSize = (squarePx: number) => Math.min(22, Math.max(14, squarePx * 0.62));
/** The disc round a room's number, by its words' size. */
export const discSize = (words: number) => words * 0.95;
/** The ring at a line's end, by a square's size. */
export const ringSize = (squarePx: number) => Math.max(5, Math.min(9, squarePx * 0.32));

/** What a number keeps clear of: a disc, or a line's stretch. */
export type Mark = { at: Point; r: number } | { from: Point; to: Point; r: number };

/** What the app's own drawing puts in a room, for its number to keep clear of (98-1): a pit, a well, a pool. */
export function featureMarks(features: LevelDrawing['features'], screen: (squares: Point) => Point, squarePx: number): Mark[] {
  return features.map((feature): Mark => {
    if ('at' in feature) return { at: screen(feature.at), r: squarePx * (feature.kind === 'well' ? 0.62 : feature.kind === 'pillar' ? 0.24 : 0.5) };
    const { x0, y0, x1, y1 } = feature.squares;
    const half = Math.min(x1 - x0, y1 - y0) / 2;
    return { from: screen({ x: x0 + half, y: y0 + half }), to: screen({ x: x1 - half, y: y1 - half }), r: half * squarePx };
  });
}

const span = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function awayFrom(p: Point, mark: Mark): number {
  if ('at' in mark) return span(p, mark.at) - mark.r;
  const { from, to } = mark;
  const long = span(from, to) ** 2;
  const t = long === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - from.x) * (to.x - from.x) + (p.y - from.y) * (to.y - from.y)) / long));
  return span(p, { x: from.x + t * (to.x - from.x), y: from.y + t * (to.y - from.y) }) - mark.r;
}

/**
 * Where a room's number stands: the middle of its first part, or, where a mark would cover it there, the nearest spot in
 * the room that is clear and keeps inside the walls. With none clear, the spot least covered. `screen` puts squares in
 * the frame.
 */
export function numberSpot(room: Pick<LevelRoom, 'squares'>, marks: readonly Mark[], r: number, screen: (squares: Point) => Point): Point | null {
  const first = room.squares[0];
  if (!first) return null;
  const middle = screen({ x: (first.x0 + first.x1) / 2, y: (first.y0 + first.y1) / 2 });
  // How far a disc at a point is from being covered, up to clear.
  const clearance = (p: Point) => Math.min(0, ...marks.map((mark) => awayFrom(p, mark) - r - 2));
  let best = { at: middle, clear: clearance(middle), far: 0 };
  if (best.clear === 0) return middle;
  for (const part of room.squares) {
    const [low, high] = [screen({ x: part.x0, y: part.y0 }), screen({ x: part.x1, y: part.y1 })];
    const step = Math.max(3, r / 4);
    for (let x = low.x + r + 2; x <= high.x - r - 2; x += step)
      for (let y = low.y + r + 2; y <= high.y - r - 2; y += step) {
        const spot = { at: { x, y }, clear: clearance({ x, y }), far: span({ x, y }, middle) };
        if (spot.clear > best.clear || (spot.clear === best.clear && spot.far < best.far)) best = spot;
      }
  }
  return best.at;
}

/** A line moved a little to its right-hand side, each corner kept joined; so two lines over the same squares both show. */
export function beside(points: readonly Point[], by: number): Point[] {
  const unit = (a: Point, b: Point) => {
    const long = span(a, b) || 1;
    return { x: -(b.y - a.y) / long, y: (b.x - a.x) / long };
  };
  return points.map((p, i) => {
    const [before, after] = [points[i - 1], points[i + 1]];
    const sides = [...(before ? [unit(before, p)] : []), ...(after ? [unit(p, after)] : [])];
    const sum = sides.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }), { x: 0, y: 0 });
    const long = Math.hypot(sum.x, sum.y);
    if (long < 0.01) return p;
    // At a corner the joined point stands further out, so both stretches keep their distance.
    const reach = by / Math.max(0.5, sides.length === 2 ? long / 2 : 1);
    return { x: p.x + (sum.x / long) * reach, y: p.y + (sum.y / long) * reach };
  });
}

type Box = { width: number; height: number };

/**
 * Where the stair's group stands (its top left): under the stair, or above it where there is no room under it, 8 px from
 * the zoom buttons (`zoom`: they stand in the frame's lower right corner) and inside the frame. `arrow`: the stair's middle
 * along the group's edge.
 */
export function calloutSpot({ stair, half, size, frame, zoom }: { stair: Point; half: number; size: Box; frame: Box; zoom: Box }): { x: number; y: number; side: 'under' | 'over'; arrow: number } {
  const gap = 8;
  const x = Math.max(gap, Math.min(stair.x - size.width / 2, frame.width - size.width - gap));
  const under = stair.y + half + gap;
  const meetsZoom = x + size.width > frame.width - zoom.width - 2 * gap;
  const floor = frame.height - (meetsZoom && zoom.height > 0 ? zoom.height + 2 * gap : gap);
  const over = stair.y - half - gap - size.height;
  const side = under + size.height <= floor || over < gap ? 'under' : 'over';
  const y = side === 'under' ? Math.max(gap, Math.min(under, floor - size.height)) : over;
  return { x, y, side, arrow: Math.max(20, Math.min(stair.x - x, size.width - 20)) };
}

// A drawn level's tile ------------------------------------------------------------------------------------------------

/** Pixels a square on the tile (98-4). */
export const TILE_SQUARE = 24;
/** A room's number there: its size, and its disc's radius, in px. */
export const TILE_WORDS = 14;
export const TILE_DISC = 12;
/** A level shown whole has numbers only from this many px a square: under it a disc covers a small room. */
export const TILE_NUMBERS_FROM = 12;
/** Room round a level that is shown whole, in squares. */
const WHOLE_EDGE = 1;

/** The part of the level in the tile, in squares, and how many pixels a square has there. Pure. */
export function tilePart({ map: { width, height }, markers, group, place }: DrawnTileLevel, size: { width: number; height: number }): { square: number; x0: number; y0: number; x1: number; y1: number } {
  const own = markers.find((marker) => marker.group === group);
  const about = own ? { x: own.at[0] + 0.5, y: own.at[1] + 0.5 } : place;
  const square = about ? TILE_SQUARE : Math.min(TILE_SQUARE, size.width / (width + 2 * WHOLE_EDGE), size.height / (height + 2 * WHOLE_EDGE));
  const middle = about ?? { x: width / 2, y: height / 2 };
  const [across, down] = [size.width / square / 2, size.height / square / 2];
  return { square, x0: middle.x - across, y0: middle.y - down, x1: middle.x + across, y1: middle.y + down };
}
