// Adding a level's map file (dungeon-maps DM1, DM3; dxa-1, P-10; frame 82-7, approved 2026-12-10; DM-D #956). The VTT
// reader (vttReader.ts) gives the file's picture, grid, walls and doors; here:
//   * what the pop-up says the file holds ("A grid of 24 by 16 squares, 5 ft each", walls, doors and the pack's secret
//     ones, the picture's size), before "Use this map";
//   * what place.addGrid keeps: the grid's size and feet, the picture's pixels a square scaled with the smaller copy
//     (the picture is made smaller as a pack's map is, MAP_SIZE on its longest side), the walls cut into pieces of one
//     square (DM-C's note: the players' read sends a piece only beside a square they know, so a long wall never shows
//     its whole line into the dark), and the doors, each with the squares it touches, the pack's secret ones marked;
//   * the pack's secret doors on a level (07 §3 `door`), and the GM's read of a level's file (the pack's `vtt` block,
//     its routes, and whether the level keeps a grid already).
// Pure but for the two reads at the end. Every example is invented.
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { doorOfRoute, readDoorPoint, readLevelMap } from './levelMap.ts';
import { idNow, isHiddenWay, keptAsHidden, ROUTE_FIELDS, withEndsNow } from './packWays.ts';
import type { Door, SquarePoint, VttPicture, VttRead, Wall } from './vttReader.ts';

type MapRead = Extract<VttRead, { kind: 'map' }>;

/** The most squares each way, walls and doors a level's grid may keep (the database's own limits, DM-C). */
export const GRID_MOST_SQUARES = 500;
const MOST_WALLS = 20000;
const MOST_DOORS = 2000;
const NOTHING_ADDED = 'Nothing was added.';
export const GRID_TOO_LARGE = `That map file’s grid is larger than ${GRID_MOST_SQUARES} squares each way. ${NOTHING_ADDED}`;
export const TOO_MANY_WALLS = `That map file has more walls than the app can keep. ${NOTHING_ADDED}`;

// The picture's size ------------------------------------------------------------------------------------------------

/** The picture's width and height in pixels, read from its first bytes (PNG, JPEG, GIF, WebP); null when unknown. */
export function pictureSize(picture: VttPicture): { width: number; height: number } | null {
  let bytes: Uint8Array;
  try {
    // Enough of the start for every head but a JPEG's, whose size may come after its other parts.
    const head = picture.type === 'image/jpeg' ? picture.base64.slice(0, 87_384) : picture.base64.slice(0, 64);
    const usable = head.slice(0, head.length - (head.length % 4));
    bytes = Uint8Array.from(atob(usable), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  const at = (i: number) => bytes[i] ?? 0;
  const be16 = (i: number) => (at(i) << 8) | at(i + 1);
  const le16 = (i: number) => at(i) | (at(i + 1) << 8);
  const be32 = (i: number) => ((at(i) << 24) | (at(i + 1) << 16) | (at(i + 2) << 8) | at(i + 3)) >>> 0;
  const le24 = (i: number) => at(i) | (at(i + 1) << 8) | (at(i + 2) << 16);
  const tag = (i: number, words: string) => [...words].every((c, k) => at(i + k) === c.charCodeAt(0));
  const sized = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);
  if (at(0) === 0x89 && tag(1, 'PNG') && tag(12, 'IHDR')) return sized(be32(16), be32(20));
  if (tag(0, 'GIF8')) return sized(le16(6), le16(8));
  if (tag(0, 'RIFF') && tag(8, 'WEBP')) {
    if (tag(12, 'VP8X')) return sized(le24(24) + 1, le24(27) + 1);
    // Lossless: 14 bits each of width and height less one, after the signature byte.
    if (tag(12, 'VP8L')) return sized((((at(22) & 0x3f) << 8) | at(21)) + 1, (((at(24) & 0x0f) << 10) | (at(23) << 2) | ((at(22) & 0xc0) >> 6)) + 1);
    if (tag(12, 'VP8 ')) return sized(le16(26) & 0x3fff, le16(28) & 0x3fff);
    return null;
  }
  if (at(0) === 0xff && at(1) === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (at(i) !== 0xff) return null;
      const marker = at(i + 1);
      // A frame's head (SOF0 to SOF15 but the tables C4, C8 and CC): its height, then its width.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return sized(be16(i + 7), be16(i + 5));
      i += 2 + be16(i + 2);
    }
  }
  return null;
}

