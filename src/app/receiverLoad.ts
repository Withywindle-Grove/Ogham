// Whether a find took its receiver past their limit (#1672): a give at a place is told, never refused, as the Pack's own
// give is ("Over the limit: 1,263 of 1,200."). Read after the give, for the toast alone.
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadInventory, loadInventorySettings } from '../modules/inventory/inventory.ts';
import { campaignLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { loadLimitScores } from '../modules/inventory/limitScores.ts';
import { loadPurse } from '../modules/inventory/purse.ts';
import { overLimitWords } from '../modules/inventory/stashTake.ts';
import { loadTreasureSwitches } from '../modules/inventory/treasureSwitch.ts';
import { loadCampaignSetting } from './campaignSetting.ts';

/** The receiver's load past its limit, in words; null within it, where loads aren't counted, or when it can't be read. */
export async function receiverOverLimit(db: Db, user: CurrentUser, campaignId: string, actorId: string): Promise<string | null> {
  const settings = await loadInventorySettings(db, campaignId);
  if (!settings || (settings.mode !== 'coin' && settings.mode !== 'slot')) return null;
  const [inventory, setting, switches, purse] = await Promise.all([
    loadInventory(db, campaignId),
    loadCampaignSetting(db, user.id, campaignId),
    loadTreasureSwitches(db, campaignId),
    loadPurse(db, campaignId, actorId),
  ]);
  if (!inventory || !setting) return null;
  // Only a setting whose limit follows a score reads it (#1872); unread, no warning is made from a wrong limit.
  const scores = await loadLimitScores(db, campaignId, setting.encumbrance, actorId);
  if (!scores) return null;
  const lines = inventory.lines.filter((l) => l.actorId === actorId);
  const campaign = campaignLoad(setting.encumbrance, settings.mode, switches ?? undefined);
  return overLimitWords(readCarried({ campaign, lines, carrierId: actorId, purse, scores: scores.get(actorId) ?? null }).load);
}
