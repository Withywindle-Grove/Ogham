// A small read kept live for as long as a part shows (scene-build SB19; #1687): the timers' and, for the GM, the votes'.
// It reads when the part opens and when `version` goes up, tries again when no answer comes, and shows this device's own
// taps at once. An older answer never replaces a newer one, and no answer undoes a tap that is still on its way.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CommandResult } from '../core/commands.ts';

export interface LiveRead<T> {
  /** Null until the first answer. */
  value: T | null;
  /** Whether the newest read got no answer. It is tried again by itself. */
  failed: boolean;
  /** Reads now. */
  read: () => void;
  /**
   * Shows `change` at once, sends the command after the taps before it, then reads. Answers why it was refused, or null;
   * once the last tap is answered and was refused, what the taps before it made stands.
   */
  tap: (change: (now: T) => T, send: () => Promise<CommandResult<unknown>>) => Promise<string | null>;
}

/**
 * `load` gives a read's answer, null for none; a new `load` (another campaign) starts over. `hold` makes what is shown
 * from it, with the time by this device's clock and what was shown before.
 */
export function useLiveRead<R, T>({ load, hold, active, version }: { load: () => Promise<R | null>; hold: (answer: R, at: number, last: T | null) => T; active: boolean; version: number }): LiveRead<T> {
  const [state, setState] = useState<{ of: typeof load; value: T | null; failed: boolean }>({ of: load, value: null, failed: false });
  const now = state.of === load ? state : null;
  const value = now?.value ?? null;
  const asked = useRef({ read: 0, again: undefined as ReturnType<typeof setTimeout> | undefined, misses: 0 });
  const taps = useRef({ waiting: 0, before: null as T | null, last: Promise.resolve() as Promise<unknown> });
  const [retry, setRetry] = useState(0);

  const read = useCallback(() => {
    const ask = asked.current;
    clearTimeout(ask.again);
    const mine = (ask.read += 1);
    void load().then((answer) => {
      // The last tap's own answer brings a read of its own.
      if (mine !== ask.read || taps.current.waiting > 0) return;
      if (answer === null) {
        setState((last) => (last.of === load ? { ...last, failed: true } : { of: load, value: null, failed: true }));
        // 2 seconds, then twice as long after each miss, half a minute at the most.
        ask.misses += 1;
        ask.again = setTimeout(() => setRetry((n) => n + 1), Math.min(30_000, 1000 * 2 ** ask.misses));
        return;
      }
      ask.misses = 0;
      const at = Date.now();
      setState((last) => ({ of: load, value: hold(answer, at, last.of === load ? last.value : null), failed: false }));
    });
  }, [load, hold]);

  useEffect(() => {
    if (!active) return;
    const ask = asked.current;
    read();
    return () => {
      // Whatever is on its way is for another screen now.
      ask.read += 1;
      clearTimeout(ask.again);
    };
  }, [active, read, version, retry]);

  const tap = async (change: (now: T) => T, send: () => Promise<CommandResult<unknown>>) => {
    const tapped = taps.current;
    if (tapped.waiting === 0) tapped.before = value;
    tapped.waiting += 1;
    setState((last) => (last.of === load && last.value !== null ? { ...last, value: change(last.value) } : last));
    const sent = tapped.last.then(send);
    tapped.last = sent;
    const answered = await sent;
    tapped.waiting -= 1;
    if (answered.ok && tapped.before !== null) tapped.before = change(tapped.before);
    if (tapped.waiting === 0) {
      const { before } = tapped;
      if (!answered.ok) setState((last) => (last.of === load ? { ...last, value: before } : last));
      read();
    }
    return answered.ok ? null : answered.message;
  };
  return { value, failed: now?.failed ?? false, read, tap };
}
