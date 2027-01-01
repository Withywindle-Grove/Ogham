// The stand-in's copy of who reads a log line (spec docs/specs/shared-scenarios.md, SC-F; arch3-1's split of
// fakeDb.ts, one file per module): the policy "events: read what you may see", newest in
// supabase/migrations/20261222122000_fix_1585_note_follows_line.sql (as in …_kpg_review_secret_fixes.sql, with
// private.status_line_hidden for a line on a status: ./statuses.ts; plus the rule for a note's own lines). The same
// rule answers a select of `events` and a live channel's new line, as Realtime reads the policy. private.event_readable is copied by its audience and its Downtime lines (fm-1, M5 step 6);
// private.gm_only_event is copied in ./hiddenLines.ts (SC-5, #1532: gmOnlyEvent). Caught by src/testing/scenarios/secretStatus.scenario.ts
// and src/testing/scenarios/hiddenLines.scenario.ts. The function copies, checked by the function-lineage check (#1546):
// mirrors: private.event_readable from 20270102002050_town_2683_dawn_and_stayed.sql
// Its Downtime lines (#1589), caught by src/testing/scenarios/downtimeUndo.scenario.ts:
// mirrors: private.downtime_since from 20261225030000_fix_1589_downtime_undo_checks.sql
// mirrors: private.opened_by_downtime from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.note_opened_by_dawn from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.trip_note_told from 20270102002050_town_2683_dawn_and_stayed.sql
// mirrors: private.revealed_by_downtime from 20261225030000_fix_1589_downtime_undo_checks.sql
// A note follows the line it is on when it is read (#1585): that policy and "notes: read what you may see", newest in the
// same migration, caught by src/testing/scenarios/notes.scenario.ts.
// mirrors: private.note_ground from 20261222122000_fix_1585_note_follows_line.sql
// mirrors: private.note_line_readable from 20261222122000_fix_1585_note_follows_line.sql
// A trap's answer is told only to the group that was shown its row (#1668), caught by src/testing/scenarios/trapTold.scenario.ts.
// mirrors: private.trap_revealed from 20261226021618_scene_2070_trap_answer_name.sql
// mirrors: private.trap_row_shown from 20270102001730_town_2244_eyes.sql
// mirrors: private.keep_trap_row from 20261226021618_scene_2070_trap_answer_name.sql
// mirrors: private.trap_answer_name from 20261226021642_scene_2045_no_room_numbers.sql
// A spring's line waits for its row the same way (#1796), by a policy of its own: "events: a sprung trap waits for its row",
// caught by src/testing/scenarios/trapAlert.scenario.ts.
// mirrors: private.trap_line_told from 20261226021607_m12_1796_trap_state.sql
// The lines of a message or a call to adventure taken back (audit row 87, #2032), newest text of the policy in
// supabase/migrations/20261226000810_audit_87_taken_back_lines.sql, caught by src/testing/scenarios/takenBack.scenario.ts:
// mirrors: private.taken_back_line_hidden from 20261226000810_audit_87_taken_back_lines.sql
import { locationNow, wasRightThere } from './bookRowShows.ts';
import { gmOnlyEvent } from './hiddenLines.ts';
import { resultLineUntold } from './townFight.ts';
import { tradeLineHidden } from './townNamesFollow.ts';
import { type ReturnTables, tripTold } from './townReturn.ts';
import { staysBehind } from './townWhere.ts';
import { statusLineHidden, type StatusLineTables } from './statuses.ts';

type Row = Record<string, unknown>;

/** The stand-in's tables the rule reads. */
export interface EventReadTables extends StatusLineTables, Pick<ReturnTables, 'waiting_encounters'> {
  members: Row[];
  events: Row[];
  notes: Row[];
  check_reveals: Row[];
  check_results: Row[];
  /** private.dawn_openings: what a town's dawn opened (#2683). */
  dawn_openings: Row[];
  places: Row[];
  group_places: Row[];
  expeditions: Row[];
  place_pieces: Row[];
  piece_shows: Row[];
  trap_answer_rows: Row[];
  trap_changes: Row[];
  trap_spring_lines: Row[];
  place_row_shows: Row[];
  library_entries: Row[];
  library_entry_secrets: Row[];
  actors: Row[];
  party_group_members: Row[];
  character_settlements: Row[];
  messages: Row[];
  hook_sends: Row[];
  requests: Row[];
  party_xp_lines: Row[];
}

const trim = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** The place a trap's answer is about: its key's visit gives it. */
function trapPlace(tables: Pick<EventReadTables, 'places' | 'group_places'>, campaignId: unknown, key: string): Row | undefined {
  const visit = tables.group_places.find((v) => v.id === key.split(':')[1] && v.campaign_id === campaignId);
  return visit && tables.places.find((p) => p.id === visit.place_id && p.campaign_id === campaignId);
}

