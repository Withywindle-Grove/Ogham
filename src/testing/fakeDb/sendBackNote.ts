// The stand-in's copy of who a sent-back character's note is for (#1591; arch3-1's split of fakeDb.ts, one file per
// module): its player and the GM, never another player, in the character's row or in a log line for everyone. Proved the
// same on both databases by src/testing/scenarios/sendBackNote.scenario.ts. The copies, checked by the function-lineage
// check (#1546):
// mirrors: private.clear_send_back_note from 20270102001640_fix_allowed_coin_without_number.sql
// mirrors: private.log_change from 20261225040000_fix_1591_send_back_note.sql
import { ALLOWED_PREFIX } from '../../modules/characters/characterLog.ts';

type Row = Record<string, unknown>;

const noteOf = (row: Row | null) => String(row?.review_note ?? '');

/** private.clear_send_back_note: a character that becomes approved in this write loses the note and the ticks; the approval's own words stay, without the number of a starting coin it allowed. */
export function clearSendBackNote(before: Row, row: Row): void {
  if (row.approval !== 'approved' || before.approval === 'approved') return;
  if (noteOf(row) !== '' && (noteOf(row) === noteOf(before) || !noteOf(row).startsWith(ALLOWED_PREFIX))) row.review_note = '';
  if (noteOf(row) !== '') row.review_note = noteOf(row).replace(/(^Allowed: |, | and )Starting coin [0-9]+(?=, | and |$)/g, '$1Starting coin');
  if (Array.isArray(row.review_sections) && row.review_sections.length > 0) row.review_sections = [];
}

/**
 * The part of private.log_change for a character's line that is everyone's: what it keeps of `before` and `after`
 * (`was` and `now` are the whole rows), without the note and the ticks. Null when only those changed: no line is written.
 */
export function withoutSendBackNote(was: Row | null, now: Row | null, before: Row | null, after: Row | null): { before: Row | null; after: Row | null } | null {
  const holdsNote = (row: Row | null, kept: Row | null) => noteOf(kept) !== '' && !(row?.approval === 'approved' && noteOf(row).startsWith(ALLOWED_PREFIX));
  const left = { before: before && { ...before }, after: after && { ...after } };
  if (left.before && holdsNote(was, left.before)) left.before.review_note = '';
  if (!was || !now || !left.before || !left.after) {
    if (left.after && holdsNote(now, left.after)) left.after.review_note = '';
    for (const side of [left.before, left.after]) if (side && 'review_sections' in side) side.review_sections = [];
    return left;
  }
  // A change leaves the key out: Undo compares what the line says it wrote with the row, which does hold the note.
  if (holdsNote(now, left.after)) delete left.after.review_note;
  if (left.before.review_note === '' && noteOf(left.after) === '') {
    delete left.before.review_note;
    delete left.after.review_note;
  }
  delete left.before.review_sections;
  delete left.after.review_sections;
  return Object.keys(left.before).length === 0 ? null : left;
}
