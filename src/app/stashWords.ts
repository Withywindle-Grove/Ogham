// The party stash's own screen in words (K11; pk-4; mockup pack/08, frames PK1, PK4, PK9b, approved 2026-11-14): the
// Pack's "Party stash" row, the three facts, who put each thing in and when, and the stash's recent lines. Words only,
// read from the stash's history (`stashHistory.ts`, K14), so the screen and its tests say the same. And the stash
// toast's words (K18e of docs/specs/scene-pack.md, piece F; page 45's FD2, FD2b), read from the log's find lines.
import { describeEntry, groupEntries, type LogEntry, type LogEvent } from '../core/events.ts';
import { registry } from './services.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { countWords, stackable } from '../modules/inventory/packView.ts';
import { DIVIDE, whenWords, type StashMove } from '../modules/inventory/stashHistory.ts';

const capital = (text: string) => (text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : text);

/** "1 thing", "7 things": the stash's count on the Pack's row and in its first fact. */
export const thingCount = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`;

/** A thing and how many, as the facts read it: "Silver ewer", "Torches ×2" (the pack's own plural where it has one). */
export function thingWords(line: Pick<InventoryLine, 'name' | 'details'>, qty: number): string {
  return capital(countWords(line, Math.max(1, qty)));
}

/** A fact's who and when: "Tam, today."; "Day 2." when the log can't say whose hands it was in. */
function whoWhen(who: string | null, move: StashMove): string {
  const when = whenWords(move.when);
  return who ? `${who}, ${when}.` : `${capital(when)}.`;
}

/** The last thing in, or out: "Silver ewer. Tam, today." (frame PK4). */
export function factWords(thing: string, who: string | null, move: StashMove): string {
  return `${thing}. ${whoWhen(who, move)}`;
}

/**
 * Under a stash row's name, who put it in and when: "Tam put it in, today."; "Ash put them in, day 2." for a stack of
 * more than one; "Your GM put it in, today." Without a name to give, "Put in today." (not drawn: the PR's ⚑).
 */
export function putInWords(line: InventoryLine, who: string | null, move: StashMove): string {
  const them = stackable(line) && line.qty > 1 ? 'them' : 'it';
  const when = whenWords(move.when);
  return who ? `${who} put ${them} in, ${when}.` : `Put in ${when}.`;
}

/**
 * One of the stash's recent lines (frame PK4, PK9b): "Tam put in Silver ewer.", "Ash took Torches ×2.", "Sam divided the
 * stash." (one line a division, #1437; the screen keeps one a request). A thing that
 * left play from the stash (dropped, used up) has no line here: the log says how it went. "Someone" where the log
 * can't say who (as the log's own lines).
 */
export function recentWords(move: StashMove, who: string | null, thing: string): string | null {
  if (move.leftPlay) return null;
  // A division reads as one division, not a take by each who got a thing (#1437): "Sam divided the stash."
  if (move.type === DIVIDE) return `${who ?? 'Someone'} divided the stash.`;
  return `${who ?? 'Someone'} ${move.direction === 'in' ? 'put in' : 'took'} ${thing}.`;
}

/** When a recent line happened, under it: "Today", "Day 2", "6 Nov". */
export const recentWhen = (move: StashMove) => capital(whenWords(move.when));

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
