// Which hidden ways a line of a place's book text describes (BT7, #2437; 07 §3 `rows`): the line's eye on the GM's place
// card shows such a way with the line, and hides both. A route names the line at each of its ends, by the line's id in
// that place's text. A line is shown to a group and a way to the campaign, so a way stays while a group still reads a
// line of it. The GM's alone: no route reaches a player, and a way that no line names is never shown from here. Data and
// logic only (src/app/lineWays.ts sends the commands). Every example is invented.
import type { Db } from '../../core/supabase.ts';
import { allRows } from '../library/allRows.ts';
import { readablePart } from '../library/entryRead.ts';
import { readRoute, type Route } from '../library/routes.ts';
import { entryByRef } from '../library/stack.ts';
import { bookRowName } from './bookCard.ts';
import { bookRowsOf, showsWhole } from './bookRows.ts';
import { idNow, packHidesWay } from './packWays.ts';
import { waysInPlay } from './placesInPlay.ts';
import { keyedName } from './placeTree.ts';

/** An entry of the campaign's packs, the GM's: whole. */
export interface PackEntry {
  packId: string;
  kind: string;
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
  removed?: boolean;
}

/** A line of the book: its place's id in the pack as it is now, and the row's id in that place's text. */
export interface BookLine {
  entryId: string;
  rowId: string;
}

/** A hidden way, read from a line that describes it. */
export interface WayOfLine {
  route: Route;
  /** The place at its other end, by its id now. */
  farEnd: string;
  /** Where that is, for the log's line, in words that no field kept for the GM is in ("5. Net loft"). */
  label: string;
  /** Every line that describes the way. */
  lines: BookLine[];
}

const ofKind = <E extends PackEntry>(entries: readonly E[], packId: string, kind: string) => entries.filter((e) => e.packId === packId && e.kind === kind);

/** The lines a route names, each at its own end; `now`: the id a place goes by now. */
const linesOf = (route: Route, now: (id: unknown) => string | null): BookLine[] =>
  (['from', 'to'] as const).flatMap((end) => (route.rows?.[end] ? [{ entryId: now(route[end]) ?? route[end], rowId: route.rows[end] }] : []));

/** The hidden ways that the line `at` describes, in the pack's order; most often none. Pure. */
export function waysOfLine(entries: readonly PackEntry[], packId: string, at: BookLine): WayOfLine[] {
  const named = ofKind(entries, packId, 'route').flatMap((e) => {
    const route = e.removed ? null : readRoute(e.packEntryId, e.data);
    return route?.rows && (route.rows.from === at.rowId || route.rows.to === at.rowId) && packHidesWay(e.data) ? [route] : [];
  });
  if (named.length === 0) return [];
  const places = ofKind(entries, packId, 'location');
  const now = idNow(places);
  const here = now(at.entryId);
  return named.flatMap((route) => {
    const lines = linesOf(route, now);
    if (!lines.some((line) => line.entryId === here && line.rowId === at.rowId)) return [];
    const [from, to] = [now(route.from) ?? route.from, now(route.to) ?? route.to];
    const farEnd = from === here ? to : from;
    const far = entryByRef(places, 'location', farEnd);
    const key = far && readablePart(far.data).key;
    return [{ route, farEnd, label: far ? keyedName(typeof key === 'string' ? key.trim() || null : null, far.name) : '', lines }];
  });
}

/** The lines of a way in words, each with its place's name, for the GM's screen; one the place's text lacks is left out. Pure. */
export function namedLinesOf(entries: readonly PackEntry[], packId: string, routeId: string): { line: string; place: string }[] {
  const entry = entryByRef(ofKind(entries, packId, 'route'), 'route', routeId);
  const route = entry && !entry.removed && readRoute(entry.packEntryId, entry.data);
  if (!route || !route.rows) return [];
  const places = ofKind(entries, packId, 'location');
  return linesOf(route, idNow(places)).flatMap(({ entryId, rowId }) => {
    const place = entryByRef(places, 'location', entryId);
    const row = place && bookRowsOf(place.data, []).find((r) => r.id === rowId && showsWhole(r.block));
    return row ? [{ line: bookRowName(row), place: place.name }] : [];
  });
}

/** The campaign's places of a pack: each one's id, and its entry's id now. Null when they can't be read. */
async function placesMade(db: Db, campaignId: string, packId: string, entries: readonly PackEntry[]): Promise<{ id: string; entryId: string }[] | null> {
  const made = await allRows((from, to) => db.from('places').select('id, pack_entry_id').eq('campaign_id', campaignId).eq('pack_id', packId).eq('undone', false).order('id').range(from, to));
  const now = idNow(ofKind(entries, packId, 'location'));
  return made && made.map((p) => ({ id: String(p.id), entryId: now(p.pack_entry_id) ?? '' }));
}

/** Of a line's ways, those the GM may show: in play, as Move on offers them (#2086). Null when a read fails. */
export async function waysToShowOf(db: Db, campaignId: string, packId: string, entries: readonly PackEntry[], entryId: string, ways: readonly WayOfLine[]): Promise<WayOfLine[] | null> {
  const made = await placesMade(db, campaignId, packId, entries);
  if (!made) return null;
  const has = new Set(made.map((p) => p.entryId));
  const here = { packId, entryId: idNow(ofKind(entries, packId, 'location'))(entryId) ?? entryId };
  const rows = entries.filter((e) => e.packId === packId && (e.kind === 'location' || e.kind === 'route'));
  return waysInPlay(db, campaignId, ways, here, rows.map((e) => ({ ...e, kind: e.kind as 'location' | 'route', id: e.packEntryId, removed: e.removed === true })), (id) => has.has(id), () => false);
}

/** Of a line's ways, those that no group reads a line of any more, once this one is hidden. Null when a read fails. */
export async function waysWithNoLine(db: Db, campaignId: string, packId: string, entries: readonly PackEntry[], ways: readonly WayOfLine[]): Promise<WayOfLine[] | null> {
  const made = await placesMade(db, campaignId, packId, entries);
  if (!made) return null;
  const lines = ways.flatMap((way) => way.lines);
  const entryOf = new Map(made.flatMap((p) => (lines.some((line) => line.entryId === p.entryId) ? [[p.id, p.entryId] as const] : [])));
  const shows =
    entryOf.size === 0
      ? []
      : await allRows((from, to) =>
          db
            .from('place_row_shows')
            .select('id, place_id, row_id')
            .eq('campaign_id', campaignId)
            .eq('shown', true)
            .eq('undone', false)
            .eq('replaced', false)
            .in('place_id', [...entryOf.keys()])
            .in('row_id', [...new Set(lines.map((line) => line.rowId))])
            .order('id')
            .range(from, to),
        );
  return shows && ways.filter((way) => !way.lines.some((line) => shows.some((s) => s.row_id === line.rowId && entryOf.get(String(s.place_id)) === line.entryId)));
}
