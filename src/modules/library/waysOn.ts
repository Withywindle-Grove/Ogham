// The ways on as a player's device may read them (ruled mc-28, 2026-11-11; December step 4, piece e): the routes
// leaving the place the reader's group is in, asked of the database by campaign (`campaign_ways_on`). The database
// never sends a hidden route or the pack's own ids; the far end comes with its place and name only once that place
// has been shown to the reader's group. Each way comes with how it is travelled and how long it takes (ruled mc-28a,
// 2026-11-12), and which mode that time is for (#1661): by, name, value, unit and mode, nothing else of its travel. The GM's Move on sheet reads the routes
// themselves (routes.ts); this is the narrow read for everyone else. No screen here: the sheet draws it.
// Since sf-9 (Scene feedback ⚑ 6 and sf-19, ruled 2026-11-26; 03, The ways on): a way also comes with the far place's
// map number, for a place explored or in an Area the group knows (one it has been at a place of), and with whether it
// leads out of the Areas the group knows ("Elsewhere"). Under "Elsewhere" the database sends no number, no name and no
// Area's name. A way into an Area the group knows also comes with that Area's players' name, where the Area was given
// one (#122's ⚑ 1, Francis "Send a visited Area's name", 2026-11-26); never the Area's own name.
import type { Db } from '../../core/supabase.ts';
import { ROUTE_UNITS, wayModeOf, type RouteWay } from './routes.ts';

/** One way on from where a group is. */
export interface WayOn {
  /** The group it leaves from (the reader's own; the GM gets every group's). */
  groupNumber: number;
  /** The route's row id: what a proposal names. Never the pack's id for it. */
  routeId: string;
  /** Where it leads, once that place has been shown to the group; null: not yet explored. */
  to: { placeId: string; name: string } | null;
  /**
   * The far place's map number as the pack writes it ("4"), for the GM's own line of a suggestion: players are sent none
   * (sfm-3, #2045). Null where the place has none, and always null under `elsewhere`.
   */
  number: string | null;
  /** The way leads out of the Areas the group knows ("Elsewhere"): nothing of the far place or its Area is sent. */
  elsewhere: boolean;
  /**
   * The players' name of the Area the far place sits in, for a way into an Area the group knows, when that Area was
   * given one; null when it has none (its own name is never sent), when the far place sits in no Area, and always
   * under `elsewhere`.
   */
  areaName: string | null;
  /**
   * How it is travelled and how long it takes, in the pack's order ("Rowing, 1 turn"); a route that gives one amount
   * has one way with no id or name; empty when the route gives no time.
   */
  ways: RouteWay[];
}

/** The ways of moving as sent: only whole entries of the four fields are kept, with the mode its time is for when it names one. */
function readWays(raw: unknown): RouteWay[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((way: unknown) => {
    if (typeof way !== 'object' || way === null) return [];
    const { by, name, value, unit, mode } = way as Record<string, unknown>;
    return typeof by === 'string' && typeof name === 'string' && Number.isInteger(value) && typeof unit === 'string' && ROUTE_UNITS.includes(unit)
      ? [{ by, name, value: value as number, unit, ...wayModeOf(mode) }]
      : [];
  });
}

/**
 * The ways on for the reader's groups in this campaign, by group; null when they couldn't be read. A group gets none
 * until something of the place it is in has been shown to it (ruled mc-28b, 2026-11-12). With `asPlayer` (the GM's view
 * as a player) they are that player's, without the map numbers of the GM's own read (#2045).
 */
export async function loadWaysOn(db: Db, campaignId: string, asPlayer?: string): Promise<WayOn[] | null> {
  const { data, error } = await db.rpc('campaign_ways_on', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId });
  if (error || !data) return null;
  return readWaysOn(data);
}

/** The rows of public.campaign_ways_on (its own read, or the part of the players' Scene read, perf P2). Pure. */
export function readWaysOn(rows: readonly { group_number: number; route_id: string; to_place_id: unknown; to_name: unknown; ways: unknown }[]): WayOn[] {
  return rows.map((row) => {
    // The generated types can't say so, but both are null for a place not yet shown.
    const placeId = row.to_place_id as string | null;
    const name = row.to_name as string | null;
    // Read by type, not trusted: a database still on the read before sf-9 sends neither, which reads as no number and
    // not elsewhere, as its rows were drawn before.
    const sent = row as { to_number?: unknown; elsewhere?: unknown; to_area_name?: unknown };
    const elsewhere = sent.elsewhere === true;
    const number = !elsewhere && typeof sent.to_number === 'string' && sent.to_number.trim() ? sent.to_number.trim() : null;
    const areaName = !elsewhere && typeof sent.to_area_name === 'string' && sent.to_area_name.trim() ? sent.to_area_name.trim() : null;
    return { groupNumber: row.group_number, routeId: row.route_id, to: placeId && name ? { placeId, name } : null, number, elsewhere, areaName, ways: readWays(row.ways) };
  });
}
