// Party XP fed at an arrival (the level-up loop, LU3, #826): the module's count (modules/characters/partyXpFeed.ts),
// handed the campaign's setting as the app keeps it. The app hands it to the arrival step (modules/expedition/arrival.ts,
// #1638), which knows when an arrival counts; no other file calls it. Move on (SceneTime.tsx) joins the step in #1640.
import type { CommandRegistry, CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { countTreasureOnArrival as count } from '../modules/characters/partyXpFeed.ts';
import { loadCampaignSetting } from './campaignSetting.ts';

/** Count the treasure the group brought to a settlement (lu-3); the XP added. Never throws: an arrival never fails for it. */
export async function countTreasureOnArrival(registry: CommandRegistry, db: Db, user: CurrentUser, input: { campaignId: string; placeId: string; group: number }): Promise<number> {
  try {
    return await count(registry, db, user, input, await loadCampaignSetting(db, user.id, input.campaignId));
  } catch {
    return 0;
  }
}
