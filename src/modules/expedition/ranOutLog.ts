// What a clock move ran out, for the expedition module's log lines (LW7, #1522; spec log-words-rest, "LW6 to LW11"):
// moved word for word from core's describeEntry, where they sat on LogWords while core's place.moveOn case read them
// (LW6). The clock's lines (clockLog.ts) and Move on's (placeLog.ts) say them after their own words.
import { statusRowName, type LogEntry, type LogEvent, type LogWords } from '../../core/events.ts';

/** The lights the entry's clock move burnt out (not those Keep lit lit again), by name. */
export const burntOut = (entry: LogEntry, { lightName }: LogWords): string[] =>
  entry.events.filter((e) => e.targetTable === 'character_lights' && e.type === 'light.burnOut' && e.after?.out_at != null && e.after?.lit_at == null).map((e) => lightName(e));

/** The statuses whose timers ran out in the entry, by name (M5 step 9). */
export const timerEnds = (entry: LogEntry, { statusName }: LogWords): string[] =>
  entry.events.filter((e) => e.targetTable === 'character_statuses' && e.type === 'status.timerEnd').map((e) => statusName(e));

/** Who rested in the entry ("someone" for a rest not loaded). */
export const restedNames = (entry: LogEntry, { names }: LogWords): string[] =>
  entry.events.filter((e) => e.targetTable === 'character_rests' && e.type === 'rest.taken').map((e) => (typeof e.targetId === 'string' ? names.rests?.get(e.targetId) : undefined) || 'someone');

/**
 * The shared rest flow applied with a Next turn (M5b g6, B5): one record of who rested, who pushed on (with the
 * condition they now carry) and who called it. "Rest called by Wren · rested: everyone". Null for none.
 */
export const restRecord = (entry: LogEntry, { names }: LogWords): string | null => {
  const rows = entry.events.filter((e) => e.targetTable === 'character_rests' && e.type === 'rest.applied');
  if (rows.length === 0) return null;
  const restName = (e: LogEvent) => (typeof e.targetId === 'string' ? names.rests?.get(e.targetId) : undefined) || 'someone';
  const rested = rows.filter((e) => e.after?.rested_at != null).map(restName);
  const pushed = rows.filter((e) => e.after?.rested_at == null);
  const marks = new Map<string, string>();
  for (const e of entry.events.filter((x) => x.targetTable === 'character_statuses' && x.type === 'rest.applied' && x.after?.ended_at == null)) {
    const known = typeof e.targetId === 'string' ? names.statuses?.get(e.targetId) : undefined;
    const actor = typeof e.after?.actor_id === 'string' ? e.after.actor_id : null;
    const who = known?.who || (actor ? (names.characters.get(actor) ?? '') : '');
    const what = (e.before === null && e.after ? statusRowName(e.after) : '') || known?.name || 'the condition';
    const stacks = typeof e.after?.stacks === 'number' ? e.after.stacks : 1;
    if (who) marks.set(who, `${what} ×${stacks}`);
  }
  const caller = rows.map((e) => e.before?.called_by).find((id): id is string => typeof id === 'string');
  const calledBy = caller ? names.characters.get(caller) : undefined;
  const pushedWords = pushed.map((e) => {
    const who = restName(e);
    const mark = marks.get(who);
    return mark ? `${who} (${mark})` : who;
  });
  const restedWords = pushed.length === 0 ? 'everyone' : rested.join(', ') || 'no one';
  // SC-g6-3 (ruled B, 2026-11-03): when the next rest falls due, as the GM's Next turn sent it; lines from before
  // (no next_due) read as they did.
  const due = rows.map((e) => e.after?.next_due).find((d): d is Record<string, unknown> => typeof d === 'object' && d !== null && !Array.isArray(d));
  const dueWords = due && typeof due.unit === 'string' && typeof due.number === 'number' ? `, next rest due ${due.unit} ${due.number}` : '';
  return `Rest${calledBy ? ` called by ${calledBy}` : ''}, rested: ${restedWords}${pushedWords.length > 0 ? `, pushed on: ${pushedWords.join(', ')}` : ''}${dueWords}`;
};

/** " Ran out with the clock: …. Rested: …." after a clock move's line, or "" when nothing ran out. */
export const ranOutWords = (entry: LogEntry, words: LogWords): string => {
  const out = [...burntOut(entry, words), ...timerEnds(entry, words)];
  const rested = restedNames(entry, words);
  const record = restRecord(entry, words);
  return `${out.length > 0 ? ` Ran out with the clock: ${out.join(', ')}.` : ''}${rested.length > 0 ? ` Rested: ${rested.join(', ')}.` : ''}${record ? ` ${record}.` : ''}`;
};
