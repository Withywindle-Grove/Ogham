// Whether the tab a part is drawn in is shown (SB-5, #883; docs/specs/speed-batch.md): a player's tabs stay drawn once
// drawn, hidden when another shows, so a tab change draws nothing again. Outside a kept tab (every other screen) the
// value is "shown", so nothing changes there.
//   * A Dialog in a hidden tab closes, through its own onClose, as a tab change closed it when the tab was unmounted.
//   * A store hook in a hidden tab does not show its slice: the slice is marked stale and reads when shown again.
//   * The log's version holds in a hidden tab, so its parts do not read on each tick; they read once when shown.
import { createContext, useContext, useState } from 'react';

/** True unless the part is inside a tab kept drawn while another tab shows. */
export const TabShown = createContext(true);

/** Whether the tab this part is drawn in is shown (true outside a kept tab). */
export function useTabShown(): boolean {
  return useContext(TabShown);
}

/** `value` while the tab is shown; while it is hidden, the value it had when it was last shown. */
export function useHeldWhileHidden<T>(value: T): T {
  const shown = useContext(TabShown);
  const [held, setHeld] = useState(value);
  // Kept while rendering (React's way to adjust state to what changed): the hidden tab keeps the last shown value.
  if (shown && !Object.is(held, value)) setHeld(value);
  return shown ? value : held;
}
