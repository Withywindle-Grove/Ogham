// One change to a campaign's settings, kept beside the rest (#1984). The settings are one record, saved whole, so a
// change is made on a fresh read of it: a read that fails refuses the change, and never counts as "no settings yet",
// which would put every other setting back to its default. Two saves at the very same moment can still cross: only the
// database could close that.
import { loadCampaignSettings, updateCampaign } from './campaignCommands.ts';
import { failed, ok, runCommand, type CommandRegistry, type CommandResult, type CurrentUser } from './commands.ts';
import type { Json } from './database.types.ts';
import type { Db } from './supabase.ts';

export type CampaignSettings = Record<string, Json | undefined>;

/** The settings couldn't be read first: nothing is saved. */
export const SETTINGS_UNREAD_WORDS = "Couldn't read this campaign's rules, so nothing changed. Try again.";

/** Saves `change` of the campaign's settings as they stand now, and gives back the settings saved. */
export async function changeCampaignSettings(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  campaignId: string,
  change: (now: CampaignSettings) => Record<string, unknown>,
): Promise<CommandResult<CampaignSettings>> {
  const now = await loadCampaignSettings(db, campaignId);
  if (!now) return failed(SETTINGS_UNREAD_WORDS);
  const next = change(now) as CampaignSettings;
  const saved = await runCommand(registry, db, user, updateCampaign, { campaignId, settings: next as Json });
  return saved.ok ? ok(next) : saved;
}
