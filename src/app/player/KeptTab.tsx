// A player's tab kept drawn (SB-5, #883; docs/specs/speed-batch.md): after its first draw it stays mounted while the
// campaign is open, hidden when another tab shows, so a tab change shows a drawn tab and draws nothing again.
//   * Hidden, it is the `hidden` attribute: out of the tab order, the reading order and the axe check.
//   * Hidden, it keeps what it drew last: its parts get no new props, so nothing in it draws or reads again. Its
//     parts' own reads wait too (ui/tabShown.ts): the store's slices, the log's version, the Scene's log lines.
//   * A pop-up open in it closes as it hides (Dialog), as it closed when the tab was unmounted.
//   * Hidden, it still draws once when its layout changes (`drawAgainOn`, #1187): the tablet turned while it hid.
import { useState, type ReactNode } from 'react';
import { TabShown, useTabShown } from '../../ui/tabShown.ts';

export function KeptTab({
  shown,
  className = 'player__tab',
  drawAgainOn,
  children,
}: {
  shown: boolean;
  className?: string;
  /**
   * The layout the children were drawn for (the Player tab: wide or not, #1187). Hidden, the tab still takes new
   * children when it changes, so parts that hold another part's slot (a ref) let it go in the same draw that the new
   * layout's slot is made; kept, they would let it go on the tab's return, after the new slot was handed out.
   */
  drawAgainOn?: unknown;
  children: ReactNode;
}) {
  // The children of the last draw while shown, or of the last change of layout (React's way to keep state in step
  // with props while rendering).
  const [kept, setKept] = useState<{ children: ReactNode; layout: unknown }>({ children, layout: drawAgainOn });
  const layoutChanged = !Object.is(kept.layout, drawAgainOn);
  if ((shown && kept.children !== children) || layoutChanged) setKept({ children, layout: drawAgainOn });
  return (
    <TabShown.Provider value={shown}>
      <div className={className} hidden={!shown}>
        {shown || layoutChanged ? children : kept.children}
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
