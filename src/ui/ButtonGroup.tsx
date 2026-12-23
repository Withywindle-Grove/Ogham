// The button group (la-4; LA2 of docs/specs/look-of-the-app.md; page 79, frame 79-4 G2, approved 2026-12-09): a row
// of action buttons drawn as one group. Its buttons share one height (the tallest), an equal width across the row,
// and the icon beside the word, never over it. A count or a note in the row ("4 of 4 shown") stands outside the
// group. When a button's words don't fit its share of the row, the group becomes a list, one button under another in
// reading order (B19, as the Button row's answers do). The segmented choice (`ButtonRow`) is not a group. Its J2
// variant, the track (pt-38), draws a choice: the buttons on a tinted track, the chosen one raised.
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

export function ButtonGroup({ children, note, className, variant, several, rowsOfThree, evenRows }: {
  /** The buttons, as built (`.button-secondary`, its small size, an icon and a word): the group sets only their layout. */
  children: ReactNode;
  /** A count or a note that stands in the row but outside the group (la-4: "4 of 4 shown"), after it. */
  note?: ReactNode;
  className?: string;
  /**
   * `track` is J2 (pt-38; page 85, 85-J): a choice drawn as a tinted track, the chosen button (`aria-pressed="true"`)
   * raised out of it, its words in the accent. `tabs` is the track as a sheet's own first row (page 97, 97-G68, #1742):
   * round ends, the chosen one filled in the accent. Without it the group keeps la-4's look.
   */
  variant?: 'track' | 'tabs';
  /** A track where several can be chosen: each chosen button takes a ✓ after its words (pt-38). */
  several?: boolean;
  /**
   * Variant "Rows of three" (85-B1, 85-B2: an item's leaving row; its Move to is radio rows since ff-7): three equal
   * columns, the buttons running on to the next row, so six stand as two rows. A word that does not fit its third still turns the
   * group into the list (B19).
   */
  rowsOfThree?: boolean;
  /**
   * Variant "Even rows" (#1133 rule 3, a pop-up's foot): as the list, every row stands as tall as the tallest button,
   * so an accent, a plain button and a small one stay one height one under another, as they are side by side.
   */
  evenRows?: boolean;
}) {
  const [ref, list] = useGroupList();
  const track = variant ? ` button-group--track${variant === 'tabs' ? ' button-group--tabs' : ''}${several ? ' button-group--several' : ''}` : '';
  const group = (
    <div ref={ref} className={`button-group${track}${rowsOfThree ? ' button-group--threes' : ''}${evenRows ? ' button-group--even' : ''}${list ? ' button-group--list' : ''}${className && !note ? ` ${className}` : ''}`}>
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
