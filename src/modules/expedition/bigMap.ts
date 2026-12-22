// The GM's big map on a dungeon level (dungeon-maps DM4, DM5, DM9; P-2, P-3, dxa-5, dxa-15, dxa-16, dxa-19; frames
// 82-2, 82-2 W, 82-2 D, 82-2 K, 82-12, redrawn 17 Dec 2026; #957 and #958, the screen halves). What the screen reads and
// works out, apart from how it is drawn:
//   * the level of a place (the nearest place up with a `vtt` block) and its sibling levels, in the pack's order, each
//     with its campaign place, its live grid (place.addGrid) and its rooms (the pack's outlines and their places);
//   * the live moves (party.step, party.place): each group's marker (its newest move), the squares each group has
//     explored, the feet spent this turn (turnFeet); the revealed squares (map.reveal);
//   * which secret doors are found (their route shown, way.reveal);
//   * the foot line's words (DM4) and the dim the GM sees over squares players don't (DM5, story 33).
// The GM's alone: every read here is the GM's (level_grids, grid_moves and grid_reveals are read by the GM only).
// Every example is invented ("The Gull Tower").
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { readArea } from './areas.ts';
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import type { TurnFeet } from './gridFeet.ts';
import { inLevelOrder, levelOf } from './levelFile.ts';
import { readRoute } from '../library/routes.ts';
import { idNow, keptAsHidden, levelFinder, levelLinks, ROUTE_FIELDS, withEndsNow, type DungeonPlace, type LevelLink } from './levelLinks.ts';
import { doorOfRoute, inRoom, readDoorPoint, readLevelMap, type LevelRoom } from './levelMap.ts';
import { loadFormatVersions, withPlaceType } from './placePlay.ts';
import type { SquarePoint } from './vttReader.ts';
import { loadWayReveals } from './wayStates.ts';

/** A level's live grid as the GM reads it (level_grids). */
export interface LevelGridRow {
  id: string;
  placeId: string;
  /** The map's campaign copy: the picture the big map shows. */
  assetId: string;
  width: number;
  height: number;
  feet: number;
  pixels: number;
  walls: GridWall[];
  doors: GridDoor[];
  /** The players' copy of the picture (sb-1, map.sendView); null until the GM's device has sent one. */
  viewAssetId: string | null;
}

/** A room of a level: its outline and the pack's place it is (the room a stop makes the party's place, P-3). */
export interface BigMapRoom extends LevelRoom {
  /** The room's pack entry id; null when the pack has no place with this key on the level. */
  entryId: string | null;
}

/** One level of the dungeon, as the head's buttons and the map read it. */
export interface BigMapLevel {
  entryId: string;
  name: string;
  /** The level's campaign place (made on first reaching it); null before then. */
  placeId: string | null;
  /** The level's live grid; null while it keeps none (no map file added yet). */
  grid: LevelGridRow | null;
  rooms: BigMapRoom[];
  /** The middles of the secret doors found on this level (their route shown, way.reveal), in squares. */
  found: SquarePoint[];
}

/** A way between two levels (07 `fromSquare`, `toSquare`; DM2, DM7): a square on each level's map, by the levels' indexes. */
export interface LevelWay {
  routeId: string;
  from: { level: number; square: Square };
  to: { level: number; square: Square };
  /** Only from `from` to `to` (07 `oneWay`). */
  oneWay: boolean;
}

