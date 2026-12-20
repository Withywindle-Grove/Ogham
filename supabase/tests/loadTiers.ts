// A character's load tier as the database keeps it and as the app shows it, for the database tests that ask both the
// same question (rules-rename-470.test.ts, weather-default-471.test.ts). The campaign weighs in coins.
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { tierWords } from '../../src/app/packHelpers.ts';
import type { Db } from '../../src/core/supabase.ts';
import { loadInventory } from '../../src/modules/inventory/inventory.ts';
import { carrierLoad } from '../../src/modules/inventory/packView.ts';
import { must, type World } from './world.ts';

/** A rules set's fields with one load tier, named so. */
export const loadRules = (label: string) => ({ encumbrance: { coin: { tiers: [{ label, max: 400 }] } } });

/** The load tier of a new character given one item: the one the database keeps, and the one the app shows. */
export async function loadTiers(world: World, campaignId: string): Promise<{ database: unknown; app: string }> {
  const actorId = must(
    await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single(),
  ).id as string;
  must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: actorId, name: 'Reed flask', category: 'gear', weight_coin: 10, qty: 1, how_got: 'found' }).select('id'));
  const [kept] = must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', actorId));
  const db = world.gm.db as unknown as Db;
  const setting = await loadCampaignSetting(db, world.gm.id, campaignId);
  const inventory = await loadInventory(db, campaignId);
  return { database: kept?.tier, app: tierWords(carrierLoad(inventory!.lines, actorId, setting!.encumbrance, 'coin', null, null)) };
}
