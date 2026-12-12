// Whether the tab a part is drawn in is shown (SB-5, #883; docs/specs/speed-batch.md): a player's tabs stay drawn once
// drawn, hidden when another shows, so a tab change draws nothing again. Outside a kept tab (every other screen) the
// value is "shown", so nothing changes there.
//   * A Dialog in a hidden tab closes, through its own onClose, as a tab change closed it when the tab was unmounted.
//   * A store hook in a hidden tab does not show its slice: the slice is marked stale and reads when shown again.
//   * The log's version holds in a hidden tab, so its parts do not read on each tick; they read once when shown.
//   * What a part shows of its own that is not a pop-up (an open panel, a typed entry, a note, an error line, a fold)
//     goes back to where it starts when the tab hides (useTabState), as it did when a tab change unmounted the tab.
//   * What a part remembers to decide what it shows (the load tier last seen, the sheet changes last seen) starts again
//     when the tab shows (useTabRef), as it did when a tab change mounted the tab afresh; off the store it is seeded
//     only from a read made for that showing (useTabShowings), never from what the tab kept while hidden.
import { createContext, useContext, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';

/** True unless the part is inside a tab kept drawn while another tab shows. */
export const TabShown = createContext(true);

/** Whether the tab this part is drawn in is shown (true outside a kept tab). */
export function useTabShown(): boolean {
  return useContext(TabShown);
}

/** `value` while the tab is shown; while it is hidden, the value it had as the tab hid. */
export function useHeldWhileHidden<T>(value: T): T {
  const shown = useContext(TabShown);
  // Set only as the tab hides and cleared as it shows (React's way to adjust state to what changed, while rendering):
  // a value that moves while the tab shows draws once, not twice (the review of PR 906).
  const [held, setHeld] = useState<{ value: T } | null>(null);
  if (shown) {
    if (held !== null) setHeld(null);
    return value;
  }
  if (held === null) setHeld({ value });
  return held === null ? value : held.value;
}

/**
 * A part's own state that a person sees and that is not a pop-up (an open panel, a typed entry, a note, an error
 * line, a fold): as useState, and back to `initial` when the tab it is drawn in hides, as when a tab change unmounted
 * the tab (the review of PR 906, finding 1). Outside a kept tab it is useState.
 */
export function useTabState<T>(initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const shown = useContext(TabShown);
  const [state, setState] = useState(initial);
  const [wasShown, setWasShown] = useState(shown);
  if (wasShown !== shown) {
    setWasShown(shown);
    if (!shown) setState(initial);
  }
  return [state, setState];
}

/**
 * How many times the tab this part is drawn in has shown again after hiding (0 outside a kept tab, and on first draw).
 * A part off the store lists it in its read's deps, so it reads again as the tab shows, and notes the count each answer
 * was read for: what it remembers is seeded only from an answer read for this showing, never from the content it kept
 * while hidden (the review of PR 906's second fix round, finding 1).
 */
export function useTabShowings(): number {
  const shown = useContext(TabShown);
  const [showings, setShowings] = useState(0);
  const [wasShown, setWasShown] = useState(shown);
  if (wasShown !== shown) {
    setWasShown(shown);
    if (shown) setShowings(showings + 1);
  }
  return showings;
}

/**
 * A part's own remembered value that decides what it shows (the load tier last seen, the expedition last shown, the
 * sheet changes last seen): as useRef, and a new ref at `initial` each time the tab it is drawn in shows again, as when
 * a tab change mounted the tab afresh (the delta review of PR 906, finding 1). An effect that lists the ref in its deps
 * (as the lint asks) so runs again as the tab shows, changed or not, and reads what it remembers from the start (the
 * review of the first fix round, finding 1). The effect runs before a read for the showing lands: a part that keeps
 * its content while hidden seeds the ref only from that read (useTabShowings). Outside a kept tab it is useRef.
 */
export function useTabRef<T>(initial: T): RefObject<T> {
  const shown = useContext(TabShown);
  const [start] = useState(initial);
  const [ref, setRef] = useState<RefObject<T>>(() => ({ current: start }));
  const [wasShown, setWasShown] = useState(shown);
  if (wasShown !== shown) {
    setWasShown(shown);
    if (shown) setRef({ current: start });
  }
  return ref;
}