/** The dungeon around a place: its levels in the pack's order and the one the place is on. */
export interface BigMapLevels {
  packId: string;
  /** The dungeon's name (the levels' Area), over the title. */
  dungeon: string;
  levels: BigMapLevel[];
  /** The index of the level the place is on. */
  at: number;
  /** The ways between two of these levels (stairs, a ladder, a shaft, a rope), each with its square on both maps. */
  ways: LevelWay[];
  /** The routes that lead onto these levels, and the hidden ones within them (#1785). */
  links: LevelLink[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : Number(value));
const squaresOf = (value: unknown): Square[] =>
  Array.isArray(value) ? value.filter((s): s is [number, number] => Array.isArray(s) && s.length === 2 && s.every((n) => typeof n === 'number')).map((s) => [s[0], s[1]] as const) : [];

/** A level_grids row as stored; null when it isn't one. Pure. */
export function readGridRow(row: unknown): LevelGridRow | null {
  if (!isRecord(row) || typeof row.id !== 'string') return null;
  const pieces = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);
  return {
    id: row.id,
    placeId: String(row.place_id),
    assetId: String(row.asset_id),
    width: num(row.width),
    height: num(row.height),
    feet: num(row.feet),
    pixels: num(row.pixels),
    walls: pieces(row.walls).map((w) => ({ line: squaresOf(w.line), squares: squaresOf(w.squares) })),
    doors: pieces(row.doors).map((d) => ({ line: squaresOf(d.line), squares: squaresOf(d.squares), closed: d.closed !== false, ...(d.secret === true ? { secret: true } : {}) })),
    viewAssetId: typeof row.view_asset_id === 'string' ? row.view_asset_id : null,
  };
}

/**
 * The levels around a pack place: the levels (places with a `vtt` block) that share the place's level's parent, in the
 * pack's order (`inLevelOrder`). Null when it couldn't be read; 'none' when the place is on no level.
 */
export async function loadBigMapLevels(db: Db, campaignId: string, place: { pack?: { packId: string; entryId: string } | null }): Promise<BigMapLevels | 'none' | null> {
  if (!place.pack) return 'none';
  const { packId, entryId } = place.pack;
  const [locations, wholeRoutes, openRoutes, reveals, versions] = await Promise.all([
    readEntries(db, { packIds: [packId], kinds: ['location'], fields: ['parentId', 'vtt', 'key', 'order', 'type', 'arrivalId', 'replaces'], hidden: true }).then(rowsOf),
    readEntries(db, { packIds: [packId], kinds: ['route'], fields: ROUTE_FIELDS, hidden: true }).then(rowsOf),
    readEntries(db, { packIds: [packId], kinds: ['route'], fields: ROUTE_FIELDS }).then(rowsOf),
    loadWayReveals(db, campaignId, packId),
    loadFormatVersions(db, [packId]),
  ]);
  if (!locations || !wholeRoutes || !openRoutes || !reveals || !versions) return null;
  const now = idNow(locations);
  const routes = keptAsHidden(wholeRoutes, openRoutes).map((route) => withEndsNow(route, now));
  const places: (DungeonPlace & { name: string; key: string | null; order: number | null })[] = locations.map((row) => ({
    id: row.packEntryId,
    name: row.name,
    parentId: now(row.data.parentId),
    vtt: readLevelMap(row.data) !== null,
    area: readArea(withPlaceType({ ...row.data, arrivalId: now(row.data.arrivalId) }, versions.get(packId) ?? 1), 4),
    key: typeof row.data.key === 'string' ? row.data.key.trim() || null : typeof row.data.key === 'number' ? String(row.data.key) : null,
    order: typeof row.data.order === 'number' && Number.isFinite(row.data.order) ? row.data.order : null,
  }));
  const byId = new Map(places.map((p) => [p.id, p]));
  // The level's own row, from the same read (one pack's places, as written).
  const rowOf = new Map(locations.map((row) => [row.packEntryId, row]));
  const levelId = levelOf(entryId, byId);
  const level = levelId ? byId.get(levelId) : undefined;
  if (!level) return 'none';
  const siblings = inLevelOrder(places.filter((p) => p.vtt && p.parentId === level.parentId));
  const ids = siblings.map((p) => p.id);
  const made = await db.from('places').select('id, pack_entry_id').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false).in('pack_entry_id', ids);
  if (made.error) return null;
  const placeOf = new Map((made.data ?? []).map((p) => [String(p.pack_entry_id), String(p.id)]));
  const placeIds = [...placeOf.values()];
  const grids = placeIds.length
    ? await db.from('level_grids').select('id, place_id, asset_id, width, height, feet, pixels, walls, doors, view_asset_id').in('place_id', placeIds).eq('replaced', false).eq('undone', false)
    : { data: [], error: null };
  if (grids.error) return null;
  const gridOf = new Map((grids.data ?? []).flatMap((row) => {
    const grid = readGridRow(row);
    return grid ? [[grid.placeId, grid] as const] : [];
  }));
  const shownRoutes = routes.filter((r) => reveals.has(r.packEntryId) && (r.data.type === 'secret' || r.data.hidden === true));
  const levels = siblings.map((p): BigMapLevel => {
    const own = rowOf.get(p.id);
    const map = own ? readLevelMap(own.data) : null;
    const placeId = placeOf.get(p.id) ?? null;
    const onLevel = places.filter((q) => q.id !== p.id && levelOf(q.id, byId) === p.id);
    const rooms = (map?.rooms ?? []).map((room) => ({ ...room, entryId: onLevel.find((q) => q.key === room.key)?.id ?? null }));
    const found = shownRoutes.flatMap((r) => {
      const door = readDoorPoint(r.data.door);
      return door && typeof r.data.from === 'string' && levelOf(r.data.from, byId) === p.id ? [door] : [];
    });
    return { entryId: p.id, name: p.name, placeId, grid: placeId ? (gridOf.get(placeId) ?? null) : null, rooms, found };
  });
  const area = level.parentId ? byId.get(level.parentId) : undefined;
  const indexOf = new Map(siblings.map((p, i) => [p.id, i]));
  const ways = routes.flatMap((row): LevelWay[] => {
    const route = readRoute(row.packEntryId, row.data);
    if (!route?.fromSquare || !route.toSquare) return [];
    const from = indexOf.get(levelOf(route.from, byId) ?? '');
    const to = indexOf.get(levelOf(route.to, byId) ?? '');
    if (from === undefined || to === undefined || from === to) return [];
    return [{ routeId: route.id, from: { level: from, square: [route.fromSquare.x, route.fromSquare.y] }, to: { level: to, square: [route.toSquare.x, route.toSquare.y] }, oneWay: route.oneWay }];
  });
  const links = levelLinks(routes, levels, levelFinder(ids, level.parentId, byId), reveals);
  return { packId, dungeon: area?.name ?? '', links, levels, at: Math.max(0, siblings.findIndex((p) => p.id === level.id)), ways };
}

