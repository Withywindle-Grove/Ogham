// What a tap in a service's pop-ups does with its command (#2264, #2265; docs/specs/town.md, TWN9): one at a time, so a
// double tap pays once; nothing is sent offline; what was done is a toast with Undo, and a refusal says why at the button.
import { useRef, useState } from 'react';
import type { CommandResult, CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import type { Explain } from './eyeTaps.tsx';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { useOneAtATime } from './useOneAtATime.ts';

/** Two taps on one button this close (ms) are one, also when the first is answered in between (as Add item's). */
const DOUBLE_TAP = 400;

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

type Sent<T> = CommandResult<T> & { target?: ChangeTarget | null };

export interface ServiceActs {
  /** The key of the tap that waits for its answer; null for none. */
  busy: string | null;
  /**
   * Sends the tap `key` unless another one waits. `done` hears its answer with the tapped button, and gives the toast's
   * words, or null for none (an answer that changed nothing). `offline`: this tap's own words with no connection.
   */
  act: <T>(key: string, type: string, send: () => Promise<Sent<T>>, done: (value: T, button: Element | null) => string | null, offline?: string) => Promise<void>;
}

/** `offline`: what a tap says with no connection ("You're offline. Pay when you're back."). */
export function useServiceActs({ db, user, campaignId, explain, offline, onRefused }: { db: Db; user: CurrentUser; campaignId: string; explain: Explain; offline: string; onRefused?: () => void }): ServiceActs {
  const toast = useToast();
  const once = useOneAtATime();
  const [busy, setBusy] = useState<string | null>(null);
  const last = useRef<{ key: string; at: number } | null>(null);

  async function act<T>(key: string, type: string, send: () => Promise<Sent<T>>, done: (value: T, button: Element | null) => string | null, offlineHere = offline) {
    const button = tappedButton();
    if (isOffline()) return explain(offlineHere, '', button);
    const at = performance.now();
    if (last.current?.key === key && at - last.current.at < DOUBLE_TAP) return;
    last.current = { key, at };
    await once(async () => {
      setBusy(key);
      const result = await send();
      setBusy(null);
      if (!result.ok) {
        sayFailed(explain, toast, result.message, button);
        // What stood on the screen may be old: it is read again.
        onRefused?.();
        return;
      }
      const said = done(result.value, button);
      if (said === null) return;
      const on = answeredRow(result);
      const undo = () =>
        void undoAnswered((row) => undoLatest(registry, db, user, campaignId, type, row), on).then((undone) => {
          const why = whyNotUndone(undone);
          if (why) toast({ text: why, error: true });
        });
      // A line that is free moved no coin: there is nothing to undo.
      toast({ text: said, ...(on ? { onUndo: undo } : {}) });
    });
  }
  return { busy, act };
}