/** A trap as the trap card names it: its hazard's name, then the place's map key where it has one. */
const trapTitle = (name: string, place: Row) => (trim(place.pack_key) ? `${name} in ${trim(place.pack_key)}` : name);
/** Whether an answer's name is this trap's: as the trap card names it, or without the number (#2070). */
const isNamed = (answer: unknown, name: string, place: Row) => [name, trapTitle(name, place)].includes(trim(answer));

/**
 * Like private.trap_answer_name (#2070, #2045): the name a trap's answer is recorded under, without the place's number.
 */
export function trapAnswerName(tables: EventReadTables, result: Row): unknown {
  const key = String(result.check_key);
  const place = key.startsWith('trap:') ? trapPlace(tables, result.campaign_id, key) : undefined;
  const kept = place && trim(place.pack_key) !== '' ? ` in ${trim(place.pack_key)}` : null;
  const name = trim(result.name);
  return kept && name.endsWith(kept) && name.length > kept.length ? name.slice(0, -kept.length).trim() : result.name;
}

/**
 * Like private.keep_trap_row (#1668): when a trap's answer is recorded, the `row` its hazard has in the pack now, where
 * the hazard the key counts is the one the answer names.
 */
export function keepTrapRow(tables: EventReadTables, result: Row): void {
  const key = String(result.check_key);
  const place = key.startsWith('trap:') ? trapPlace(tables, result.campaign_id, key) : undefined;
  const data = place && (locationNow(tables, place.pack_id, place.pack_entry_id)?.data as Row | undefined);
  if (!place || !Array.isArray(data?.hazards)) return;
  const nameOf = (hazard: Row) => trim(hazard.name) || trim(hazard.trigger) || trim(hazard.effect);
  const listed = data.hazards.filter((h): h is Row => typeof h === 'object' && h !== null && !Array.isArray(h) && nameOf(h) !== '');
  const hazard = listed.find((_, n) => key.split(':')[2] === `hazard-${n}`);
  if (!hazard || !isNamed(result.name, nameOf(hazard), place) ||!/^[a-z0-9-]+$/.test(trim(hazard.row))) return;
  tables.trap_answer_rows.push({ check_result_id: result.id, campaign_id: result.campaign_id, row_id: trim(hazard.row), created_at: result.created_at });
}

/**
 * Like private.trap_row_shown (#1668), for a member: the row has a show, neither undone nor an earlier group's, to a group
 * they are in now; or, in a town, to everyone (#2244), with a visit of such a group that counts at the place. A character
 * who stayed behind is in no group (#2245).
 */
