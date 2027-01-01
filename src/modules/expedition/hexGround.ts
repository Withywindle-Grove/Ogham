// The ground under a group after a move (#2808): the terrain that its travel row stores. The Travel card's Move… writes
// it with the terrain the GM picks. Move on (place.moveOn) and Where now? (place.set) write the terrain of a hex they
// bring the group into, in the move's own tagged request, so its one Undo puts the old terrain back. A move that stays in
// the hex writes nothing: a terrain the GM picked there by hand stands. The line is the GM's alone, as every line of the
// travel row that no travel command wrote (private.log_audience_travel_groups).
import type { Db } from '../../core/supabase.ts';
import { ancestorsOf, placeOf, type PackPlace } from './placeTree.ts';

/** The ground of the hex a move brings a group into: null terrain where the hex names none. */
export interface GroundEntered {
  expeditionId: string;
  terrainId: string | null;
}

interface PackSpot {
  packId: string;
  entryId: string;
}

/** The hex a place is in, itself or the nearest round it; undefined outside every hex. */
function hexAround(places: readonly PackPlace[], at: PackSpot): PackPlace | undefined {
  const place = placeOf(places, at.packId, at.entryId);
  return place && [place, ...ancestorsOf(places, place)].find((p) => p.hex?.trim());
}

/** The ground of the hex that a move from one place to another enters; null within one hex and into a place in none. */
export function groundEntered(places: readonly PackPlace[], from: PackSpot | null, to: PackSpot, expeditionId: string): GroundEntered | null {
  const into = hexAround(places, to);
  if (!into || into === (from && hexAround(places, from))) return null;
  return { expeditionId, terrainId: into.terrain?.trim() || null };
}

/**
 * Writes the ground on the group's travel row, inside the move's request. Null when done; else the database's error. A
 * group with no travel row (no day of travel started) has no stored ground to change.
 */
export async function writeGround(db: Db, campaignId: string, group: number, { expeditionId, terrainId }: GroundEntered): Promise<{ code?: string; message: string } | null> {
  const row = await db.from('travel_groups').select('id, terrain_id').eq('campaign_id', campaignId).eq('expedition_id', expeditionId).eq('group_number', group).eq('undone', false).maybeSingle();
  if (row.error) return row.error;
  if (!row.data || (row.data.terrain_id ?? null) === terrainId) return null;
  const written = await db.from('travel_groups').update({ terrain_id: terrainId }).eq('id', row.data.id);
  return written.error;
}
