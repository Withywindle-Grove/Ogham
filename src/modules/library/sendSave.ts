// How a save of a pack is sent (public.import_pack; #2031, #2206): with its command's request id, so the database saves it
// once however often it arrives, and again when no answer came.
import { requestIdOf, type RunMeta } from '../../core/commands.ts';
import type { Database } from '../../core/database.types.ts';
import { taggedDb } from '../../core/eventTags.ts';
import type { Db } from '../../core/supabase.ts';
import { sendWithTries } from '../../core/uploadTries.ts';

/**
 * The connection a pack is saved through by a command that is `log: 'none'` (a pack in a library belongs to no campaign's
 * log): its request carries the command's request id. A command that is logged carries it already.
 */
export const saveOnce = (db: Db, type: string, meta: RunMeta | undefined): Db => taggedDb(db, { type, level: 'simple', requestId: requestIdOf(meta) });

/**
 * One save of a pack. A save with no answer is sent again after a pause, a few times: the first copy may have been saved,
 * so each is the very same request (its id and its part), and the database answers a second copy with the pack and writes
 * nothing. So `db` must carry the command's request id. Any answer, a refusal too, ends it. No send has a time limit: one
 * given up while it still runs could land after the person was told that it failed. `status` 0: no answer came.
 */
export async function sendSave(db: Db, args: Database['public']['Functions']['import_pack']['Args']) {
  const request = db.rpc('import_pack', args);
  let answer: Awaited<typeof request> | undefined;
  const lost = await sendWithTries(async () => {
    const sent = await request;
    if (sent.status === 0) return { error: sent.error };
    answer = sent;
    return { error: null };
  }, null);
  return answer ?? { data: null, error: { message: lost?.message ?? '' }, status: 0 };
}
