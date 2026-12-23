// The stand-in's copy of who a sent-back character's note is for (#1591; arch3-1's split of fakeDb.ts, one file per
// module): its player and the GM, never another player, in the character's row or in a log line for everyone. Proved the
// same on both databases by src/testing/scenarios/sendBackNote.scenario.ts. The copies, checked by the function-lineage
// check (#1546):
// mirrors: private.clear_send_back_note from 20261225040000_fix_1591_send_back_note.sql
// mirrors: private.log_change from 20261225040000_fix_1591_send_back_note.sql
import { ALLOWED_PREFIX } from '../../modules/characters/characterLog.ts';

type Row = Record<string, unknown>;

const noteOf = (row: Row | null) => String(row?.review_note ?? '');

/** private.clear_send_back_note: a character that becomes approved in this write loses the note; the approval's own words stay. */
export function clearSendBackNote(before: Row, row: Row): void {
  if (row.approval !== 'approved' || before.approval === 'approved' || noteOf(row) === '') return;
  if (noteOf(row) === noteOf(before) || !noteOf(row).startsWith(ALLOWED_PREFIX)) row.review_note = '';
}

/**
 * The part of private.log_change for a character's line that is everyone's: what it keeps of `before` and `after`
 * (`was` and `now` are the whole rows), without the note. Null when only the note changed: no line is written.
 */
export function withoutSendBackNote(was: Row | null, now: Row | null, before: Row | null, after: Row | null): { before: Row | null; after: Row | null } | null {
  const holdsNote = (row: Row | null, kept: Row | null) => noteOf(kept) !== '' && !(row?.approval === 'approved' && noteOf(row).startsWith(ALLOWED_PREFIX));
  const change = !!was && !!now;
  const left = { before: before && { ...before }, after: after && { ...after } };
  if (left.before && holdsNote(was, left.before)) left.before.review_note = '';
  if (left.after && holdsNote(now, left.after)) {
    // A change leaves the key out: Undo compares what the line says it wrote with the row, which does hold the note.
    if (change) delete left.after.review_note;
    else left.after.review_note = '';
  }
  if (change && left.before && left.after && left.before.review_note === '' && noteOf(left.after) === '') {
    delete left.before.review_note;
    delete left.after.review_note;
    if (Object.keys(left.before).length === 0) return null;
  }
  return left;
}