// Walls and doors in pieces -------------------------------------------------------------------------------------------

const EPS = 1e-9;
const isWhole = (n: number) => Math.abs(n - Math.round(n)) < EPS;
/** The columns (or rows) whose closed square holds a coordinate: both sides of a grid line it lies on. */
const sides = (n: number) => (isWhole(n) ? [Math.round(n) - 1, Math.round(n)] : [Math.floor(n)]);

/** The squares inside the grid whose closed square holds the piece's middle (a piece lies within one square's edge). */
function squaresAt(mid: SquarePoint, columns: number, rows: number): Square[] {
  const found: Square[] = [];
  for (const c of sides(mid.x)) for (const r of sides(mid.y)) if (c >= 0 && r >= 0 && c < columns && r < rows) found.push([c, r]);
  return found;
}

/** A straight line cut at every grid line it crosses: pieces each within one square or along one square's edge. */
function cut(from: SquarePoint, to: SquarePoint): [SquarePoint, SquarePoint][] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < EPS && Math.abs(dy) < EPS) return [];
  const ts = [0, 1];
  const crossings = (start: number, d: number) => {
    if (Math.abs(d) < EPS) return;
    const lo = Math.min(start, start + d);
    const hi = Math.max(start, start + d);
    for (let k = Math.floor(lo) + 1; k < hi - EPS; k += 1) if (k > lo + EPS) ts.push((k - start) / d);
  };
  crossings(from.x, dx);
  crossings(from.y, dy);
  ts.sort((a, b) => a - b);
  const point = (t: number) => ({ x: from.x + dx * t, y: from.y + dy * t });
  const pieces: [SquarePoint, SquarePoint][] = [];
  for (let i = 1; i < ts.length; i += 1) if (ts[i]! - ts[i - 1]! > EPS) pieces.push([point(ts[i - 1]!), point(ts[i]!)]);
  return pieces;
}

