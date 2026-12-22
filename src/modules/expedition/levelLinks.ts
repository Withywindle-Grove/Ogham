// The routes that `levelReach.ts` follows onto a dungeon's levels and from level to level (#1785). Pure: the pack's
// routes in, links between the levels' indexes out. Every example is invented.
import { readRoute } from '../library/routes.ts';
import type { AreaFields } from './areas.ts';
import type { Square } from './dungeonMaps.ts';
import { levelOf, type LevelPlace } from './levelFile.ts';
import type { LevelRoom } from './levelMap.ts';
import { renamesIn } from './renamedPlaces.ts';
import type { SquarePoint } from './vttReader.ts';

/**
 * One end of a link: a level's index and the square a party arrives on or leaves from there: the route's own, or the
 * middle of the room it names (one square, as an outline may cross a secret door's wall); null when it names neither.
 */
export interface LinkEnd {
  level: number;
  square: Square | null;
}

/** A route that touches these levels; an end outside them is null. */
export interface LevelLink {
  from: LinkEnd | null;
  to: LinkEnd | null;
  oneWay: boolean;
  /** A secret or hidden route the players were not shown. */
  hidden: boolean;
}

/** What the big map reads of a route. */
export const ROUTE_FIELDS = ['from', 'to', 'type', 'hidden', 'oneWay', 'door', 'fromSquare', 'toSquare'] as const;

/** The routes as the GM reads them, each marked `hidden` when the pack keeps any of `ROUTE_FIELDS` for the GM: the
 *  readable part (`open`) then says something else. A way players can't read whole is no open way. Pure. */
export function keptAsHidden<R extends { id: string; data: Record<string, unknown> }>(whole: readonly R[], open: readonly { id: string; data: Record<string, unknown> }[]): R[] {
  const openOf = new Map(open.map((r) => [r.id, r.data]));
  const same = (r: R) => ROUTE_FIELDS.every((f) => JSON.stringify(r.data[f]) === JSON.stringify(openOf.get(r.id)?.[f]));
  return whole.map((r) => (same(r) ? r : { ...r, data: { ...r.data, hidden: true } }));
}

/** The id a place goes by now, for an id as the pack writes it: without its blanks, and through the pack's renames
 *  (`replaces`, #546); null for no id. `locations`: every place of the pack, with its `replaces`. Pure. */
export function idNow(locations: readonly { packEntryId: string; data: Record<string, unknown> }[]): (id: unknown) => string | null {
  const renames = renamesIn(locations.map((row) => ({ pack_entry_id: row.packEntryId, replaces: row.data.replaces })));
  return (id) => {
    const written = typeof id === 'string' ? id.trim() : '';
    return renames.get(written) ?? (written || null);
  };
}

/** A route with both its ends under the ids their places go by now (`idNow`). Pure. */
export function withEndsNow<R extends { data: Record<string, unknown> }>(route: R, now: (id: unknown) => string | null): R {
  return { ...route, data: { ...route.data, from: now(route.data.from), to: now(route.data.to) } };
}

/** The level of a place inside the dungeon that is on none of these levels: no way from it opens anything, as the app
 *  can't tell whether that place is open itself. So too a place the pack doesn't have, or one under such a place, but
 *  for one over the dungeon's own Area. */
export const UNMAPPED = -1;

/** A pack's place as the levels read it: where it lies, and its Area fields when it is an Area (`readArea`), else null. */
export interface DungeonPlace extends LevelPlace {
  area: Pick<AreaFields, 'arrivalId'> | null;
}

/**
 * Which level a place is on, for these levels (`ids`, in order, all with the parent `parentId`): its index; UNMAPPED for
 * a place on another level, or on none but inside the dungeon (the nearest Area over the levels, else their parent);
 * undefined for one outside: any other place of the pack, the Area itself, and the place the party arrives at
 * (`arrivalId`). An id the pack has no place for, at the end or over it, is UNMAPPED, as it may lie inside; not so one
 * over the dungeon's own Area. With no Area over the levels and such an id among the places over them, every place off
 * these levels is UNMAPPED. Pure.
 */
export function levelFinder(ids: readonly string[], parentId: string | null, places: ReadonlyMap<string, DungeonPlace>): (placeId: string) => number | undefined {
  /** The places over one, nearest first; a circle of parents ends. */
  const over = (id: string | null) => {
    const chain = new Set<string>();
    for (let at = id; at && !chain.has(at); at = places.get(at)?.parentId ?? null) chain.add(at);
    return [...chain];
  };
  const chain = over(parentId);
  const areaOver = chain.find((id) => places.get(id)?.area);
  /** No Area over the levels, and a place over them that the pack lacks: that one may be the dungeon. */
  const unsure = !areaOver && chain.some((id) => !places.has(id));
  const dungeon = areaOver ?? parentId;
  /** The dungeon and the places over it: they can't lie inside it, also where the pack lacks one of them. */
  const above = over(dungeon ?? null);
  const arrival = dungeon ? places.get(dungeon)?.area?.arrivalId : null;
  return (placeId) => {
    const on = levelOf(placeId, places);
    if (on !== null) return ids.includes(on) ? ids.indexOf(on) : UNMAPPED;
    if (unsure) return UNMAPPED;
    const up = over(places.get(placeId)?.parentId ?? null);
    const inside = !!dungeon && placeId !== arrival && up.includes(dungeon);
    return inside || [placeId, ...up].some((id) => !places.has(id) && !above.includes(id)) ? UNMAPPED : undefined;
  };
}

/**
 * The links of these levels: each route from one to another or from outside, and each hidden one within a level (only to
 * say that something is left to find there; the map's own walls and doors close it). `levelAt`: the level a
 * place is on (`levelFinder`); `shown`: the hidden routes the GM showed (way.reveal). Pure.
 */
export function levelLinks(
  routes: readonly { packEntryId: string; data: Record<string, unknown> }[],
  levels: readonly { rooms: readonly (LevelRoom & { entryId: string | null })[] }[],
  levelAt: (placeId: string) => number | undefined,
  shown: ReadonlySet<string>,
): LevelLink[] {
  const end = (placeId: string, square: SquarePoint | undefined): LinkEnd | null => {
    const level = levelAt(placeId);
    if (level === undefined) return null;
    if (level === UNMAPPED) return { level, square: null };
    if (square) return { level, square: [square.x, square.y] };
    const r = levels[level]?.rooms.find((room) => room.entryId === placeId)?.squares[0];
    return { level, square: r ? [Math.floor((r.x0 + r.x1) / 2), Math.floor((r.y0 + r.y1) / 2)] : null };
  };
  return routes.flatMap((row): LevelLink[] => {
    const route = readRoute(row.packEntryId, row.data);
    if (!route) return [];
    const from = end(route.from, route.fromSquare);
    const to = end(route.to, route.toSquare);
    const hidden = (row.data.type === 'secret' || route.hidden) && !shown.has(route.id);
    if ((!from && !to) || (from?.level === to?.level && !hidden)) return [];
    return [{ from, to, oneWay: route.oneWay, hidden }];
  });
}
