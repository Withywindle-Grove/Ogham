// The stand-in's copy of when a log line on a status holds a hidden part (spec docs/specs/shared-scenarios.md, SC-F;
// arch3-1's split of fakeDb.ts, one file per module). Caught by src/testing/scenarios/secretStatus.scenario.ts: the
// stand-in let every player read a line holding a hidden part of a secret condition's status (a show's line, after a
// hide or an Undo of the show), where the real read rule keeps it from players while that part is hidden (review of
// #1062, nit 2). The copies, checked by the function-lineage check (#1546):
// mirrors: private.status_line_hidden from 20261226021541_fix_2157_link_marks_on_lines.sql
// mirrors: private.status_all_shown from 20261211080000_kg2_968_secret_statuses.sql
import { playerLinkText } from './playerLinks.ts';

type Row = Record<string, unknown>;

/** The stand-in's table the test reads: the GM's truth of each status from a secret condition. */
export interface StatusLineTables {
  status_hidden_parts: Row[];
}

const isObject = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);
const textList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
/** jsonb's ->>: null for a key missing or null, else its text. */
const textOf = (value: unknown): string | null => (value === undefined || value === null ? null : typeof value === 'string' ? value : JSON.stringify(value));

/** Names are compared as plain words (#2157). */
const plain = (value: unknown): string | null => { const text = textOf(value); return text === null ? null : playerLinkText(text, []); };

/** private.status_all_shown: every secret part shown (levels: every level of the truth's list). */
export function statusAllShown(parts: string[], shown: string[], levels: unknown): boolean {
  const count = Array.isArray(levels) ? levels.length : 0;
  return parts.every((part) => (part === 'levels' ? Array.from({ length: count }, (_, i) => `level:${i}`).every((l) => shown.includes(l)) : shown.includes(part)));
}

/**
 * private.status_line_hidden, for a reader who is not the GM (the caller asks only then): whether this line on a status
 * holds, in its before or after values, a part hidden from players now: the true name, a secret effect, a secret length,
 * a hidden level's name, or the condition's id while any part is hidden. It reads the GM's table as it is now, so a part
 * shown again makes its lines the players' again.
 */
export function statusLineHidden(tables: StatusLineTables, event: Row): boolean {
  const truth = tables.status_hidden_parts.find((h) => h.id === event.target_id && h.campaign_id === event.campaign_id);
  if (!truth) return false;
  const parts = textList(truth.parts);
  const shown = textList(truth.shown);
  const hidden = (part: string) => parts.includes(part) && !shown.includes(part);
  return [event.before, event.after].filter(isObject).some(
    (snap) =>
      (hidden('name') && plain(truth.name) !== plain(truth.players_name) && plain(snap.name) === plain(truth.name)) ||
      (hidden('notes') && textOf(snap.note) !== null) ||
      (hidden('duration') && ['ends_at', 'total_seconds', 'unit', 'length_figures'].some((key) => textOf(snap[key]) !== null)) ||
      (parts.includes('levels') &&
        Array.isArray(snap.levels) &&
        (snap.levels as unknown[]).some((level, i) => !(isObject(level) && Object.keys(level).length === 0) && !shown.includes(`level:${i}`))) ||
      (textOf(snap.condition_id) !== null && !statusAllShown(parts, shown, truth.levels)),
  );
}
