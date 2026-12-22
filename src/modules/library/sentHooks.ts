// What comes with a sent hook (#1728; docs/specs/scene-build.md, SB17 "Quest";
// supabase/migrations/20261223110000_hook_1728_giver_and_end.sql): who gave it, and the GM ending it. Data and logic
// only: the player's Quest sheet and the GM's hooks come with their own tickets. Where and when a hook was given is
// `loadSendPlaces` (src/modules/expedition/playerMarks.ts).
import { defineCommand, fromError, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { LogSentence } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';

/** Who gave a hook, as its send keeps them. Never their place: that is the GM's words, map key and all. */
export interface SendGiver {
  name: string;
  /** Their role in the book's words ("harbour clerk"); empty when it gives none. */
  role: string;
}

/** What the sends a reader may read carry beside their words, each by its send's id. */
export interface SentHooks {
  /** No entry: a hook with no giver, one sent before givers were kept, or a rumour. */
  givers: ReadonlyMap<string, SendGiver>;
  /** The sends the GM has ended. */
  ended: ReadonlySet<string>;
}

/** The givers and the ends of the sends the reader may read (the GM: every send's). Null if they couldn't be read. */
export async function loadSentHooks(db: Db, campaignId: string): Promise<SentHooks | null> {
  const [givers, ends] = await Promise.all([
    db.from('hook_send_givers').select('send_id, name, role').eq('campaign_id', campaignId),
    db.from('hook_send_ends').select('send_id').eq('campaign_id', campaignId).eq('undone', false),
  ]);
  if (givers.error || ends.error) return null;
  return {
    givers: new Map(givers.data.map((g) => [g.send_id, { name: g.name, role: g.role }])),
    ended: new Set(ends.data.map((e) => e.send_id)),
  };
}

const endHookSentence: LogSentence = (_entry, { gm }) => `${gm} ended a call to adventure.`;

/**
 * hook.end: the GM ends one send of a hook. Those it was sent to read that it is ended; the send, and a player's own
 * marks and Notes, stay. Refused in words for a rumour, a send taken back, and one already ended. Answers the end's id,
 * for the toast's Undo.
 */
export const endHook = defineCommand({
  name: 'hook.end',
  describe: endHookSentence,
  undo: ['making'],
  log: 'simple',
  target: (input: { send: { id: string; campaignId: string } }) => ({ campaignId: input.send.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  wrote: (_input, endId: string) => ({ table: 'hook_send_ends', id: endId }),
  run: async (db, _user, input): Promise<CommandResult<string>> => {
    const { data, error } = await db.rpc('end_hook', { send: input.send.id });
    return error ? fromError(error) : ok(data.id);
  },
});