const trapRowShown = (tables: TrapTables, place: Row, rowId: unknown, userId: string | null) => {
  const groups = tables.actors
    .filter((a) => a.campaign_id === place.campaign_id && a.owner_user_id === userId && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active' && !staysBehind(tables, a.id))
    .map((a) => Number(tables.party_group_members.find((m) => m.actor_id === a.id)?.group_number ?? 1));
  return tables.place_row_shows.some(
    (s) =>
      s.campaign_id === place.campaign_id && s.place_id === place.id && s.row_id === rowId && !s.undone && !s.replaced && !s.stands_only &&
      groups.some((group) => group === Number(s.group_number) || (Number(s.group_number) === 0 && wasRightThere(tables, place, group))),
  );
};

/**
 * Like private.trap_revealed, for a member (#1193, #1668): each answer with that key and name is about a row shown to
 * their group; or, with no row kept, its hazard's piece still stands and has a show that was not undone, on any visit.
 */
function trapRevealed(tables: TrapTables, campaignId: unknown, key: string, trapName: unknown, userId: string | null): boolean {
  const place = trapPlace(tables, campaignId, key);
  if (!place) return false;
  const pieceShown = () =>
    tables.place_pieces.some((p) => {
      const name = trim(p.gm_value);
      return (
        p.place_id === place.id && p.campaign_id === campaignId && p.kind === 'hazard' && !p.undone && name !== '' &&
        isNamed(trapName, name, place) &&
        tables.piece_shows.some((s) => s.piece_id === p.id && s.campaign_id === campaignId && !s.undone)
      );
    });
  const answers = tables.check_results.filter((r) => r.campaign_id === campaignId && r.check_key === key && r.name === trapName);
  return (
    answers.length > 0 &&
    answers.every((r) => {
      const kept = tables.trap_answer_rows.find((k) => k.check_result_id === r.id);
      return kept ? trapRowShown(tables, place, kept.row_id, userId) : pieceShown();
    })
  );
}

type TrapTables = Pick<
  EventReadTables,
  'members' | 'party_xp_lines' | 'places' |'group_places' | 'place_pieces' | 'piece_shows' | 'check_results' | 'waiting_encounters' | 'trap_answer_rows' | 'place_row_shows' | 'actors' | 'party_group_members' | 'character_settlements' | 'expeditions' | 'events' | 'library_entries' | 'library_entry_secrets'
>;

/** Like private.check_result_hidden_trap (#1193): the check result is a trap's answer whose trap is not revealed to this member yet. */
export function hiddenTrap(tables: TrapTables, result: Row | undefined, userId: string | null): boolean {
  const key = String(result?.check_key ?? '');
  return !!result && key.startsWith('trap:') && !trapRevealed(tables, result.campaign_id, key, result.name, userId);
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
export const openedByDowntime = ({ events, dawn_openings }: Pick<EventReadTables, 'events' | 'dawn_openings'>, result: Row): boolean => {
  // What a town's dawn opened stays open too (#2683).
  if (dawn_openings.some((d) => d.check_result_id === result.id)) return true;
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
 * gone into Downtime after it; a line about a trap's answer only once its trap is revealed to this member too (#1193, #1668).
 */
export function revealedEvent(tables: TrapTables & Pick<EventReadTables, 'events' | 'notes' | 'dawn_openings' | 'check_reveals'>, event: Row, userId: string | null): boolean {
  if (event.target_table === 'check_results' && hiddenTrap(tables, tables.check_results.find((r) => r.id === event.target_id), userId)) return false;
  if (resultLineUntold(tables, event, userId)) return false;
  if (event.reveal_at !== 'downtime') return true;
  // A revealed check result's lines (open, in Downtime, or by the GM's hand).
  if (event.target_table === 'check_results' && tables.check_results.some((r) => r.id === event.target_id && r.revealed && !r.undone)) return true;
  return revealedByDowntime(tables, event) || (event.target_table === 'notes' && noteOpenedByDawn(tables, event.target_id));
}

/** Like private.note_opened_by_dawn (#2683): the note stands on a result that a town's dawn opened. */
function noteOpenedByDawn(tables: Pick<EventReadTables, 'events' | 'notes' | 'dawn_openings'>, id: unknown): boolean {
  const ground = noteGround(tables, tables.notes.find((n) => n.id === id)?.annotates_event_id ?? null);
  const line = tables.events.find((e) => e.id === ground && e.target_table === 'check_results');
  return !!line && tables.dawn_openings.some((d) => d.check_result_id === line.target_id);
}

/** Like private.trip_told and private.trip_note_told (#2683): a group's line, or a note on one, that one who stayed has heard of since. */
function toldSince(tables: EventReadTables, line: Row, userId: string | null): boolean {
  if (line.audience !== 'group') return false;
  if (line.target_table !== 'notes' && 'target_table' in line) return tripTold(tables, line, userId);
  const note = 'target_table' in line ? tables.notes.find((n) => n.id === line.target_id) : line;
  const ground = tables.events.find((e) => e.id === noteGround(tables, note?.annotates_event_id ?? null));
  // By when the note was last written, or by its own line in the log.
  const written = 'target_table' in line ? Number(line.seq) : Math.max(-1, ...tables.events.filter((e) => e.target_id === note?.id).map((e) => Number(e.seq)));
  return !!ground && tripTold(tables, ground, userId, written);
}

/** Like private.trap_line_told (#1796): a spring's line is the GM's, and the players' of a group that was shown the trap's row. */
function trapLineTold(tables: EventReadTables, event: Row, userId: string | null): boolean {
  if (tables.members.some((m) => m.campaign_id === event.campaign_id && m.user_id === userId && m.base_role === 'gm')) return true;
  const line = tables.trap_spring_lines.find((l) => l.id === event.target_id && l.campaign_id === event.campaign_id);
  const change = line && tables.trap_changes.find((c) => c.id === line.change_id);
  const place = change && tables.places.find((p) => p.id === change.place_id);
  return !!place && trapRowShown(tables, place, change.row_id, userId);
}

/**
 * Whether this person reads the log line: the GM every line of the campaign; a member a revealed line for everyone,
 * for them as its owner, or for a group they were in, unless it is a line the GM keeps (private.gm_only_event) or a
 * line on a status that holds a part hidden from players now (private.status_line_hidden), or on a message or a call
 * to adventure that was taken back (private.taken_back_line_hidden). A note's own line also needs
 * the line the note is on to be read, the GM's read included.
 */
export function eventReadable(tables: EventReadTables, event: Row, userId: string | null): boolean {
  if (event.target_table === 'trap_spring_lines' && !trapLineTold(tables, event, userId)) return false;
  if (event.target_table === 'notes' && !noteLineReadable(tables, event.id, userId)) return false;
  return tables.members.some(
    (m) =>
      m.campaign_id === event.campaign_id &&
      m.user_id === userId &&
      (m.base_role === 'gm' ||
        (revealedEvent(tables, event, userId) &&
          (event.audience === 'all' || (event.audience === 'owner' && event.owner_user_id === userId) || inGroupThen(event, userId) || toldSince(tables, event, userId)) &&
          !gmOnlyEvent(tables.events, event) &&
          !tradeLineHidden(tables, event) &&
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
          ((!line || revealedEvent(tables, line, userId)) &&
            (note.audience === 'all' || (note.audience === 'owner' && note.owner_user_id === userId) || inGroupThen(note, userId) || toldSince(tables, note, userId)))),
    ) && noteLineReadable(tables, note.annotates_event_id, userId)
  );
}
