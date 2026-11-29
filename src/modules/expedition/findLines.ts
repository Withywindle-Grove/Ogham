// The newest find lines a reader may read (K18e of docs/specs/scene-pack.md, piece F): the GM's sends (`find.give`) and
// their Undos (`find.undo`), for the stash toast on a player's screen (src/app/stashToast.ts). The database's read
// rules decide which lines come back: a player never reads the send's GM-only line.
import type { LogLevel } from '../../core/eventTags.ts';
import type { LogEvent } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';

type Row = { id: string; seq: number; type: string; level: LogLevel; actor_user_id: string | null; target_table: string; target_id: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null; fiat: boolean; reason: string | null; reverts_event_id: string | null; request_id: string | null; created_at: string };

/** The newest `count` find lines (sends and their Undos) the reader may read, newest first; null when they can't be read. */
export async function loadNewestFindLines(db: Db, campaignId: string, count: number): Promise<LogEvent[] | null> {
  const { data, error } = await db
    .from('events')
    .select('id, seq, type, level, actor_user_id, target_table, target_id, before, after, fiat, reason, reverts_event_id, request_id, created_at')
    .eq('campaign_id', campaignId)
    .in('type', ['find.give', 'find.undo'])
    .order('seq', { ascending: false })
    .limit(count);
  if (error) return null;
  return (data as Row[]).map((r) => ({
    id: r.id,
    seq: r.seq,
    type: r.type,
    level: r.level,
    actorUserId: r.actor_user_id,
    targetTable: r.target_table,
    targetId: r.target_id,
    before: r.before,
    after: r.after,
    fiat: r.fiat,
    reason: r.reason,
    revertsEventId: r.reverts_event_id,
    requestId: r.request_id,
    createdAt: r.created_at,
  }));
}
