// What the GM did to a way, read through a pack update's rename (#1822; hard rule 5): shown or hidden again (`way_reveals`),
// let through or opened (`way_states`), its door's state (`door_states`). Each is kept under the route's pack id at the
// time, and no stored id is rewritten. The same rule as the database's private.route_ids_before and the reads built on it
// (supabase/migrations/20261224034000_ways_1822_renamed_ways.sql), so that the GM never reads "shown" of a way the
// players do not have:
//   * the mark under the route's id now decides;
//   * with none, the marks under the ids it had before (`replaces`) count only when every one of those ids has a mark and
//     is this route's alone; the newest is then the GM's last word. Anything else reads as no mark.
import type { Db } from '../../core/supabase.ts';
import { readEntries, rowsOf } from '../library/entryRead.ts';

/** A pack's routes as the rule reads them, read whole (`hidden: true`): the pack may keep `replaces` for the GM. */
export type PackRoutes = readonly { packEntryId: string; removed?: boolean; data: Record<string, unknown> }[];

/** A campaign's mark on a way, not undone: at most one an id. */
export interface WayMark {
  route_entry_id?: unknown;
  updated_at?: unknown;
}

/** A pack's routes with the ids each had before, for `marksNow`. Null when they can't be read. */
export const loadRouteIds = async (db: Db, packId: string): Promise<PackRoutes | null> => rowsOf(await readEntries(db, { packIds: [packId], kinds: ['route'], fields: ['replaces'], hidden: true }));

const oldIds = (route: PackRoutes[number]): string[] => {
  const list = Array.isArray(route.data.replaces) ? route.data.replaces : [];
  return [...new Set(list.flatMap((id) => (typeof id === 'string' && id.trim() ? [id.trim()] : [])))].filter((id) => id !== route.packEntryId);
};

/**
 * The marks by the route's id now (a mark whose id no route has now stays under it). `tie`: which of two marks of the
 * same moment comes first. Pure.
 */
export function marksNow<M extends WayMark>(marks: readonly M[], routes: PackRoutes, tie: (a: M, b: M) => number = () => 0): Map<string, M> {
  const own = new Map(marks.map((mark) => [String(mark.route_entry_id), mark]));
  const live = routes.filter((route) => route.removed !== true);
  // How many routes have each id, now or before: an old id is one route's alone when nobody else has it.
  const claims = new Map<string, number>();
  for (const route of live) for (const id of [route.packEntryId, ...oldIds(route)]) claims.set(id, (claims.get(id) ?? 0) + 1);
  const now = new Map(own);
  for (const route of live) {
    if (own.has(route.packEntryId)) continue;
    const before = oldIds(route);
    const kept = before.flatMap((id) => (claims.get(id) === 1 ? (own.get(id) ?? []) : []));
    if (kept.length === 0 || kept.length < before.length) continue;
    now.set(route.packEntryId, kept.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) || tie(a, b))[0]!);
  }
  return now;
}
