// The log lines of the GM's reminders and check results (LW6, #1521; spec log-words-rest, "LW6 to LW11"): moved word
// for word from core's describeEntry (check.record's earlier, review of #973 nit 1). Each command in reminderPlay.ts
// names its sentence here on its definition (`describe`). Apart from clockLog.ts, as a trap's check reads traps.ts,
// whose imports reach the commands clockLog.ts words.
import type { LogEntry, LogSentence } from '../../core/events.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { TRAP_KEY } from './traps.ts';

/** The entry's main change's values after it (an empty object for none). */
const afterOf = (entry: LogEntry) => entry.main.after ?? {};

// The GM's reminders and check results (M5 step 6). A check's line reaches players at the next Downtime.
export const addReminderSentence: LogSentence = (entry, { by }) => {
  const made = entry.events.find((e) => e.targetTable === 'reminders' && e.before === null)?.after ?? afterOf(entry);
  return by(`made a reminder: ${String(made.label ?? '')}`.trim());
};
export const editReminderSentence: LogSentence = (entry, { by }) => {
  // A change logs only what changed, so the reminder's words show when they're what changed.
  const after = afterOf(entry);
  const label = String(after.label ?? '');
  const which = label ? `the reminder ${label}` : 'a reminder';
  if (after.active === false) return by(`stopped ${which}`);
  if (after.active === true) return by(`started ${which} again`);
  return by(`changed ${which}`);
};
// A check recorded (cs-42; moved from core's describeEntry, review of #973 nit 1): the check's name and Hit or Miss; a
// trap's answer on entering (DT5, #951), keyed TRAP_KEY, is said as the card says it.
export const recordCheckSentence: LogSentence = (entry, { by }) => {
  const made = entry.events.find((e) => e.targetTable === 'check_results' && e.before === null)?.after ?? entry.main.after ?? {};
  if (String(made.check_key ?? '').startsWith(TRAP_KEY)) return by(`recorded ${String(made.name ?? 'a trap')}: ${made.outcome === 'hit' ? 'sprung' : 'not sprung'}`);
  return by(`recorded ${String(made.name ?? 'a check')}: ${made.outcome === 'hit' ? 'a hit' : 'a miss'}`);
};
/** A check made in the entry: its name and Hit or Miss, "again" or "now". */
const checkedSentence =
  (when: 'again' | 'now'): LogSentence =>
  (entry, { by }) => {
    const made = entry.events.find((e) => e.targetTable === 'check_results' && e.before === null)?.after ?? afterOf(entry);
    return by(`checked ${String(made.name ?? 'a check')} ${when}: ${made.outcome === 'hit' ? 'a hit' : 'a miss'}`);
  };
export const checkAgainSentence = checkedSentence('again');
// Check now (DG3): an ad-hoc check, outside the schedule.
export const checkNowSentence = checkedSentence('now');
export const revealCheckSentence: LogSentence = (_entry, { by }) => by('showed the players a check result');
// Words shown for a hit (sf-7a, sf-20). Both lines carry the words. The GM's own line, which only the GM's log holds,
// names the hit too, and the row as it was (the row names its table); the players' line carries the words they were
// shown and nothing of the check, and keeps them after a take-back. Words kept by Francis, 2026-11-26.
export const showWordsSentence: LogSentence = (entry, { by }) => {
  const lines = entry.events.map((e) => e.after).filter((after) => typeof after?.words === 'string');
  const line = lines.find((after) => after?.check_result_id !== undefined) ?? lines[0];
  if (!line) return by('showed the players some words');
  const row = typeof line.row === 'string' && line.row.trim() ? ` (${line.row.trim()})` : '';
  return by(`showed the players “${String(line.words)}”${row}`);
};
export const takeBackWordsSentence: LogSentence = (entry, { by }) => {
  const gmLine = entry.events.find((e) => typeof e.after?.words === 'string')?.after;
  return gmLine ? by(`took back what the players were shown: “${String(gmLine.words)}”`) : by('took back what the players were shown');
};
export const checkRollSentence: LogSentence = (entry, { by }) => {
  const after = afterOf(entry);
  return after.row_text ? by(`rolled ${String(after.roll ?? '')} for a hit: ${plainLinks(String(after.row_text))}`) : by('changed what a hit rolled');
};
