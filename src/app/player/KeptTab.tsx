// A player's tab kept drawn (SB-5, #883; docs/specs/speed-batch.md): after its first draw it stays mounted while the
// campaign is open, hidden when another tab shows, so a tab change shows a drawn tab and draws nothing again.
//   * Hidden, it is the `hidden` attribute: out of the tab order, the reading order and the axe check.
//   * Hidden, it keeps what it drew last: its parts get no new props, so nothing in it draws or reads again. Its
//     parts' own reads wait too (ui/tabShown.ts): the store's slices, the log's version.
//   * A pop-up open in it closes as it hides (Dialog), as it closed when the tab was unmounted.
//   * Hidden, it lets its kept draw go when its layout changes (`drawAgainOn`, #1187): the tablet turned while it
//     hid. It draws afresh when it shows.
//   * A fault while it draws stays in it (TabGuard, #2694): an error line, and the other tabs work. Shown again, it draws afresh.
import { useState, type ReactNode } from 'react';
import { TabShown, useTabShown } from '../../ui/tabShown.ts';
import { TabGuard } from '../TabGuard.tsx';

export function KeptTab({
  shown,
  className = 'player__tab',
  drawAgainOn,
  header,
  children,
}: {
  shown: boolean;
  className?: string;
  /**
   * The layout the children were drawn for (the Player tab: wide or not, #1187). When it changes while the tab is
   * hidden, the tab lets its kept draw go (draws nothing) and draws afresh when it shows. Its parts hold other parts'
   * slots (refs): let go in the turn's own draw, they go before the new layout's slots are handed out; kept, they
   * would let go on the tab's return and take the new slots with them. Nothing in it draws or reads while hidden.
   */
  drawAgainOn?: string | number | boolean;
  /** The top row's words for this tab while it is broken (TabGuard). */
  header?: ReactNode;
  children: ReactNode;
}) {
  // The children of the last draw while shown (React's way to keep state in step with props while rendering), and
  // the layout they were drawn for.
  const [kept, setKept] = useState<{ children: ReactNode; layout: typeof drawAgainOn }>({ children, layout: drawAgainOn });
  const layoutChanged = !Object.is(kept.layout, drawAgainOn);
  if (shown && (kept.children !== children || layoutChanged)) setKept({ children, layout: drawAgainOn });
  else if (!shown && layoutChanged) setKept({ children: null, layout: drawAgainOn });
  return (
    <TabShown.Provider value={shown}>
      <div className={className} hidden={!shown}>
        <TabGuard header={header} shown={shown}>{shown ? children : kept.children}</TabGuard>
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
