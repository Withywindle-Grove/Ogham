// What of a campaign's places has been shown to which group (moved out of moveOnWays.ts, FB-3, #1369, which kept it
// under 400 lines): the GM's Move on reads it for the place the party is in and the far ends of its ways.

import type { Db } from '../../core/supabase.ts';

/**
 * Which of these places something has been shown to which group, as `campaign_ways_on` tests it
 * (20261111190000_dec_hd2_ways_on_read.sql): a visit not undone, in an expedition not undone, with a piece shown and
 * not undone, of a piece still there. Keys "<place id>:<group number>"; null when it can't be read.
 */
export async function shownToGroups(db: Db, campaignId: string, placeIds: readonly string[]): Promise<Set<string> | null> {
  const out = new Set<string>();
  const seen = await db.from('group_places').select('id, place_id, group_number, expedition_id').eq('campaign_id', campaignId).eq('undone', false).in('place_id', [...placeIds]);
  if (seen.error) return null;
  const visits = seen.data ?? [];
  if (visits.length === 0) return out;
  const expeditionIds = [...new Set(visits.map((v) => String(v.expedition_id)))];
  const [live, shows, pieces] = await Promise.all([
    db.from('expeditions').select('id').in('id', expeditionIds).eq('undone', false),
    db.from('piece_shows').select('group_place_id, piece_id').in('group_place_id', visits.map((v) => String(v.id))).eq('shown', true).eq('undone', false),
    db.from('place_pieces').select('id').in('place_id', [...placeIds]).eq('undone', false),
  ]);
  if (live.error || shows.error || pieces.error) return null;
  const liveExpeditions = new Set((live.data ?? []).map((x) => String(x.id)));
  const livePieces = new Set((pieces.data ?? []).map((pc) => String(pc.id)));
  const shownVisits = new Set((shows.data ?? []).filter((sh) => livePieces.has(String(sh.piece_id))).map((sh) => String(sh.group_place_id)));
  for (const v of visits) if (shownVisits.has(String(v.id)) && liveExpeditions.has(String(v.expedition_id))) out.add(`${String(v.place_id)}:${Number(v.group_number)}`);
  return out;
}
