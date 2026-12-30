// The stash toast's words (K18e of docs/specs/scene-pack.md, piece F; page 45's FD2, FD2b), read from the log's find
// lines. (The words of the stash's own screen went with it, #1887.)
import { describeEntry, groupEntries, type LogEntry, type LogEvent } from '../core/events.ts';
import { registry } from './services.ts';

/** Whether a log line is part of a find sent to the party stash (K28's reason: `{"find":{"to":null,…}}`). */
function toStash(e: LogEvent): boolean {
  if (e.type !== 'find.give' || e.revertsEventId || !e.reason?.startsWith('{')) return false;
  try {
    const reason: unknown = JSON.parse(e.reason);
    const find = reason && typeof reason === 'object' && 'find' in reason ? reason.find : undefined;
    return !!find && typeof find === 'object' && 'to' in find && find.to === null;
  } catch {
    return false; // Not a find's reason.
  }
}

/**
 * The GM's sends to the party stash among these log lines (K18e), oldest first, each whole (every line of its request
 * read here). A send undone among them is left out (sb4-3: the Undo is the Log's alone). `find.give` is the GM's
 * command only, so a player's "Put in" is never one.
 */
export function stashSends(events: readonly LogEvent[]): LogEntry[] {
  const undone = new Set(events.flatMap((e) => (e.revertsEventId ? [e.revertsEventId] : [])));
  return groupEntries(events.filter((e) => e.type === 'find.give' && !e.revertsEventId))
    .filter((entry) => entry.events.some(toStash) && !entry.events.some((e) => undone.has(e.id)))
    .reverse();
}

/**
 * The stash toast's words (K18e, FD2, FD2b): "Your GM put Lamp oil ×8 in the party stash.", the things as the log's
 * line lists them (each as it appears, a stack with ×N, coin as the log says it, `coinAmount` the setting's coin
 * words), with no place: the log's own sentence, read with no place's or hoard's name to give, through the app's
 * registry (LW4), so it keeps its words once `find.give`'s sentence moves to its module.
 */
export function stashToastWords(send: LogEntry, coinAmount?: (key: string, n: number) => string): string {
  const none = new Map<string, string>();
  return describeEntry(send, { me: '', people: none, characters: none, companies: none, fields: none, packs: none, items: none, places: none, ...(coinAmount ? { coinAmount } : {}) }, registry);
}
