// The campaign's places of a dungeon's levels, found again after a pack update renamed a level (`replaces`, #546; ticket
// #1811). A place keeps the pack id it was made with, and no stored id is rewritten: the read asks for a level's id now
// and the ids it had before. An old id two locations claim, or one still in the pack, belongs to neither (`replacedBy`,
// src/modules/library/replaces.ts). The GM's read.
import type { Db } from '../../core/supabase.ts';
import { oldIdsByEntry } from '../library/renamedChoices.ts';

/** Each location's ids: its own first, then the ids it had before. `locations`: all of the pack's, with their `replaces`. Pure. */
export function idsOf(locations: readonly { packEntryId: string; data: Record<string, unknown> }[]): (id: string) => string[] {
  const old = oldIdsByEntry(locations.map(({ packEntryId, data }) => ({ kind: 'location', packEntryId, data })));
  return (id) => [id, ...(old.get(`location/${id}`) ?? [])];
}

/**
 * The campaign's place of each level, by the level's id now: the one made under that id, else the first made under an
 * id it had before (the order of `make_place_from_pack`). Null when they can't be read.
 */
export async function loadLevelPlaces(db: Db, campaignId: string, packId: string, levels: readonly string[], ids: (id: string) => string[]): Promise<Map<string, string> | null> {
  const { data, error } = await db
    .from('places')
    .select('id, pack_entry_id, created_at')
    .eq('campaign_id', campaignId)
    .eq('pack_id', packId)
    .eq('undone', false)
    .in('pack_entry_id', levels.flatMap(ids))
    .order('created_at')
    .order('id');
  if (error) return null;
  const made = data ?? [];
  return new Map(
    levels.flatMap((level) => {
      const old = ids(level);
      const place = made.find((p) => p.pack_entry_id === level) ?? made.find((p) => old.includes(String(p.pack_entry_id)));
      return place ? [[level, String(place.id)] as const] : [];
    }),
  );
}
