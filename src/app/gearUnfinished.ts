// What a failed save left half done at the Gear step (#1986): it is finished at the step's next save or before the step is
// left. Back may leave the step without that, so it is kept here for the next time the step opens, until sign-out.
import { campaignStore, type CampaignStore } from '../core/campaignStore.ts';
import type { Db } from '../core/supabase.ts';
import type { Purchase } from '../modules/characters/startingGear.ts';

export interface GearUnfinished {
  /** Things that are on no list and must still come out of the pack. */
  leftIn: Purchase['lines'];
  /** The purchases, listed and paid, whose put-back stopped with some of their things out. */
  halfOut: Purchase[];
}

/** By the person's store of the campaign, which sign-out throws away (clearCampaignStores), and these with it. */
const kept = new WeakMap<CampaignStore, Map<string, GearUnfinished>>();

/** This character's, to be changed in place. */
export function gearUnfinished(db: Db, userId: string, campaignId: string, characterId: string): GearUnfinished {
  const store = campaignStore(db, userId, campaignId);
  const byCharacter = kept.get(store) ?? new Map<string, GearUnfinished>();
  kept.set(store, byCharacter);
  const unfinished = byCharacter.get(characterId) ?? { leftIn: [], halfOut: [] };
  byCharacter.set(characterId, unfinished);
  return unfinished;
}
