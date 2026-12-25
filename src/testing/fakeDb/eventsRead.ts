// The stand-in's copy of who reads a log line (spec docs/specs/shared-scenarios.md, SC-F; arch3-1's split of
// fakeDb.ts, one file per module): the policy "events: read what you may see", newest in
// supabase/migrations/20261222122000_fix_1585_note_follows_line.sql (as in …_kpg_review_secret_fixes.sql, with
// private.status_line_hidden for a line on a status: ./statuses.ts; plus the rule for a note's own lines). The same
// rule answers a select of `events` and a live channel's new line, as Realtime reads the policy. private.event_readable is copied by its audience and its Downtime lines (fm-1, M5 step 6);
// private.gm_only_event is copied below (SC-5, #1532: gmOnlyEvent). Caught by src/testing/scenarios/secretStatus.scenario.ts
// and src/testing/scenarios/hiddenLines.scenario.ts. The function copies, checked by the function-lineage check (#1546):
// mirrors: private.event_readable from 20261223040000_fix_1726_log_read_cost.sql
// Its Downtime lines (#1589), caught by src/testing/scenarios/downtimeUndo.scenario.ts:
// mirrors: private.downtime_since from 20261225030000_fix_1589_downtime_undo_checks.sql
// mirrors: private.opened_by_downtime from 20261225030000_fix_1589_downtime_undo_checks.sql
// mirrors: private.revealed_by_downtime from 20261225030000_fix_1589_downtime_undo_checks.sql
// mirrors: private.is_join_event from 20261121120000_q2_stacks_join.sql
// mirrors: private.lines_absorbing from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql behind: #1542
// mirrors: private.gm_only_event from 20261223040000_fix_1726_log_read_cost.sql
// A note follows the line it is on when it is read (#1585): that policy and "notes: read what you may see", newest in the
// same migration, caught by src/testing/scenarios/notes.scenario.ts.
// mirrors: private.note_ground from 20261222122000_fix_1585_note_follows_line.sql
// mirrors: private.note_line_readable from 20261222122000_fix_1585_note_follows_line.sql
// The lines of a message or a call to adventure taken back (audit row 87, #2032), newest text of the policy in
// supabase/migrations/20261226000810_audit_87_taken_back_lines.sql, caught by src/testing/scenarios/takenBack.scenario.ts:
// mirrors: private.taken_back_line_hidden from 20261226000810_audit_87_taken_back_lines.sql
import { statusLineHidden, type StatusLineTables } from './statuses.ts';

type Row = Record<string, unknown>;

/** The stand-in's tables the rule reads. */
export interface EventReadTables extends StatusLineTables {
  members: Row[];
  events: Row[];
  notes: Row[];
  check_results: Row[];
  places: Row[];
  group_places: Row[];
  place_pieces: Row[];
  piece_shows: Row[];
  messages: Row[];
  hook_sends: Row[];
}

