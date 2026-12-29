// How many of a stack, stepped or typed (pk-5; #2384): the count of the Give sheet's title and of a treasure's own sheet.
// All of it until it is changed; a count that can't be is refused beside the tapped button, with its reason.
import { useState } from 'react';
import { readTake } from '../modules/inventory/stashTake.ts';
import { tappedButton } from '../ui/onScreen.ts';

export interface HowMany {
  /** The words in the box. */
  text: string;
  /** The count, or null while the box holds none that can be. */
  qty: number | null;
  type: (text: string) => void;
  step: (by: 1 | -1) => void;
  /** Runs `go` with a good count, else says why not from the tapped button. */
  withCount: (button: Element | null, go: (count: number) => void) => void;
  /** All of it again. */
  reset: () => void;
}

/** `of`: how many there are now, which may shrink on another device; `startAt`: the count to begin with, else all of it. */
export function useHowMany(of: number, explain: (title: string, why: string, button: Element | null) => void, startAt: number = of): HowMany {
  // Null: all of it, however many that now is. One thing alone has no count to change, so it is always that one.
  const [typed, setTyped] = useState<string | null>(startAt < of ? String(startAt) : null);
  const qty = typed === null || of === 1 ? of : readTake(typed, of);
  const tooMany = /^\d+$/.test((typed ?? '').trim()) && Number(typed) > of;
  const atMost = (button: Element | null) => explain(`${of} at most.`, "That's the whole stack.", button);
  return {
    text: typed ?? String(of),
    qty,
    type: setTyped,
    step: (by) => {
      const next = (qty ?? (tooMany ? of : 0)) + by;
      if (next < 1) return explain('1 at least.', 'To keep them all, close this.', tappedButton());
      if (next > of) return atMost(tappedButton());
      setTyped(String(next));
    },
    withCount: (button, go) => {
      if (qty !== null) return go(qty);
      if (tooMany) return atMost(button);
      explain('Say how many: a whole number, 1 or more.', '', button);
    },
    reset: () => setTyped(null),
  };
}
