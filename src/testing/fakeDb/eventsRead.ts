// The stand-in's copy of who reads a log line (spec docs/specs/shared-scenarios.md, SC-F; arch3-1's split of
// fakeDb.ts, one file per module): the policy "events: read what you may see", newest in
// supabase/migrations/20261212050000_kpg_review_secret_fixes.sql (as in …_k22_tell.sql, plus private.status_line_hidden
// for a line on a status: ./statuses.ts). The same rule answers a select of `events` and a live channel's new line, as
// Realtime reads the policy. private.event_readable is copied by its audience and its Downtime lines (fm-1, M5 step 6);
// private.gm_only_event has no copy yet (SC-5, #1532). Caught by src/testing/scenarios/secretStatus.scenario.ts.
import { statusLineHidden, type StatusLineTables } from './statuses.ts';

type Row = Record<string, unknown>;

/** The stand-in's tables the rule reads. */
export interface EventReadTables extends StatusLineTables {
  members: Row[];
  events: Row[];
  check_results: Row[];
}

/** Like the reading rules (fm-1): a group's line or note is read by the players who were in the group when it was written. */
export const inGroupThen = (row: Row, userId: string | null) =>
  row.audience === 'group' && Array.isArray(row.group_user_ids) && userId !== null && row.group_user_ids.includes(userId);

/** Like the database (M5 step 6): a line kept for Downtime reaches members once the campaign has gone into Downtime after it. */
export function revealedEvent(tables: Pick<EventReadTables, 'events' | 'check_results'>, event: Row): boolean {
  if (event.reveal_at !== 'downtime') return true;
  // A revealed check result's lines (open, in Downtime, or by the GM's hand).
  if (event.target_table === 'check_results' && tables.check_results.some((r) => r.id === event.target_id && r.revealed && !r.undone)) return true;
  return tables.events.some(
    (d) => d.campaign_id === event.campaign_id && Number(d.seq) > Number(event.seq) && d.target_table === 'campaigns' && (d.after as Row | null)?.mode === 'downtime',
  );
}

/**
 * Whether this person reads the log line: the GM every line of the campaign; a member a revealed line for everyone,
 * for them as its owner, or for a group they were in, unless it is a line on a status that holds a part hidden from
 * players now (private.status_line_hidden).
 */
export function eventReadable(tables: EventReadTables, event: Row, userId: string | null): boolean {
  return tables.members.some(
    (m) =>
      m.campaign_id === event.campaign_id &&
      m.user_id === userId &&
      (m.base_role === 'gm' ||
        (revealedEvent(tables, event) &&
          (event.audience === 'all' || (event.audience === 'owner' && event.owner_user_id === userId) || inGroupThen(event, userId)) &&
          !(event.target_table === 'character_statuses' && statusLineHidden(tables, event)))),
  );
}
