// A tap shown at once, as a screen shows it (perf P7b, #730; docs/specs/performance-store.md, Taps shown at once and
// The states; rulings pst-1, pst-2, pst-5, pst-8, pst-9 of docs/design/rulings/perf-states-a-2026-12-06.md; page 71,
// frames A1 to A4, B1, D4, P1, P2). The store shows the tap's change at once and the queue tells how it went
// (src/core/commandQueue.ts); here are the words of a tap that went back, the toast that turns when it does, and each
// value's state (waiting after a second, or just gone back) for the waiting tag and the fade.
import { createContext, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { lastWentBack, NO_ANSWER, waitingSince, watchTaps } from '../core/commandQueue.ts';
import { RETIRED, type CommandResult } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { useToastSwap, type ToastRequest } from '../ui/ToastHost.tsx';

/** The refusals' words, one sentence per kind (P7b ⚑ 1, ruled C); "retired", as the rest of the app says (P7b ⚑ 2, A). */
export const STALE_WORDS = 'Someone changed this first.';
export const NOT_ALLOWED_WORDS = "You can't change this now.";
export const RETIRED_WORDS = 'This campaign is retired.';
/** Any other failure: none of the three kinds, and not "no answer" (P7b ⚑ 3, A). */
export const NOT_SAVED_WORDS = 'Not saved. Try again.';

/** How long a value waits before its dashed tag shows (pst-2, ⚑ 12 of sitting B). */
export const WAITING_AFTER = 1000;

/**
 * Where taps are shown at once (the player's own Pack on the campaign store): the database and campaign their values'
 * states are read from. Null elsewhere (the GM, the GM's view as a player): there a tap waits for its answer, as before.
 */
export const AtOnce = createContext<{ db: Db; campaignId: string } | null>(null);

/**
 * The words of a tap that went back or was refused (pst-1, pst-9; P7b ⚑ 1 to ⚑ 4): the no-answer sentence; a campaign
 * that is retired; no right; someone changed it first, with the value now where the screen knows it ("Someone changed
 * this first. It's 8 herons now.", a spend refused as short too, ⚑ 1); any other failure, "Not saved. Try again." The
 * one place for these sentences: the callers that wait for the answer use it on a refusal too (⚑ 4).
 */
export function wentBackWords(result: { reason?: string; message: string }, now: string | null = null): string {
  if (result.message === NO_ANSWER) return NO_ANSWER;
  if (result.message === RETIRED) return RETIRED_WORDS;
  if (result.reason === 'not-allowed') return NOT_ALLOWED_WORDS;
  if (result.reason === 'stale') return now ? `${STALE_WORDS} It's ${now} now.` : STALE_WORDS;
  return NOT_SAVED_WORDS;
}

/** A command's result with a failure in `wentBackWords`'s sentences, for a caller that waits for the answer (⚑ 4). */
export function inRefusalWords<T>(result: CommandResult<T>): CommandResult<T> {
  return result.ok ? result : { ...result, message: wentBackWords(result) };
}

/** Did the tap made at `at` go back silently on any of its values (pst-5: on something taken away)? */
export function wentBackSilently(db: Db, campaignId: string, keys: readonly string[], at: number): boolean {
  return keys.some((key) => {
    const went = lastWentBack(db, campaignId, key);
    return went !== null && went.silent && went.at >= at;
  });
}

/** What `useTapToast` needs to know of a tap: its campaign's queue and the values it changes. */
export interface TapOf {
  db: Db;
  campaignId: string;
  keys: readonly string[];
  /**
   * The toast's Undo runs at the tap of it, though the tap still waits (story 31; review S14): for an Undo that shows at
   * once itself (DC1's `showUndo`) and waits for the queue, so a tap that went back still reaches no earlier change.
   */
  undoAtOnce?: boolean;
}

/**
 * Shows a tap's toast now, before its answer (pa-4); refused or unanswered, the toast turns into the error toast in its
 * place, or a fresh one if it has gone (pst-1, pst-9), with no Undo and no Try again; a tap on something taken away
 * goes back with no toast (pst-5). The toast's Undo waits for the tap's answer and does nothing if the tap went back,
 * so it never reaches an earlier change (`undoAtOnce`: the Undo shows at once and waits itself). Gives back the tap's result. `now`: the value now, for a stale refusal.
 */
export function useTapToast() {
  const swap = useToastSwap();
  return useCallback(
    <T,>(tap: Promise<CommandResult<T>>, toast: ToastRequest, of: TapOf, now?: (result: { reason: string; message: string }) => { reason: string; now: string | null }): Promise<CommandResult<T>> => {
      const at = Date.now();
      const undo = toast.onUndo;
      const id = swap.show({ ...toast, ...(undo ? { onUndo: of.undoAtOnce ? undo : () => void tap.then((result) => result.ok && undo()) } : {}) });
      return tap.then((result) => {
        if (result.ok || wentBackSilently(of.db, of.campaignId, of.keys, at)) return result;
        const kind = now?.(result) ?? { reason: result.reason, now: null };
        swap.turn(id, { text: wentBackWords({ reason: kind.reason, message: result.message }, kind.now), error: true });
        return result;
      });
    },
    [swap],
  );
}

const noTaps = () => () => undefined;

/**
 * A value's tap state, by the keys it shows (`coin:<character>`, `line:<line>`, `carrier:<carrier>`): `waiting` once a
 * tap on any of them has waited a second (pst-2's tag), and `returnedAt`, when one last went back after a refusal or
 * no answer, not silently (pst-8's fade; 0: none). With `db` null, neither.
 */
export function useTapState(db: Db | null, campaignId: string, keys: readonly string[]): { waiting: boolean; returnedAt: number } {
  const list = keys.join('\n');
  const subscribe = useCallback((told: () => void) => (db ? watchTaps(db, campaignId, told) : () => undefined), [db, campaignId]);
  const snapshot = useCallback(() => {
    if (!db || list === '') return '|0';
    const named = list.split('\n');
    const since = Math.min(...named.map((key) => waitingSince(db, campaignId, key) ?? Infinity));
    const back = Math.max(0, ...named.map((key) => lastWentBack(db, campaignId, key)).map((went) => (went && !went.silent ? went.at : 0)));
    return `${Number.isFinite(since) ? since : ''}|${back}`;
  }, [db, campaignId, list]);
  const state = useSyncExternalStore(db ? subscribe : noTaps, snapshot, snapshot);
  const [sinceText, backText] = state.split('|');
  const since = sinceText ? Number(sinceText) : null;
  const late = useLate(since);
  // A part drawn after the value went back does not fade (`ValueReturn` keeps the time it was drawn with).
  return { waiting: since !== null && late === since, returnedAt: Number(backText) };
}

/** The waiting time `since` once its second has passed (else null): a timer, so the tag shows without another tap. */
function useLate(since: number | null): number | null {
  const [late, setLate] = useState<number | null>(null);
  useEffect(() => {
    if (since === null) return;
    const timer = setTimeout(() => setLate(since), Math.max(0, since + WAITING_AFTER - Date.now()));
    return () => clearTimeout(timer);
  }, [since]);
  return late;
}
