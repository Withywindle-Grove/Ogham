// No way back to a landing place (fx3-1, FX3-2, #812): the GM's read of which far ends are landing places the party has
// left, for `loadMoveOn` (moveOnWays.ts) to leave out. The rule itself is `leftLanding` (areas.ts), pure.

import type { Db } from '../../core/supabase.ts';
import { chainAreaOf, leftLanding } from './areas.ts';
import type { ChainEntry } from './placeRules.ts';

/**
 * Of these far ends (pack id → the campaign's place id), the pack ids of those the party's group has stood at and moved
 * on from in this campaign: a visit of one of `groups` (the groups standing here), not undone, with `moved_on` true.
 * Another group's landing leaves the way in (story 9). Null when it can't be read.
 */
export async function loadLeftPlaces(db: Db, campaignId: string, placeOf: ReadonlyMap<string, string>, groups: ReadonlySet<number>): Promise<Set<string> | null> {
  const left = new Set<string>();
  if (placeOf.size === 0 || groups.size === 0) return left;
  const read = await db
    .from('group_places')
    .select('place_id')
    .eq('campaign_id', campaignId)
    .eq('undone', false)
    .eq('moved_on', true)
    .in('group_number', [...groups])
    .in('place_id', [...placeOf.values()]);
  if (read.error) return null;
  const leftPlaces = new Set((read.data ?? []).map((v) => String(v.place_id)));
  for (const [id, placeId] of placeOf) if (leftPlaces.has(placeId)) left.add(id);
  return left;
}

/** The far ends that are their Area's arrival place and left (`leftLanding`), each read through its own place chain. */
export function leftLandingsOf(farChains: ReadonlyMap<string, readonly ChainEntry[]>, left: ReadonlySet<string>): Set<string> {
  return new Set([...farChains].flatMap(([id, chain]) => (leftLanding(id, chainAreaOf(chain)?.arrivalId, left) ? [id] : [])));
}