const pair = (p: SquarePoint): [number, number] => [p.x, p.y];
const middle = (a: SquarePoint, b: SquarePoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** The file's walls as pieces of one square, each with the squares it touches; a piece outside the grid is left out. */
export function wallPieces(walls: readonly Wall[], columns: number, rows: number): GridWall[] {
  return walls.flatMap((wall) =>
    cut(wall.from, wall.to).flatMap(([a, b]) => {
      const squares = squaresAt(middle(a, b), columns, rows);
      return squares.length ? [{ line: [pair(a), pair(b)], squares }] : [];
    }),
  );
}

/** A door whole, with every square its pieces touch, each once; null when it is wholly outside the grid. */
function gridDoor(door: Door, columns: number, rows: number, secret: boolean): GridDoor | null {
  const squares: Square[] = [];
  for (const [a, b] of cut(door.from, door.to))
    for (const s of squaresAt(middle(a, b), columns, rows)) if (!squares.some((t) => t[0] === s[0] && t[1] === s[1])) squares.push(s);
  if (!squares.length) return null;
  return { line: [pair(door.from), pair(door.to)], squares, closed: door.closed, ...(secret ? { secret: true } : {}) };
}

/** The file's doors the pack's secret ways name (each the nearest within half a square, `doorOfRoute`). */
function secretIndexes(doors: readonly Door[], secrets: readonly SquarePoint[]): Set<number> {
  const found = new Set<number>();
  for (const at of secrets) {
    const i = doorOfRoute(at, doors);
    if (i !== null) found.add(i);
  }
  return found;
}

// What the file holds (82-7) ----------------------------------------------------------------------------------------

/** The picture's size: its own, else its grid's (a VTT file's picture is its grid's size). */
function sizeOf(read: MapRead) {
  return pictureSize(read.picture) ?? { width: read.grid.columns * read.grid.pixelsPerSquare, height: read.grid.rows * read.grid.pixelsPerSquare };
}

/** The pop-up's lines (frame 82-7), in its words. `secrets`: the pack's secret doors on this level. */
export function levelFileLines(read: MapRead, secrets: readonly SquarePoint[]): string[] {
  const { columns, rows } = read.grid;
  const secret = secretIndexes(read.doors, secrets).size;
  const size = sizeOf(read);
  return [
    `A grid of ${columns} by ${rows} squares${read.squareFeet === null ? '' : `, ${read.squareFeet} ft each`}`,
    `Walls that block sight: ${read.walls.length || 'none'}`,
    read.doors.length ? `Doors: ${read.doors.length}${secret ? `, of them ${secret} secret (the pack’s list)` : ''}` : 'Doors: none',
    `A picture, ${size.width} by ${size.height}`,
  ];
}

/** What place.addGrid keeps, but the place and the copy (added by the caller); or the words why it can't be kept. */
export interface LevelFileGrid {
  width: number;
  height: number;
  /** The pack's feet a square; null when it gives none: the GM's own goes in before the grid is kept. */
  feet: number | null;
  pixels: number;
  walls: GridWall[];
  doors: GridDoor[];
}

/** The words for a file whose grid doesn't start at the picture's corner (review of PR 972, finding 4b). */
export const GRID_OFF_CORNER = 'That map file’s grid doesn’t start at the picture’s corner, so the players’ copy can’t follow it. Nothing was added.';

/**
 * The grid to keep beside the map's copy. `mapSize`: the longest side the copy is made smaller to (MAP_SIZE), so the
 * picture's pixels a square are scaled with it, to a whole number (rule 8).
 */
export function levelFileGrid(read: MapRead, secrets: readonly SquarePoint[], mapSize: number): LevelFileGrid | { words: string } {
  const { columns, rows, pixelsPerSquare } = read.grid;
  if (columns > GRID_MOST_SQUARES || rows > GRID_MOST_SQUARES) return { words: GRID_TOO_LARGE };
  // The players' copy is masked from the picture's corner; no column keeps an origin yet (review of PR 972, 4b).
  if (read.origin && (read.origin.x !== 0 || read.origin.y !== 0)) return { words: GRID_OFF_CORNER };
  const size = sizeOf(read);
  const scale = Math.min(1, mapSize / Math.max(size.width, size.height));
  const walls = wallPieces(read.walls, columns, rows);
  const secret = secretIndexes(read.doors, secrets);
  const doors = read.doors.flatMap((door, i) => gridDoor(door, columns, rows, secret.has(i)) ?? []);
  if (walls.length > MOST_WALLS || doors.length > MOST_DOORS) return { words: TOO_MANY_WALLS };
  return { width: columns, height: rows, feet: read.squareFeet, pixels: Math.max(1, Math.round(pixelsPerSquare * scale)), walls, doors };
}

// The pack's secret doors on a level --------------------------------------------------------------------------------

/** A location as the level's read needs it: its id, its parent, and whether it carries a `vtt` block. */
export interface LevelPlace {
  id: string;
  parentId: string | null;
  vtt: boolean;
}

/** The level a place is on: the nearest place up its parent chain, itself first, with a `vtt` block (07 §3). */
export function levelOf(id: string, byId: ReadonlyMap<string, LevelPlace>): string | null {
  const seen = new Set<string>();
  for (let at = byId.get(id); at && !seen.has(at.id); at = at.parentId ? byId.get(at.parentId) : undefined) {
    seen.add(at.id);
    if (at.vtt) return at.id;
  }
  return null;
}

/** The door places of the secret ways (`type: "secret"` or `hidden`) whose `from` is on this level, or whose `to` is when
 *  the `from` is on no level: a point is written on the level of `from` (07 §3), so one from another level is not here. */
export function secretDoorsOn(levelId: string, places: readonly LevelPlace[], routes: readonly { id: string; data: Record<string, unknown> }[]): SquarePoint[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  return routes.flatMap(({ data }) => {
    const door = readDoorPoint(data.door);
    const [from, to] = [data.from, data.to].map((id) => (typeof id === 'string' ? levelOf(id, byId) : null));
    return door && isHiddenWay(data) && (from ?? to) === levelId ? [door] : [];
  });
}

// The GM's read -------------------------------------------------------------------------------------------------------

/** A level's map file as the GM's place page reads it. */
export interface LevelFile {
  /** The file's name, as the pack writes its path's last part ("gull-ground.uvtt"); null on a level that the app draws
   *  and whose pack names none (#1864). */
  file: string | null;
  /** Feet a square from the pack, when it gives one. */
  squareFeet: number | null;
  /** The pack's secret doors on this level. */
  secrets: SquarePoint[];
  /** The pack writes room outlines on this level. */
  rooms: boolean;
  /** The grid the level keeps (place.addGrid or place.drawGrid, not undone) and its feet a square; null when it keeps
   *  none. `drawn`: the app's own, so a map file can still be added. */
  grid: { id: string; feet: number; drawn: boolean } | null;
}

/** Whether the level's page has the tile: for a map file still to add, or for a map whose size the pack doesn't give. */
export const levelFileShows = ({ file, grid, squareFeet }: LevelFile): boolean => (file !== null && (!grid || grid.drawn)) || (!!grid && !squareFeet);

/**
 * The level's map file: 'none' when the place is not a level with a `vtt` block, or its level names no file and
 * keeps no grid (there is nothing to add; crosshatch-maps CM1); null when it couldn't be read. The GM's
 * alone (a place entry, its routes and the level's grid are the GM's to read).
 */
export async function loadLevelFile(db: Db, place: { id: string; pack?: { packId: string; entryId: string } | null }): Promise<LevelFile | 'none' | null> {
  if (!place.pack) return 'none';
  const { packId, entryId } = place.pack;
  const [locations, wholeRoutes, openRoutes, grids] = await Promise.all([
    readEntries(db, { packIds: [packId], kinds: ['location'], fields: ['parentId', 'vtt', 'replaces'], hidden: true }).then(rowsOf),
    readEntries(db, { packIds: [packId], kinds: ['route'], fields: ROUTE_FIELDS, hidden: true }).then(rowsOf),
    readEntries(db, { packIds: [packId], kinds: ['route'], fields: ROUTE_FIELDS }).then(rowsOf),
    db.from('level_grids').select('id, feet, asset_id').eq('place_id', place.id).eq('replaced', false).eq('undone', false).limit(1),
  ]);
  if (!locations || !wholeRoutes || !openRoutes || grids.error) return null;
  const now = idNow(locations);
  const [kept] = grids.data ?? [];
  // The place keeps the id it was made with; the pack may call it something else by now.
  const levelId = now(entryId);
  const own = locations.find((row) => row.packEntryId === levelId && row.packId === packId);
  const level = own ? readLevelMap(own.data) : null;
  if (!own || !level || (!level.file && !kept)) return 'none';
  const places = locations.map((row) => ({
    id: row.packEntryId,
    parentId: now(row.data.parentId),
    vtt: readLevelMap(row.data) !== null,
  }));
  return {
    file: level.file ? level.file.split('/').pop() || level.file : null,
    squareFeet: level.squareFeet,
    secrets: secretDoorsOn(own.packEntryId, places, keptAsHidden(wholeRoutes, openRoutes).map((route) => withEndsNow(route, now))),
    rooms: level.rooms.length > 0,
    grid: kept ? { id: String(kept.id), feet: Number(kept.feet), drawn: kept.asset_id === null } : null,
  };
}

/**
 * A dungeon's levels in the pack's order, lowest first (dmr-r1; #1417 item 6): by the importer's `order`, each level's
 * place in the pack's list, never by the order the database reads them back in (an Update rewrites rows). A level with
 * no `order` (a pack imported before it was kept) comes after those with one, in the order read. Pure.
 */
export function inLevelOrder<Level extends { order: number | null }>(levels: readonly Level[]): Level[] {
  return levels
    .map((level, read) => ({ level, read }))
    .sort((a, b) => (a.level.order ?? Infinity) - (b.level.order ?? Infinity) || a.read - b.read)
    .map(({ level }) => level);
}
