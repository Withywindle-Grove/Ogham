// A player's Notes (M7 of the Scene build, #1658; docs/specs/scene-build.md, SB14 "Notes"; scn-3): one page for each
// player and campaign. Only the player writes it; they and the GM read it. Data and logic only: the writing box comes
// with its own ticket. The older character notes, which everyone reads, are not these.
import { defineCommand, fromError, ok, type CommandResult } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { isPlayerOf, playersOwnLine } from './playerMarks.ts';

export interface PlayerNotes {
  body: string;
  /** What a save names, so one from an old copy is refused; null: nothing written yet. */
  version: number | null;
}

export interface WriteNotesInput {
  campaignId: string;
  /** The whole page, as typed. */
  body: string;
  /** The version the page was read at, or the last save answered. */
  version: number | null;
}

/**
 * Save the signed-in player's Notes. A save from an old copy (written on another device since) is refused as stale, and
 * nothing is lost. Undo puts the page back as it was before the save.
 */
export const writePlayerNotes = defineCommand({
  name: 'playerNotes.write',
  describe: playersOwnLine((whose) => `wrote in ${whose} Notes`),
  undo: ['making'],
  log: 'verbose',
  target: (input: WriteNotesInput) => ({ campaignId: input.campaignId }),
  allowed: isPlayerOf,
  wrote: (_input, saved: PlayerNotes & { id: string }) => ({ table: 'player_notes', id: saved.id }),
  run: async (db, _user, input): Promise<CommandResult<PlayerNotes & { id: string }>> => {
    const { data, error } = await db.rpc('write_player_notes', { campaign: input.campaignId, body: input.body, ...(input.version === null ? {} : { was_version: input.version }) });
    return error ? fromError(error) : ok({ id: data.id, body: data.body, version: data.version });
  },
});

export const PLAYER_NOTE_COMMANDS = [writePlayerNotes] as const;

/** One player's Notes: their own, or for the GM that player's. Null if they couldn't be read. */
export async function loadPlayerNotes(db: Db, campaignId: string, playerId: string): Promise<PlayerNotes | null> {
  const { data, error } = await db.from('player_notes').select('body, version').eq('campaign_id', campaignId).eq('player_user_id', playerId).eq('undone', false).maybeSingle();
  if (error) return null;
  return data ? { body: data.body, version: data.version } : { body: '', version: null };
}
