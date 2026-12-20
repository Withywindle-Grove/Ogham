// A change of the caller (mc-76): kept in the campaign's settings, written by the GM through the settings' own command
// (the lead, 2026-11-14), its Undo in the log (#1342; 92-7: what shows the caller is the confirmation, so no toast).
// One write for the marching order's banner and the GM's Caller tile (GP4 #1388; gm-place-page spec, The right column).
import { loadCampaignSettings, updateCampaign } from '../core/campaignCommands.ts';
import type { Json } from '../core/database.types.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { registry } from './services.ts';

/**
 * Make `id` the caller (null: no caller). The caller picked again writes nothing. The settings are read fresh first, so
 * a switch changed elsewhere since the screen loaded is kept. Answers null when done (or nothing to do), else the words
 * of the failure, for the part's pop-up or toast.
 */
export async function changeCaller(db: Db, user: CurrentUser, campaignId: string, now: string | null, id: string | null): Promise<string | null> {
  if (id === now) return null;
  const latest = await loadCampaignSettings(db, campaignId);
  if (!latest) return "Couldn't change the caller. Check your connection and try again.";
  const result = await runCommand(registry, db, user, updateCampaign, { campaignId, settings: { ...latest, caller: id } as Json });
  return result.ok ? null : result.message;
}
