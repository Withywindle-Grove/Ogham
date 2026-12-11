// One Undo of the GM's Allow returns the coin too (the level-up loop, LU10, #832; Francis, 11 Dec 2026, on LU7's ⚑ 1).
// LU7's `allow_training` takes the cost on a `purse.remove` line of its own (its own request id, "Training for level N"),
// so the purse's own Undo rules hold for it; the database's Undo of the Allow puts back the training and the request
// only. From the client side, both doors (the Allow's toast and the log) run this one path: the Allow's line is undone
// through `event.undo` (undo_request_said), then the coin line the same Allow wrote, found as the GM's newest
// "Training for level N" `purse.remove` just before it, through the same command. No database change.
import { failed, runCommand, type CommandRegistry, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoChange, type CameBack } from '../../core/undo.ts';

/** The words the coin line of an Allow carries (allow_training's `grimoire.event_reason`). */
const COIN_REASON = /^Training for level \d+$/;

/** The coin line the Allow wrote: the GM's newest "Training for level N" purse.remove before the Allow's own lines,
 * with no other Allow of theirs between; null when there is none (a free training) or it was undone already. */
export async function coinLineOfAllow(db: Db, campaignId: string, allowEventId: string): Promise<string | null> {
  const { data: picked } = await db.from('events').select('request_id, actor_user_id, seq').eq('id', allowEventId).maybeSingle();
  if (!picked?.request_id || !picked.actor_user_id) return null;
  const { data: own } = await db.from('events').select('seq').eq('request_id', picked.request_id);
  const first = Math.min(picked.seq, ...(own ?? []).map((e) => e.seq));
  const { data: coins } = await db
    .from('events')
    .select('id, seq, reason')
    .eq('campaign_id', campaignId)
    .eq('type', 'purse.remove')
    .eq('actor_user_id', picked.actor_user_id)
    .lt('seq', first)
    .order('seq', { ascending: false })
    .limit(5);
  const coin = (coins ?? []).find((e) => typeof e.reason === 'string' && COIN_REASON.test(e.reason));
  if (!coin) return null;
  const [{ data: between }, { data: back }] = await Promise.all([
    db.from('events').select('id').eq('campaign_id', campaignId).eq('type', 'training.allow').eq('actor_user_id', picked.actor_user_id).gt('seq', coin.seq).lt('seq', first).limit(1),
    db.from('events').select('id').eq('reverts_event_id', coin.id).limit(1),
  ]);
  return (between ?? []).length > 0 || (back ?? []).length > 0 ? null : coin.id;
}

/**
 * Undoes the GM's Allow of a training and the coin it took, as one Undo (both doors). The Allow first: refused (the
 * training changed since, or was undone), nothing else changes. Then the coin: refused, the training stays put back and
 * the words say the coin did not come back, so the GM can undo its own log line.
 */
export async function undoAllowedTraining(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  campaignId: string,
  allowEventId: string,
  authorUserId: string | null,
): Promise<CommandResult<CameBack | null>> {
  const coin = await coinLineOfAllow(db, campaignId, allowEventId);
  const allow = await runCommand(registry, db, user, undoChange, { campaignId, eventId: allowEventId, authorUserId });
  if (!allow.ok || !coin) return allow;
  const back = await runCommand(registry, db, user, undoChange, { campaignId, eventId: coin, authorUserId });
  return back.ok ? allow : failed(`The training was undone, but its coin didn’t come back: ${back.message} Undo its own line in the log.`);
}
