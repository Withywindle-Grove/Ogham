// The button group (la-4; LA2 of docs/specs/look-of-the-app.md; page 79, frame 79-4 G2, approved 2026-12-09): a row
// of action buttons drawn as one group. Its buttons share one height (the tallest), an equal width across the row,
// and the icon beside the word, never over it. A count or a note in the row ("4 of 4 shown") stands outside the
// group. When a button's words don't fit its share of the row, the group becomes a list, one button under another in
// reading order (B19, as the Button row's answers do). The segmented choice (`ButtonRow`) is not a group.
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import './ButtonGroup.css';

/**
 * Whether the group stands as the list: a button whose words overflow it turns the row into the list. Measured after
 * each draw, on a resize and once the webfonts are in. The list goes back to the row only when the group gets wider
 * than where it gave up, or its words change (so the two never flip each other).
 */
function useGroupList(): [RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement>(null);
  const [list, setList] = useState(false);
  // Where the row gave up: its width, its words and whether the webfonts were still loading.
  const gaveUp = useRef<{ width: number; words: string; loading: boolean } | null>(null);
  const measure = useRef(() => {});
  // After every draw (the words may have changed): the measure as this draw sees it, then the measure.
  useLayoutEffect(() => {
    measure.current = () => {
      const el = ref.current;
      if (!el) return;
      const width = el.clientWidth;
      const words = el.textContent ?? '';
      if (list) {
        const at = gaveUp.current;
        if (!at || at.words !== words || width > at.width + 0.5) {
          gaveUp.current = null;
          setList(false);
        }
        return;
      }
      // A word overflows by a whole pixel or more: WebKit rounds the two widths apart by one where a word fits.
      if ([...el.children].some((b) => b.scrollWidth > b.clientWidth + 1)) {
        gaveUp.current = { width, words, loading: typeof document !== 'undefined' && document.fonts?.status === 'loading' };
        setList(true);
      }
    };
    measure.current();
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let open = true;
    // Measured in the next frame: a change of look inside the observer's own call is a loop to the browser.
    let frame = 0;
    const size =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => open && measure.current());
          })
        : null;
    size?.observe(el);
    // A list chosen while a fallback font's wider words were drawn tries the row again once the webfonts are in.
    void (typeof document !== 'undefined' ? document.fonts?.ready : undefined)?.then(() => {
      if (!open) return;
      if (gaveUp.current?.loading) gaveUp.current = { ...gaveUp.current, width: -1 };
      measure.current();
    });
    return () => {
      open = false;
      cancelAnimationFrame(frame);
      size?.disconnect();
    };
  }, []);
  return [ref, list];
}

export function ButtonGroup({ children, note, className }: {
  /** The buttons, as built (`.button-secondary`, its small size, an icon and a word): the group sets only their layout. */
  children: ReactNode;
  /** A count or a note that stands in the row but outside the group (la-4: "4 of 4 shown"), after it. */
  note?: ReactNode;
  className?: string;
}) {
  const [ref, list] = useGroupList();
  const group = (
    <div ref={ref} className={`button-group${list ? ' button-group--list' : ''}${className && !note ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
  if (note === undefined || note === null || note === false) return group;
  return (
    <div className={className ? `button-group-line ${className}` : 'button-group-line'}>
      {group}
      <span className="button-group-line__note">{note}</span>
    </div>
  );
}
