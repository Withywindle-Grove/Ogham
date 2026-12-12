// A player's tab kept drawn (SB-5, #883; docs/specs/speed-batch.md): after its first draw it stays mounted while the
// campaign is open, hidden when another tab shows, so a tab change shows a drawn tab and draws nothing again.
//   * Hidden, it is the `hidden` attribute: out of the tab order, the reading order and the axe check.
//   * Hidden, it keeps what it drew last: its parts get no new props, so nothing in it draws or reads again. Its
//     parts' own reads wait too (ui/tabShown.ts): the store's slices, the log's version, the Scene's log lines.
//   * A pop-up open in it closes as it hides (Dialog), as it closed when the tab was unmounted.
import { useState, type ReactNode } from 'react';
import { TabShown, useTabShown } from '../../ui/tabShown.ts';

export function KeptTab({ shown, className = 'player__tab', children }: { shown: boolean; className?: string; children: ReactNode }) {
  // The children of the last draw while shown (React's way to keep state in step with props while rendering).
  const [kept, setKept] = useState<ReactNode>(children);
  if (shown && kept !== children) setKept(children);
  return (
    <TabShown.Provider value={shown}>
      <div className={className} hidden={!shown}>
        {shown ? children : kept}
      </div>
    </TabShown.Provider>
  );
}

/**
 * What one tab at a time may hold (the find card, one node with one box to anchor): drawn only in the shown tab, so a
 * hidden tab never keeps a second copy of it.
 */
export function ShownOnly({ children }: { children: ReactNode }) {
  return useTabShown() ? children : null;
}