/** A way to take from a square (DM7; 82-5): the far level, the square there, and whether it goes up or down. */
export interface WayFromSquare {
  routeId: string;
  level: number;
  square: Square;
  direction: 'up' | 'down';
}

/**
 * The ways a marker on `square` of level `index` may take (DM7): each way with that square at one end (a one-way way
 * only from its start), to the square at its other end. Up or down by the pack's order of the levels, lowest first, as
 * page 82 draws it (Cellar, Ground floor, Upper hall, Roof): a later level is above; nothing assumes below ground.
 * One a far level and square. Pure.
 */
export function waysAt(ways: readonly LevelWay[], index: number, square: Square): WayFromSquare[] {
  const same = (a: Square, b: Square) => a[0] === b[0] && a[1] === b[1];
  const seen = new Set<string>();
  return ways.flatMap((way): WayFromSquare[] => {
    const far = way.from.level === index && same(way.from.square, square) ? way.to : !way.oneWay && way.to.level === index && same(way.to.square, square) ? way.from : null;
    if (!far) return [];
    const key = `${far.level}:${far.square[0]},${far.square[1]}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ routeId: way.routeId, level: far.level, square: far.square, direction: far.level > index ? 'up' : 'down' }];
  });
}

// The moves -----------------------------------------------------------------------------------------------------------

/** A live move on a grid, as the big map reads it (grid_moves). */
export interface GridMoveRow {
  id: string;
  group_number: number;
  grid_id: string;
  kind: 'step' | 'place';
  at: Square;
  feet: number;
  clock_seconds: number;
  explored: Square[];
  undone: boolean;
}

/** The campaign's live moves, oldest first (the GM's read). Null when it couldn't be read. */
export async function loadGridMoves(db: Db, campaignId: string): Promise<GridMoveRow[] | null> {
  const { data, error } = await db
    .from('grid_moves')
    .select('id, group_number, grid_id, kind, at_col, at_row, feet, clock_seconds, explored, undone, created_at')
    .eq('campaign_id', campaignId)
    .eq('undone', false)
    .order('created_at');
  if (error) return null;
  return (data ?? []).map((r) => ({
    id: String(r.id),
    group_number: num(r.group_number),
    grid_id: String(r.grid_id),
    kind: r.kind === 'place' ? 'place' : 'step',
    at: [num(r.at_col), num(r.at_row)] as const,
    feet: num(r.feet),
    clock_seconds: num(r.clock_seconds),
    explored: squaresOf(r.explored),
    undone: r.undone === true,
  }));
}

/** A group's marker: the level's grid it stands on and its square. */
export interface Marker {
  group: number;
  gridId: string;
  at: Square;
}

/** Each group's marker: its newest live move (the moves oldest first). Pure. */
export function markersOf(moves: readonly GridMoveRow[]): Marker[] {
  const latest = new Map<number, Marker>();
  for (const m of moves) if (!m.undone) latest.set(m.group_number, { group: m.group_number, gridId: m.grid_id, at: m.at });
  return [...latest.values()].sort((a, b) => a.group - b.group);
}

/** The squares a group (or, with no group, every group) has explored on a grid. Pure. */
export function exploredOn(moves: readonly GridMoveRow[], gridId: string, group?: number): Square[] {
  const seen = new Set<string>();
  const out: Square[] = [];
  for (const m of moves) {
    if (m.undone || m.grid_id !== gridId || (group !== undefined && m.group_number !== group)) continue;
    for (const s of m.explored) {
      const key = `${s[0]},${s[1]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(s);
    }
  }
  return out;
}

/** The revealed squares of a grid (map.reveal, shown, not undone): the whole level, or the rooms' squares. */
export interface Revealed {
  whole: boolean;
  squares: Square[];
}

/** A grid's live reveals (the GM's read). Null when they couldn't be read. */
export async function loadRevealed(db: Db, gridId: string): Promise<Revealed | null> {
  const { data, error } = await db.from('grid_reveals').select('squares, hidden, undone').eq('grid_id', gridId).eq('hidden', false).eq('undone', false);
  if (error) return null;
  return revealedOf(data ?? []);
}

/** The reveals' rows as one: a row with no squares reveals the whole level. Pure. */
export function revealedOf(rows: readonly { squares?: unknown; hidden?: unknown; undone?: unknown }[]): Revealed {
  const live = rows.filter((r) => r.hidden !== true && r.undone !== true);
  return { whole: live.some((r) => r.squares === null || r.squares === undefined), squares: live.flatMap((r) => squaresOf(r.squares)) };
}

// What the map draws --------------------------------------------------------------------------------------------------

/** A run of dim squares on one row: from column `x`, `length` squares. */
export interface DimRun {
  x: number;
  y: number;
  length: number;
}

/**
 * The squares players don't see, dimmed on the GM's map (DM5, story 33): every square neither explored by a group nor
 * revealed, as runs along each row (few shapes to draw on a large grid). Pure.
 */
export function dimRuns(width: number, height: number, explored: readonly Square[], revealed: Revealed): DimRun[] {
  if (revealed.whole || width < 1 || height < 1) return [];
  const clear = new Uint8Array(width * height);
  for (const [x, y] of [...explored, ...revealed.squares]) if (x >= 0 && y >= 0 && x < width && y < height) clear[y * width + x] = 1;
  const runs: DimRun[] = [];
  for (let y = 0; y < height; y += 1) {
    let start = -1;
    for (let x = 0; x <= width; x += 1) {
      const dim = x < width && !clear[y * width + x];
      if (dim && start < 0) start = x;
      if (!dim && start >= 0) {
        runs.push({ x: start, y, length: x - start });
        start = -1;
      }
    }
  }
  return runs;
}

/** A door's middle in squares: the middle of its line's ends. */
export function doorMiddle(door: Pick<GridDoor, 'line'>): SquarePoint {
  const first = door.line[0] ?? [0, 0];
  const last = door.line[door.line.length - 1] ?? first;
  return { x: (first[0] + last[0]) / 2, y: (first[1] + last[1]) / 2 };
}

/** The indexes of a level's secret doors still unfound: secret, and no found door point names them. Pure. */
export function unfoundSecrets(doors: readonly GridDoor[], found: readonly SquarePoint[]): Set<number> {
  const at = doors.map((d) => ({ at: doorMiddle(d) }));
  const foundIndexes = new Set(found.flatMap((p) => {
    const i = doorOfRoute(p, at);
    return i === null ? [] : [i];
  }));
  return new Set(doors.flatMap((d, i) => (d.secret && !foundIndexes.has(i) ? [i] : [])));
}

/** Where a room's number stands: the middle of its first rectangle, in squares. */
export function roomMiddle(room: Pick<LevelRoom, 'squares'>): SquarePoint | null {
  const r = room.squares[0];
  return r ? { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 } : null;
}

/** The room a stop on `square` makes the party's place (P-3), or null in a corridor (the level stays the place). */
export function roomAt(rooms: readonly BigMapRoom[], square: Square): BigMapRoom | null {
  const key = inRoom({ rooms: [...rooms] }, { x: square[0], y: square[1] });
  return key === null ? null : (rooms.find((r) => r.key === key) ?? null);
}

/** The foot line's words (DM4; 82-2, 82-2 W), a comma for the drawn middle dot (words rule 11). */
export const BIG_MAP_WORDS = {
  /** Within the turn's distance. */
  moved: (spent: number, left: number, distance: number, unit: string) => `Moved ${spent} ${unit}, ${left} of ${distance} ${unit} left this turn`,
  /** Past it: a warning, never a block (story 13). */
  past: (spent: number, over: number, unit: string) => `Moved ${spent} ${unit}, ${over} ${unit} past this turn. Tap Next turn when the party stops.`,
  /** No distance for the turn (no speed, or the pack's words). */
  movedOnly: (spent: number, unit: string) => `Moved ${spent} ${unit} this turn`,
  /** 82-12: no light. */
  noLight: 'No light: the party sees only its own squares',
  /** No marker of this group on this level yet: a tap on a square sets it down there (#960, party.place). */
  noMarker: 'The party has no marker on this level yet. Tap a square to put it there.',
  /** A level that keeps no grid yet. */
  noGrid: 'This level has no map file yet. Add it on the level’s place page.',
  /** The toast after a move (an effect out of view, `redraw-17-dec`). */
  stepped: (feet: number, unit: string, room: string | null) => (room ? `Moved ${feet} ${unit} to ${room}` : `Moved ${feet} ${unit}`),
  /** No open path to the square. */
  noPath: 'No open way there on this map.',
  /** Too far for one move. */
  tooLong: 'That is too far for one move. Move in two steps.',
  /** Take the stairs? (DM7; 82-5): the pop-up and its buttons. */
  stairsTitle: 'Take the stairs?',
  way: (direction: 'up' | 'down', level: string) => (direction === 'up' ? `Up to ${level}` : `Down to ${level}`),
  /** A level with no map file has no square to stand on: the button stays and says so. */
  wayNoGrid: (level: string) => `${level} has no map file yet. Add it on the level’s place page, then take the way.`,
  /** The toast after a way between levels (82-5): who, and where they stand now. */
  tookWay: (who: string, direction: 'up' | 'down', where: string) => `${who} went ${direction} to ${where}`,
  /** The toast after the GM put a group anywhere (82-9): where, then what did not happen. */
  placed: (who: string, where: string) => `${who} is in ${where}`,
  placedDetail: 'Put there by the GM. No time passed; nothing was checked.',
  /** The ways list from the big map (Move on's sheet: Somewhere else, the ways, Leave). */
  waysOn: 'Move on',
  /** The legend (DM9). */
  legendDim: 'Players don’t see',
  legendSecret: 'Secret, not found',
} as const;

/** The foot line for a group's feet this turn against the turn's distance (null: none). */
export function footLine(feet: TurnFeet, distance: number | null, unit: string): { words: string; past: boolean } {
  if (distance === null || feet.left === null) return { words: BIG_MAP_WORDS.movedOnly(feet.spent, unit), past: false };
  if (feet.over > 0) return { words: BIG_MAP_WORDS.past(feet.spent, feet.over, unit), past: true };
  return { words: BIG_MAP_WORDS.moved(feet.spent, feet.left, distance, unit), past: false };
}

/** The turn tile's figure in a dungeon (DT1 as the dungeon-maps spec changes it): "<left> of <distance> ft left". */
export function leftFigure(spent: number, distance: number, unit: string): string {
  return `${Math.max(0, distance - spent)} of ${distance} ${unit} left`;
}
