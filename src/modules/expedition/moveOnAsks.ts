// The caller's ask closes when the GM moves the party (sl-1; docs/specs/scene-loop.md SC1, #909): "a GM move (from the
// ask or not) answers or withdraws every waiting moveOn ask for that group, so nothing stale waits". Run inside the
// GM's move command after the move is written: Move on (place.moveOn) on the move's own tagged database, so its one
// Undo puts the asks back to waiting with everything else; Where now? (place.set) as a request of its own (a player
// reads no line of that move, and a part of it would give the caller one naming no place). The GM
// answers them: the database lets the GM answer a player's waiting request but not withdraw it (private.request_rules,
// newest 20261124160000_account_deletion_keeps_rows.sql: "the GM has no part in" a player's Cancel).
import type { Db } from '../../core/supabase.ts';

/** The GM's Yes on the ask the party moved by (SC1: "runs the GM's move as built, then answers the request"). */
export const MOVED_BY_ASK = { kind: 'yesNo', yes: true, turns: 0, note: '' };
/** The GM's No on any other ask still waiting: the party went elsewhere, or not by the ask. */
export const MOVED_ELSEWHERE = { kind: 'yesNo', yes: false, turns: 0, note: '' };

/**
 * Close the group's waiting `moveOn` asks: `answered` (the ask the GM moved by, if any) is answered Yes, every other
 * one No. Null when done; else the database's error. A group with nothing waiting changes nothing.
 */
export async function closeWaitingAsks(
  db: Db,
  campaignId: string,
  group: number,
  answered: string | null = null,
): Promise<{ code?: string; message: string } | null> {
  // The ask the move answers, and every other, in one round trip (FB-3, #1369): the others leave that one out.
  let others = db.from('requests').update({ status: 'answered', answer: MOVED_ELSEWHERE }).eq('campaign_id', campaignId).eq('kind', 'moveOn').eq('status', 'waiting').eq('undone', false).eq('group_number', group);
  if (answered) others = others.neq('id', answered);
  const [yes, rest] = await Promise.all([
    answered ? db.from('requests').update({ status: 'answered', answer: MOVED_BY_ASK }).eq('id', answered).eq('campaign_id', campaignId).eq('kind', 'moveOn').eq('status', 'waiting') : { error: null },
    others,
  ]);
  return yes.error ?? rest.error;
}