const trim = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Like private.trap_revealed (#1193): the trap's hazard has a show that was not undone, on any visit to its place. */
function trapRevealed(tables: TrapTables, campaignId: unknown, key: string, trapName: unknown): boolean {
  const visit = tables.group_places.find((v) => v.id === key.split(':')[1] && v.campaign_id === campaignId);
  const place = visit && tables.places.find((p) => p.id === visit.place_id && p.campaign_id === campaignId);
  if (!place) return false;
  const placeKey = trim(place.pack_key);
  return tables.place_pieces.some((p) => {
    const name = trim(p.gm_value);
    return (
      p.place_id === place.id && p.campaign_id === campaignId && p.kind === 'hazard' && name !== '' &&
      trim(trapName) === (placeKey ? `${name} in ${placeKey}` : name) &&
      tables.piece_shows.some((s) => s.piece_id === p.id && s.campaign_id === campaignId && !s.undone)
    );
  });
}

type TrapTables = Pick<EventReadTables, 'places' | 'group_places' | 'place_pieces' | 'piece_shows'>;

/** Like private.check_result_hidden_trap (#1193): the check result is a trap's answer whose trap is not revealed yet. */
export function hiddenTrap(tables: TrapTables, result: Row | undefined): boolean {
  const key = String(result?.check_key ?? '');
  return !!result && key.startsWith('trap:') && !trapRevealed(tables, result.campaign_id, key, result.name);
}

/** Like the reading rules (fm-1): a group's line or note is read by the players who were in the group when it was written. */
export const inGroupThen = (row: Row, userId: string | null) =>
  row.audience === 'group' && Array.isArray(row.group_user_ids) && userId !== null && row.group_user_ids.includes(userId);

/** Whether a logged change stands: the chain of Undos on it (an Undo, the Undo of that, and so on) has an even length. */
const changeStands = (events: Row[], id: unknown): boolean => {
  const undo = events.find((e) => e.reverts_event_id === id);
  return !undo || !changeStands(events, undo.id);
};

/**
 * Like private.downtime_since (#1589): the GM has started Downtime after the line, by a change that stands. An Undo that
 * goes back into Downtime is no new Downtime. With `beforeSeq`: started before that line too.
 */
const downtimeSince = (events: Row[], line: Row, beforeSeq = Infinity): boolean =>
  events.some(
    (d) =>
      d.campaign_id === line.campaign_id && Number(d.seq) > Number(line.seq) && Number(d.seq) < beforeSeq && d.target_table === 'campaigns' &&
      (d.after as Row | null)?.mode === 'downtime' && d.reverts_event_id == null && changeStands(events, d.id),
  );

/**
 * Like private.opened_by_downtime (#1589): a Start downtime that stands opened this check result, which stood when that
 * Downtime started: from its recording, or the line that put it back, to the next line that undid it.
 */
export const openedByDowntime = (events: Row[], result: Row): boolean => {
  const lines = events.filter((e) => e.target_table === 'check_results' && e.target_id === result.id);
  const says = (line: Row, undone: boolean) => (line.after as Row | null)?.undone === undone;
  return lines.some((line) => {
    if (!says(line, false)) return false;
    const undoneAt = lines.filter((u) => Number(u.seq) > Number(line.seq) && says(u, true)).map((u) => Number(u.seq));
    return downtimeSince(events, line, Math.min(...undoneAt));
  });
};

/** Like private.revealed_by_downtime (#1589): Downtime since the line; a check result's own line waits while the result is closed. */
const revealedByDowntime = (tables: Pick<EventReadTables, 'events' | 'check_results'>, event: Row): boolean =>
  downtimeSince(tables.events, event) &&
  !(event.target_table === 'check_results' && tables.check_results.some((r) => r.id === event.target_id && !r.revealed));

/**
 * Like the database (M5 step 6; private.event_revealed): a line kept for Downtime reaches members once the campaign has
 * gone into Downtime after it; a line about a trap's answer only once its trap is revealed too (#1193).
 */
export function revealedEvent(tables: TrapTables & Pick<EventReadTables, 'events' | 'check_results'>, event: Row): boolean {
  if (event.target_table === 'check_results' && hiddenTrap(tables, tables.check_results.find((r) => r.id === event.target_id))) return false;
  if (event.reveal_at !== 'downtime') return true;
  // A revealed check result's lines (open, in Downtime, or by the GM's hand).
  if (event.target_table === 'check_results' && tables.check_results.some((r) => r.id === event.target_id && r.revealed && !r.undone)) return true;
  return revealedByDowntime(tables, event);
}

/**
 * Whether this person reads the log line: the GM every line of the campaign; a member a revealed line for everyone,
 * for them as its owner, or for a group they were in, unless it is a line the GM keeps (private.gm_only_event) or a
 * line on a status that holds a part hidden from players now (private.status_line_hidden), or on a message or a call
 * to adventure that was taken back (private.taken_back_line_hidden). A note's own line also needs
 * the line the note is on to be read, the GM's read included.
 */
export function eventReadable(tables: EventReadTables, event: Row, userId: string | null): boolean {
  if (event.target_table === 'notes' && !noteLineReadable(tables, event.id, userId)) return false;
  return tables.members.some(
    (m) =>
      m.campaign_id === event.campaign_id &&
      m.user_id === userId &&
      (m.base_role === 'gm' ||
        (revealedEvent(tables, event) &&
          (event.audience === 'all' || (event.audience === 'owner' && event.owner_user_id === userId) || inGroupThen(event, userId)) &&
          !gmOnlyEvent(tables.events, event) &&
          !(event.target_table === 'character_statuses' && statusLineHidden(tables, event)) &&
          !takenBackLineHidden(tables, event, userId))),
  );
}

/**
 * Like private.taken_back_line_hidden (#2032), for a reader who is not the GM: a line on a message or a call to adventure
 * whose Undo stands, or whose row is gone; a message's own sender still reads its lines.
 */
function takenBackLineHidden(tables: Pick<EventReadTables, 'messages' | 'hook_sends'>, event: Row, userId: string | null): boolean {
  if (event.target_table !== 'messages' && event.target_table !== 'hook_sends') return false;
  const row = tables[event.target_table].find((r) => r.id === event.target_id);
  if (!row) return true;
  return row.undone === true && !(event.target_table === 'messages' && row.sender_user_id === userId);
}

/** An id no line has: what a chain of notes ends in when one of its notes is gone. */
const NO_LINE = '00000000-0000-0000-0000-000000000000';

/** Like private.note_ground: the log line at the bottom of a chain of notes; null when the chain ends in a note on no line. */
function noteGround(tables: Pick<EventReadTables, 'events' | 'notes'>, line: unknown): unknown {
  for (let ground = line; ; ) {
    const own = tables.events.find((e) => e.id === ground && e.target_table === 'notes');
    if (!own) return ground;
    const note = tables.notes.find((n) => n.id === own.target_id);
    if (!note) return NO_LINE;
    if (note.annotates_event_id == null) return null;
    ground = note.annotates_event_id;
  }
}

/** Like private.note_line_readable: whether this person reads the line a note stands on; no line at all is no bar. */
function noteLineReadable(tables: EventReadTables, line: unknown, userId: string | null): boolean {
  const ground = line == null ? null : noteGround(tables, line);
  if (ground === null) return true;
  const event = tables.events.find((e) => e.id === ground);
  return !!event && eventReadable(tables, event, userId);
}

/**
 * Like the policy "notes: read what you may see": the GM every note of the campaign; a member a note for everyone, for
 * them as its owner, or for a group they were in, once its line is revealed; and, for a note on a line, only who reads
 * that line.
 */
export function noteReadable(tables: EventReadTables, note: Row, userId: string | null): boolean {
  const line = note.annotates_event_id == null ? undefined : tables.events.find((e) => e.id === note.annotates_event_id);
  return (
    tables.members.some(
      (m) =>
        m.campaign_id === note.campaign_id &&
        m.user_id === userId &&
        (m.base_role === 'gm' ||
          ((!line || revealedEvent(tables, line)) &&
            (note.audience === 'all' || (note.audience === 'owner' && note.owner_user_id === userId) || inGroupThen(note, userId)))),
    ) && noteLineReadable(tables, note.annotates_event_id, userId)
  );
}

/** The inventory lines' log types whose lines hold or take back what the GM told of a line (k22_tell, MG-1). */
const TELL_TYPES = ['inventory.tell', 'inventory.reveal'];
const TOLD_TYPES = [...TELL_TYPES, 'inventory.editLook', 'inventory.untell'];
/** The columns of a line that hold what may be told: its name, its copy, its told charges. */
const TOLD_COLUMNS = ['name', 'item_data', 'charges_left'];

/** Like private.event_undone: an Undo of the line stands (it is not itself undone). */
const eventUndone = (events: Row[], id: unknown) =>
  events.some((r) => r.reverts_event_id === id && !events.some((rr) => rr.reverts_event_id === r.id));

/** Like private.is_join_event (…_q2_stacks_join.sql): an add or a move that raised a line's count. */
const isJoinEvent = (e: Row) =>
  ['inventory.add', 'inventory.move'].includes(String(e.type)) &&
  e.target_table === 'inventory_lines' &&
  e.before !== null && typeof e.before === 'object' && 'qty' in e.before &&
  e.after !== null && typeof e.after === 'object' && 'qty' in e.after &&
  Number((e.after as Row).qty) > Number((e.before as Row).qty);

/**
 * Like private.lines_absorbing: the line, then each stack it was merged into. A whole line moved onto a same-name stack
 * is removed in the same request that raises the stack's count, and the stack may itself be merged on. This copies its
 * fix 3 (…_pack10b_fix3_1034_face_word_and_hidden_lines.sql); the newest is fix 4,
 * 20261220090000_pack10b_fix4_1034_undone_split_and_partial_undo.sql (a part put back by the Undo of its split), not yet
 * copied here (#1542).
 */
export function linesAbsorbing(events: Row[], line: unknown): Set<unknown> {
  const found = new Set<unknown>([line]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const d of events) {
      if (!found.has(d.target_id) || d.target_table !== 'inventory_lines' || d.after !== null || d.request_id == null) continue;
      for (const j of events) {
        if (j.request_id !== d.request_id || j.campaign_id !== d.campaign_id || j.target_id === d.target_id || j.actor_user_id !== d.actor_user_id || !isJoinEvent(j)) continue;
        if (!found.has(j.target_id)) {
          found.add(j.target_id);
          grew = true;
        }
      }
    }
  }
  return found;
}

