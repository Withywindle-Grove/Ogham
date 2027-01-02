// The big map of a town (#2250; docs/specs/town.md, TWN5): the lines of its key, and where the characters' circles stand on
// the picture. Pure; src/app/TownMap.tsx draws them.
import { pinPoint, type Point, type Size, type View } from './mapView.ts';
import { inTownOrder } from './town.ts';
import type { TownName } from './townNames.ts';

/** One line of the key, or of the list Places: the place's key (`TownName.key`), its number on the map, its name. */
export interface TownLine {
  key: string;
  number: string | null;
  name: string;
}

/** Where a place's number stands on the picture: percentages from the left and the top. */
export interface TownPin extends Point {
  key: string;
}

/** A character in the town: `at`, the key of the place where they stand; null on the town's own page, or where the reader can't tell. */
export interface TownFigure {
  id: string;
  at: string | null;
}

const ordered = (lines: readonly TownLine[]) => inTownOrder(lines, (line) => line.number, (line) => line.name);
const lineOf = (name: TownName): TownLine => ({ key: name.key, number: name.mapNumber, name: name.name });

/** The lines a player reads: `key`, those of the map's key, none while its eye is shut; `places`, every place they can name. */
export function linesFor(names: readonly TownName[]): { key: TownLine[]; places: TownLine[] } {
  const places = names.filter((name) => !name.common);
  return { key: ordered(places.filter((name) => name.inKey).map(lineOf)), places: ordered(places.map(lineOf)) };
}

/** The GM's lines, with one more for each place where a character stands that has none of its own (a line printed on the map alone). */
export function withFigures(lines: readonly TownLine[], where: readonly (TownLine | null)[]): TownLine[] {
  const more = new Map(where.flatMap((at) => (at && !lines.some((line) => line.key === at.key) ? [[at.key, at] as const] : [])));
  return more.size === 0 ? [...lines] : ordered([...lines, ...more.values()]);
}

/** A circle's tap area on the map, on each side, and how many stand in one row beside a number. */
export const CIRCLE_TAP = 44;
export const CIRCLES_IN_ROW = 4;
/**
 * Half the room that a number and the ring round it take: 24 px on a picture 700 px wide or more. The printed number gets
 * smaller with the picture, so on a phone the room does too, or the circles stand away from their number.
 */
const NUMBER_ROOM = 24;
const FULL_ROOM_AT = 700;
const roomOf = (shownWidth: number) => Math.max(8, Math.min(1, shownWidth / FULL_ROOM_AT) * NUMBER_ROOM);

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const held = (at: number, room: number, of: number) => Math.max(0, Math.min(at, of - room));

/**
 * The middle of each circle in the frame, by the character's id: beside their place's number, in rows of four, whole
 * inside the frame. Of the four sides (right, under, over, left: there they read as the last number's) the one that covers the least of other circles, then of
 * other numbers, the earlier side when equal. A character whose place has no pin, or whose number is out of the frame, has none.
 */
export function circleSpots(figures: readonly TownFigure[], pins: readonly TownPin[], view: View, picture: Size, frame: Size): Map<string, Point> {
  const out = new Map<string, Point>();
  if (picture.width <= 0 || frame.width <= 0) return out;
  const at = pins.map((pin) => ({ key: pin.key, ...pinPoint(pin, view, picture) }));
  const room = roomOf(picture.width * view.scale);
  const taken: Box[] = [];
  for (const pin of at) {
    const here = figures.filter((figure) => figure.at === pin.key);
    if (here.length === 0 || pin.x < 0 || pin.y < 0 || pin.x > frame.width || pin.y > frame.height) continue;
    const size = { width: Math.min(here.length, CIRCLES_IN_ROW) * CIRCLE_TAP, height: Math.ceil(here.length / CIRCLES_IN_ROW) * CIRCLE_TAP };
    const [middleX, middleY] = [pin.x - size.width / 2, pin.y - size.height / 2];
    const sides = [
      { x: pin.x + room, y: middleY },
      { x: middleX, y: pin.y + room },
      { x: middleX, y: pin.y - room - size.height },
      { x: pin.x - room - size.width, y: middleY },
    ].map((side) => ({ x: held(side.x, size.width, frame.width), y: held(side.y, size.height, frame.height), ...size }));
    const numbers = at.map((other) => ({ x: other.x - room / 2, y: other.y - room / 2, width: room, height: room }));
    const cost = (box: Box) => 100 * taken.reduce((sum, other) => sum + overlap(box, other), 0) + numbers.reduce((sum, number) => sum + overlap(box, number), 0);
    const box = sides.reduce((best, side) => (cost(side) < cost(best) ? side : best));
    taken.push(box);
    here.forEach((figure, i) => out.set(figure.id, { x: box.x + ((i % CIRCLES_IN_ROW) + 0.5) * CIRCLE_TAP, y: box.y + (Math.floor(i / CIRCLES_IN_ROW) + 0.5) * CIRCLE_TAP }));
  }
  return out;
}

/** The ring round a picked number, across: it stays inside the number's room, so no circle stands over it. */
export const ringSize = (view: View, picture: Size) => Math.round(2 * (roomOf(picture.width * view.scale) - 2));

/**
 * The character whose circle a tap at a point of the frame means, or null; of two, the nearer. `number`: the middle of the
 * place's number that the tap could mean too; nearer than the circle, it has the tap.
 */
export function circleAt(spots: ReadonlyMap<string, Point>, at: Point, number: Point | null = null): string | null {
  let best: { id: string; far: number } | null = null;
  for (const [id, spot] of spots) {
    const [dx, dy] = [Math.abs(at.x - spot.x), Math.abs(at.y - spot.y)];
    const far = Math.hypot(dx, dy);
    if (Math.max(dx, dy) <= CIRCLE_TAP / 2 && (!best || far < best.far)) best = { id, far };
  }
  if (best && number && Math.hypot(at.x - number.x, at.y - number.y) < best.far) return null;
  return best?.id ?? null;
}
