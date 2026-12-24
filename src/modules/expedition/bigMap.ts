// The GM's big map on a dungeon level (dungeon-maps DM4, DM5, DM9; P-2, P-3, dxa-5, dxa-15, dxa-16, dxa-19; frames
// 82-2, 82-2 W, 82-2 D, 82-2 K, 82-12, redrawn 17 Dec 2026; #957 and #958, the screen halves). What the screen reads and
// works out, apart from how it is drawn:
//   * the level of a place (the nearest place up with a `vtt` block) and its sibling levels, in the pack's order, each
//     with its campaign place, its live grid (place.addGrid) and its rooms (the pack's outlines and their places);
//   * the live moves (party.step, party.place): each group's marker (its newest move), the squares each group has
//     explored, the feet spent this turn (turnFeet); the revealed squares (map.reveal);
//   * which door is which way of the pack, and which are still to be found (`doorTies.ts`; way.reveal);
//   * the dim the GM sees over squares players don't (DM5, story 33). The words are bigMapWords.ts's.
// The GM's alone: every read here is the GM's (level_grids, grid_moves and grid_reveals are read by the GM only).
// Every example is invented ("The Gull Tower").
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';
import { readArea } from './areas.ts';
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import { doorTies, hiddenWays, unfoundDoors, walledDoors, type DoorTie } from './doorTies.ts';
import { inLevelOrder, levelOf } from './levelFile.ts';
import { readRoute, type RouteLock } from '../library/routes.ts';
import { levelSources, type LevelSources } from './levelPictures.ts';
import { levelFinder, levelLinks, type DungeonPlace, type LevelLink } from './levelLinks.ts';
import { inRoom, readLevelMap, type LevelRoom } from './levelMap.ts';
import { idNow, isHiddenWay, keptAsHidden, ROUTE_FIELDS, withEndsNow } from './packWays.ts';
import { loadFormatVersions, withPlaceType } from './placePlay.ts';
import { idsOf, loadLevelPlaces } from './renamedLevels.ts';
import type { SquarePoint } from './vttReader.ts';
import { loadWayReveals } from './wayStates.ts';

/** A level's live grid as the GM reads it (level_grids). */
export interface LevelGridRow {
  id: string;
  placeId: string;
  /** The map's campaign copy, from the level's map file: the picture of a level whose pack names no other (`pictures`). */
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
  /** Which of the grid's doors is which way of the pack; none without a grid. */
  ties: DoorTie[];
  /** The grid's doors that players may not know of yet, by number (`unfoundDoors`). */
  unfound: ReadonlySet<number>;
  /** Those of them that stop the GM's own marker and show as secret on the GM's map (`walledDoors`). What players are
   *  sent, and "the whole level", go by `unfound`. */
  walled: ReadonlySet<number>;
  /** Where the GM's picture of the level comes from, and the one its players' copy is made from (#2044). */
  pictures: LevelSources;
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
  entryId: string; // the place's id in the pack now; its stored id may be an older one (#1811)
  /** The dungeon's name (the levels' Area), over the title. */
  dungeon: string;
  levels: BigMapLevel[];
  /** The index of the level the place is on. */
  at: number;
  /** The ways between two of these levels (stairs, a ladder, a shaft, a rope), each with its square on both maps. */
  ways: LevelWay[];
  /** The routes that lead onto these levels, and the hidden ones within them (#1785). */
  links: LevelLink[];
  /** Every hidden way of the pack, with its door point (`hiddenWays`): sent with the ties (map.sendDoors). */
  hiddenWays: Record<string, unknown>;
  /** The pack's shape, read before the pack itself (`loadDoorShape`): sent with the ties too. */
  shape: string | null;
  /** What the pack says of a way that the map asks of it, by its id: its lock or stuck mark, what a door is until the GM
   *  changes it; and of a hidden way, the places it joins. */
  packDoors: ReadonlyMap<string, PackDoor>;
  /** The hidden ways the GM showed (way.reveal), by their ids now. */
  shownWays: ReadonlySet<string>;
}

