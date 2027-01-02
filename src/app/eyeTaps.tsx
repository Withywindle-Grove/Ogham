// A row's eye after its tap (92-6): it turns at once and waits for its answer in `asked`; taps on one eye go one after
// the other, so the last tap is what stays. No toast: the eye glows once and a second tap undoes it; the log keeps the
// change's Undo. A refusal puts the eye back and says why. Used by the place's book text (PlaceBook.tsx) and a magic
// item's rows (magicEyes.tsx). `useStoredEyes`: the eyes of one thing for one group, read from the store in one go: the
// rows of a place's book text, and its pictures (placePictures.tsx).
import { useEffect, useRef, useState } from 'react';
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

  /** A tap on the eye `key`, which stands at `shown`: `send` shows or hides its row, `sent` hears each answer that did.
   *  `again`: the tap leaves the eye as it stands, and `send` does what is left of that. */
  async function tap(key: string, shown: boolean, send: (show: boolean) => Promise<CommandResult<unknown>>, sent: (show: boolean) => void, again = false) {
    const button = tappedButton();
    const want = again ? shown : !(wanted.current.get(key) ?? shown);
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

export interface StoredEyes {
  /** The keys whose eye is open, as stored and as last asked; null while no read has succeeded: no eye is drawn (#1962). */
  shown: ReadonlySet<string> | null;
  toggle: (key: string, send: (show: boolean) => Promise<CommandResult<unknown>>, again?: boolean) => void;
  glowClass: (className: string, key: string) => string;
  /** The last read failed; the eyes of the last good one stay. */
  failed: boolean;
  retry: () => void;
}

/** `here`: what the eyes belong to and the group; null: there are none, and nothing is read. Read again when `version` changes. */
export function useStoredEyes({ here, version, load, explain }: { here: string | null; version: number; load: () => Promise<readonly string[] | null>; explain: Explain }): StoredEyes {
  const { asked, tap, glowClass } = useEyeTaps(explain);
  const [tries, setTries] = useState(0);
  const [stored, setStored] = useState<{ here: string; shown: ReadonlySet<string> | null; failed: boolean } | null>(null);
  // An answer read before a tap's own answer would show the eye as it was: only the newest read counts.
  const reads = useRef(0);

  useEffect(() => {
    if (here === null) return;
    const mine = ++reads.current;
    void load().then((found) => {
      if (mine !== reads.current) return;
      setStored((was) => (found ? { here, shown: new Set(found), failed: false } : { here, shown: was?.here === here ? was.shown : null, failed: true }));
    });
    const newest = reads;
    return () => {
      newest.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `here` names all that `load` reads
  }, [here, version, tries]);

  const now = stored?.here === here ? stored : null;
  const askedKey = (key: string) => `${here}|${key}`;
  const shown = now?.shown ? new Set(now.shown) : null;
  for (const [ask, on] of asked) if (shown && ask.startsWith(askedKey(''))) set(shown, ask.slice(askedKey('').length), on);

  function toggle(key: string, send: (show: boolean) => Promise<CommandResult<unknown>>, again = false) {
    void tap(askedKey(key), shown?.has(key) ?? false, send, (on) => {
      // A read under way was asked before this answer.
      reads.current++;
      setStored((was) => {
        if (was?.here !== here || !was.shown) return was;
        const next = new Set(was.shown);
        set(next, key, on);
        return { ...was, shown: next };
      });
    }, again);
  }

  return { shown, toggle, glowClass: (className, key) => glowClass(className, askedKey(key)), failed: now?.failed ?? false, retry: () => setTries((n) => n + 1) };
}

function set(keys: Set<string>, key: string, on: boolean): void {
  if (on) keys.add(key);
  else keys.delete(key);
}
