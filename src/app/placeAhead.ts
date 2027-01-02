// A place of a pack that the campaign does not have yet, made by the GM's first tap there (#2246), and by the first eye
// opened ahead at a place inside a town (#2751): the group's arrival in the town shows that place's lines to everyone, and
// a line is kept on the campaign's own place (private.show_rows_ahead). Players are told nothing of a place so made.
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand } from '../modules/expedition/placePlay.ts';
import { parentOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { registry } from './services.ts';

interface Made {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  regionalTables?: Record<string, unknown> | undefined;
}

/** The campaign's own place for a pack's place; the one it has already, if it has it. */
export async function makePackPlace({ db, user, campaignId, regionalTables }: Made, at: Pick<PackPlace, 'packId' | 'entryId' | 'name'>): Promise<CommandResult<{ id: string }>> {
  const entry = await readableEntryAtHand(db, { userId: user.id, campaignId }, at.packId, at.entryId);
  if (!entry) return { ok: false, reason: 'failed', message: `Couldn't read ${at.name} from its pack. Check your connection and try again.` };
  return runCommand(registry, db, user, placeFromPack, { campaignId, entry, regionalTables });
}

/** What an eye opened ahead makes first: the place itself where it is inside a town, as the pack says; else nothing. */
export const madeAhead = (made: Made, places: readonly PackPlace[] | null, at: PackPlace): (() => Promise<CommandResult<{ id: string }>>) | undefined =>
  places && parentOf(places, at)?.settlement ? () => makePackPlace(made, at) : undefined;