export interface PackDoor {
  locked?: RouteLock;
  stuck?: boolean;
  /** A hidden way's two places by name, for the GM's screen alone; one the pack doesn't have is left out. */
  joins?: string[];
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

/** What a pack says of its ways and places, in one short text (`public.door_shape`, #1955): it changes with each part that
 *  doors are worked out from. Null for a pack that no place of the campaign is from; undefined when it can't be read. */
export async function loadDoorShape(db: Db, campaignId: string, packId: string): Promise<string | null | undefined> {
  const { data, error } = await db.rpc('door_shape', { campaign: campaignId, pack: packId });
  return error ? undefined : (data ?? null);
}

/** What `loadBigMapLevels` reads of a pack, the same for every dungeon in it. Null when it couldn't be read. */
export async function loadDungeonPack(db: Db, campaignId: string, packId: string) {
  // First and alone (hard rule 5): read beside the pack, an update between the two would pass unseen.
  const shape = await loadDoorShape(db, campaignId, packId);
  if (shape === undefined) return null;
  const routeRead = readEntries(db, { packIds: [packId], kinds: ['route'], fields: [...ROUTE_FIELDS, 'locked', 'stuck', 'replaces'], hidden: true }).then(rowsOf);
  const [locations, wholeRoutes, openRoutes, reveals, versions] = await Promise.all([
    readEntries(db, { packIds: [packId], kinds: ['location'], fields: ['parentId', 'vtt', 'key', 'order', 'type', 'arrivalId', 'replaces'], hidden: true }).then(rowsOf),
    routeRead,
    readEntries(db, { packIds: [packId], kinds: ['route'], fields: ROUTE_FIELDS }).then(rowsOf),
    loadWayReveals(db, campaignId, packId, routeRead),
    loadFormatVersions(db, [packId]),
  ]);
  if (!locations || !wholeRoutes || !openRoutes || !reveals || !versions) return null;
  return { packId, shape, locations, wholeRoutes, openRoutes, reveals, versions };
}
export type DungeonPack = NonNullable<Awaited<ReturnType<typeof loadDungeonPack>>>;

/**
 * The levels around a pack place: the levels (places with a `vtt` block) that share the place's level's parent, in the
 * pack's order (`inLevelOrder`). Null when it couldn't be read; 'none' when the place is on no level.
 * `kept`: its pack, read already for another dungeon of it.
 */
export async function loadBigMapLevels(db: Db, campaignId: string, place: { pack?: { packId: string; entryId: string } | null }, kept?: DungeonPack): Promise<BigMapLevels | 'none' | null> {
  if (!place.pack) return 'none';
  const pack = kept ?? (await loadDungeonPack(db, campaignId, place.pack.packId));
  if (!pack) return null;
  const { packId, shape, locations, wholeRoutes, openRoutes, reveals, versions } = pack;
  const now = idNow(locations);
  const entryId = now(place.pack.entryId) ?? '';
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
  const rowOf = new Map(locations.map((row) => [row.packEntryId, row])); // the level's own row, as written
  const level = byId.get(levelOf(entryId, byId) ?? '');
  if (!level) return 'none';
  const siblings = inLevelOrder(places.filter((p) => p.vtt && p.parentId === level.parentId));
  const ids = siblings.map((p) => p.id);
  const placeOf = await loadLevelPlaces(db, campaignId, packId, ids, idsOf(locations));
  if (!placeOf) return null;
  const placeIds = [...placeOf.values()];
  const grids = placeIds.length
    ? await db.from('level_grids').select('id, place_id, asset_id, width, height, feet, pixels, walls, doors, view_asset_id').in('place_id', placeIds).eq('replaced', false).eq('undone', false)
    : { data: [], error: null };
  if (grids.error) return null;
  const gridOf = new Map((grids.data ?? []).flatMap((row) => {
    const grid = readGridRow(row);
    return grid ? [[grid.placeId, grid] as const] : [];
  }));
  const levels = siblings.map((p): BigMapLevel => {
    const own = rowOf.get(p.id);
    const map = own ? readLevelMap(own.data) : null;
    const placeId = placeOf.get(p.id) ?? null;
    const onLevel = places.filter((q) => q.id !== p.id && levelOf(q.id, byId) === p.id);
    const rooms = (map?.rooms ?? []).map((room) => ({ ...room, entryId: onLevel.find((q) => q.key === room.key)?.id ?? null }));
    const grid = placeId ? (gridOf.get(placeId) ?? null) : null;
    const doors = grid?.doors ?? [];
    const ties = doorTies(doors, p.id, byId, routes);
    return { entryId: p.id, name: p.name, placeId, grid, rooms, ties, unfound: unfoundDoors(doors, ties, reveals), walled: walledDoors(doors, ties, reveals), pictures: levelSources(packId, own?.data.vtt, true) };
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
  const packDoors = new Map(
    routes.flatMap((row): [string, PackDoor][] => {
      const route = readRoute(row.packEntryId, row.data);
      const joins = route && isHiddenWay(row.data) ? { joins: [route.from, route.to].flatMap((id) => byId.get(id)?.name ?? []) } : null;
      return route && (route.locked || route.stuck || joins) ? [[route.id, { locked: route.locked, stuck: route.stuck, ...joins }]] : [];
    }),
  );
  return { packId, entryId, dungeon: area?.name ?? '', links, packDoors, shownWays: reveals, hiddenWays: hiddenWays(routes), shape, levels, at: Math.max(0, siblings.findIndex((p) => p.id === level.id)), ways };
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

/** The squares of a grid's live reveals (map.reveal, shown, not undone; the GM's read). Null when they couldn't be read. */
export async function loadRevealed(db: Db, gridId: string): Promise<Square[] | null> {
  const { data, error } = await db.from('grid_reveals').select('squares').eq('grid_id', gridId).eq('hidden', false).eq('undone', false);
  return error ? null : (data ?? []).flatMap((r) => squaresOf(r.squares));
}

// What the map draws --------------------------------------------------------------------------------------------------

/** A run of dim squares on one row: from column `x`, `length` squares. */
export interface DimRun {
  x: number;
  y: number;
  length: number;
}

/**
 * The squares players don't see, dimmed on the GM's map (DM5, story 33): every square not among `seen` (explored by a
 * group, or revealed), as runs along each row (few shapes to draw on a large grid). Pure.
 */
export function dimRuns(width: number, height: number, seen: readonly Square[]): DimRun[] {
  if (width < 1 || height < 1) return [];
  const clear = new Uint8Array(width * height);
  for (const [x, y] of seen) if (x >= 0 && y >= 0 && x < width && y < height) clear[y * width + x] = 1;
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
