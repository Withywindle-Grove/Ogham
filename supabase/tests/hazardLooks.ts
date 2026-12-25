// For the database tests of the older pieces (#2019): at the place where their group is, players read a piece only when
// the GM has an eye for it there, and a piece of words has one only as the look of a hazard the pack has at the place.
import type { SupabaseClient } from '@supabase/supabase-js';
import { must } from './world.ts';

/**
 * Makes a place of the campaign that comes from a pack of its own (`ownerId`, the GM, owns it), so `giveLooks` can give
 * it hazards. Call it before the name is first used: Start expedition and Where now? then find this place by its name.
 */
export async function placeWithPack(admin: SupabaseClient, ownerId: string, campaignId: string, name: string): Promise<string> {
  const entryId = 'looked-at';
  const packId = must(await admin.from('packs').insert({ owner_user_id: ownerId, name: `Looks of ${name}`, kind: 'adventure' }).select('id').single()).id as string;
  must(await admin.from('library_entries').insert({ pack_id: packId, kind: 'location', pack_entry_id: entryId, name, data: { id: entryId, name, type: 'location' } }).select('id'));
  const placeId = must(await admin.from('places').insert({ campaign_id: campaignId, name, pack_id: packId, pack_entry_id: entryId }).select('id').single()).id as string;
  must(await admin.from('place_notes').insert({ id: placeId, campaign_id: campaignId }).select('id'));
  return placeId;
}

/**
 * Lists a hazard with each of these looks at the place, in the place's pack, so a piece of kind 'hazard' with the same
 * words has its eye there. The place must come from a pack (`placeWithPack`): a place's pack never changes.
 */
export async function giveLooks(admin: SupabaseClient, placeId: string, looks: readonly string[]): Promise<void> {
  const place = must(await admin.from('places').select('name, pack_id, pack_entry_id').eq('id', placeId).single()) as { name: string; pack_id: string | null; pack_entry_id: string | null };
  if (!place.pack_id || !place.pack_entry_id) throw new Error(`${place.name} comes from no pack: make it with placeWithPack`);
  const entry = must(await admin.from('library_entries').select('id, data').eq('pack_id', place.pack_id).eq('kind', 'location').eq('pack_entry_id', place.pack_entry_id).single()) as { id: string; data: { hazards?: unknown[] } };
  const before = entry.data.hazards ?? [];
  const hazards = [...before, ...looks.map((appearance, i) => ({ name: `Hazard ${before.length + i + 1}`, appearance }))];
  must(await admin.from('library_entries').update({ data: { ...entry.data, hazards } }).eq('id', entry.id).select('id'));
}
