// A pack's ways (its routes) as the app reads them for a dungeon's levels, the same for every reader: what the pack keeps
// for the GM marks a way hidden, and an end follows its place's rename (#1785, #1810). Pure. Every example is invented.
import { renamesIn } from './renamedPlaces.ts';

/** What the levels read of a route. */
export const ROUTE_FIELDS = ['from', 'to', 'type', 'hidden', 'oneWay', 'door', 'fromSquare', 'toSquare'] as const;

/** The routes as the GM reads them, each marked `hidden` when the pack keeps any of `ROUTE_FIELDS` for the GM: the
 *  readable part (`open`) then says something else. A way players can't read whole is no open way. Pure. */
export function keptAsHidden<R extends { id: string; data: Record<string, unknown> }>(whole: readonly R[], open: readonly { id: string; data: Record<string, unknown> }[]): R[] {
  const openOf = new Map(open.map((r) => [r.id, r.data]));
  const same = (r: R) => ROUTE_FIELDS.every((f) => JSON.stringify(r.data[f]) === JSON.stringify(openOf.get(r.id)?.[f]));
  return whole.map((r) => (same(r) ? r : { ...r, data: { ...r.data, hidden: true } }));
}

/** Whether the pack hides a way (`type: "secret"`, or `hidden`, `keptAsHidden`'s mark included), found since or not. */
export const isHiddenWay = (data: Record<string, unknown>) => data.type === 'secret' || data.hidden === true;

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