/**
 * Like private.gm_only_event, last in supabase/migrations/20261223040000_fix_1726_log_read_cost.sql
 * (#1034 finding 2; C1 of …_pack10b_1034_1033_category_and_sent_back_word.sql), for a reader who is not the GM: a look's
 * edit and a hide; a tell or reveal undone, or hidden again later; an Undo of any of those; and a line on an inventory
 * line that holds its name, its copy or its told charges while, on that line or a stack it was merged into, a hide
 * stands after it, or a tell or reveal made before it is undone after it. Caught by
 * src/testing/scenarios/hiddenLines.scenario.ts.
 */
export function gmOnlyEvent(events: Row[], event: Row): boolean {
  const type = String(event.type);
  if (type === 'inventory.editLook' || type === 'inventory.untell') return true;
  if (TELL_TYPES.includes(type)) {
    if (eventUndone(events, event.id)) return true;
    const hiddenSince = events.some(
      (u) =>
        u.target_id === event.target_id && u.campaign_id === event.campaign_id && u.target_table === 'inventory_lines' &&
        u.type === 'inventory.untell' && Number(u.seq) > Number(event.seq) && !eventUndone(events, u.id),
    );
    if (hiddenSince) return true;
  }
  if (event.reverts_event_id != null) {
    const o = events.find((x) => x.id === event.reverts_event_id);
    if (o && (TOLD_TYPES.includes(String(o.type)) || (o.reverts_event_id != null && events.some((oo) => oo.id === o.reverts_event_id && TOLD_TYPES.includes(String(oo.type)))))) return true;
  }
  if (event.target_table !== 'inventory_lines') return false;
  const holds = (snap: unknown) => snap !== null && typeof snap === 'object' && TOLD_COLUMNS.some((key) => key in (snap as Row));
  if (!holds(event.before) && !holds(event.after)) return false;
  const seq = Number(event.seq);
  // The hides and tells of the campaign that could keep the line (most campaigns have none: no walk of the stacks then).
  const keeping = events.filter(
    (u) =>
      u.campaign_id === event.campaign_id && u.target_table === 'inventory_lines' &&
      ((u.type === 'inventory.untell' && Number(u.seq) > seq && !eventUndone(events, u.id)) ||
        (TELL_TYPES.includes(String(u.type)) && Number(u.seq) < seq &&
          events.some((r) => r.reverts_event_id === u.id && Number(r.seq) > seq && !events.some((rr) => rr.reverts_event_id === r.id)))),
  );
  if (keeping.length === 0) return false;
  const lines = linesAbsorbing(events, event.target_id);
  return keeping.some((u) => lines.has(u.target_id));
}
