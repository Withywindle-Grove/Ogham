// A row's eye after its tap (92-6): it turns at once and waits for its answer in `asked`; taps on one eye go one after
// the other, so the last tap is what stays. No toast: the eye glows once and a second tap undoes it; the log keeps the
// change's Undo. A refusal puts the eye back and says why. Used by the place's book text (PlaceBook.tsx) and a magic
// item's rows (magicEyes.tsx).
import { useRef, useState } from 'react';
import type { CommandResult } from '../core/commands.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useTapGlow } from './tapGlow.ts';

/** The screen's pop-up for a refusal. */
export type Explain = (title: string, why: string, button?: Element | null) => void;

export function useEyeTaps(explain: Explain) {
  const toast = useToast();
  const { glow, glowClass } = useTapGlow();
  const [asked, setAsked] = useState<ReadonlyMap<string, boolean>>(new Map());
  const wanted = useRef(new Map<string, boolean>());

  /** A tap on the eye `key`, which stands at `shown`: `send` shows or hides its row, `sent` hears each answer that did. */
  async function tap(key: string, shown: boolean, send: (show: boolean) => Promise<CommandResult<unknown>>, sent: (show: boolean) => void) {
    const button = tappedButton();
    const want = !(wanted.current.get(key) ?? shown);
    const waiting = wanted.current.has(key);
    wanted.current.set(key, want);
    setAsked((had) => new Map(had).set(key, want));
    if (waiting) return;
    let refused: string | null = null;
    let last: boolean | undefined;
    while (refused === null && wanted.current.get(key) !== last) {
      last = wanted.current.get(key) === true;
      const result = await send(last);
      if (result.ok) sent(last);
      else refused = result.message;
    }
    wanted.current.delete(key);
    setAsked((had) => new Map([...had].filter(([k]) => k !== key)));
    if (refused !== null) return sayFailed(explain, toast, refused, button);
    glow(key);
  }

  return { /** What the eye was last asked, until it is answered. */ asked, tap, glowClass };
}
