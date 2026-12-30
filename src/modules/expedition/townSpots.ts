// Where the places that a player can name stand on the town's map they are shown (#2250; public.town_spots_for_players),
// asked while the map stands open. The database decides what is sent: no spot of a place without a name, and none once the
// map's eye is shut. The GM's own page reads the pack's pins (placeMap.ts).
import type { Db } from '../../core/supabase.ts';
import { readsAs } from './placePlay.ts';
import type { TownPin } from './townMap.ts';

/** The spots on the map of one group; null if they couldn't be loaded. */
export async function loadTownSpots(db: Db, campaignId: string, group: number, asPlayer?: string): Promise<TownPin[] | null> {
  const { data, error } = await db.rpc('town_spots_for_players', readsAs(campaignId, asPlayer));
  if (error) return null;
  return (data ?? []).flatMap((row) => (Number(row.group_number) === group ? [{ key: String(row.entry_key), x: Number(row.x), y: Number(row.y) }] : []));
}
