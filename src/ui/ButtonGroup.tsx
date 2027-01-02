// The button group (la-4; LA2 of docs/specs/look-of-the-app.md; page 79, frame 79-4 G2, approved 2026-12-09): a row
// of action buttons drawn as one group. Its buttons share one height (the tallest), an equal width across the row,
// and the icon beside the word, never over it. A count or a note in the row ("4 of 4 shown") stands outside the
// group. When a button's words don't fit its share of the row, the group becomes a list, one button under another in
// reading order (B19). A choice is not a group: it is the row of choices (`ButtonRow`). One choice still stands on this
// group's track, the six types of Make an item, until its own drawing (prt-9; `rowsOfThree`).
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { keepMeasure } from './groupMeasures.ts';
import { onFonts, wordWidths } from './wordWidths.ts';
import './ButtonGroup.css';

/**
 * Whether the group stands as the list: a button whose words overflow it turns the row into the list. Measured after
 * each draw, on a move (`measureGroups`), on a resize and after each load of a webfont. The list goes back to the row only when the group gets wider
 * than where it gave up, its words change, or a webfont changes how wide they are drawn (so the two never flip each
 * other).
 */
function useGroupList(): [RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement>(null);
  const [list, setList] = useState(false);
  // Where the row gave up: its width and its words; and how wide the list then drew them, read once the list stands.
  const gaveUp = useRef<{ width: number; words: string; drawn?: string } | null>(null);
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
        } else at.drawn ??= wordWidths(el.children);
        return;
      }
      // A word overflows by a whole pixel or more: WebKit rounds the two widths apart by one where a word fits.
      if ([...el.children].some((b) => b.scrollWidth > b.clientWidth + 1)) {
        gaveUp.current = { width, words };
        setList(true);
      }
    };
    measure.current();
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let open = true;
    const forget = keepMeasure(el, () => measure.current());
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
    // A webfont that came in after the measure: a list whose words it draws at another width tries the row again. The
    // browser can say "loaded" before it has asked for a font, so the widths tell, not the fonts' state (#2770).
    const fontsDone = onFonts(() => {
      if (!open) return;
      const at = gaveUp.current;
      // A list that is not drawn (a hidden tab) has no widths to compare.
      if (at?.drawn !== undefined && el.clientWidth > 0 && wordWidths(el.children) !== at.drawn) at.width = -1;
      measure.current();
    });
    return () => {
      open = false;
      forget();
      fontsDone();
      cancelAnimationFrame(frame);
      size?.disconnect();
    };
  }, []);
  return [ref, list];
}

export function ButtonGroup({ children, note, className, rowsOfThree }: {
  /** The buttons, as built (`.button-secondary`, its small size, an icon and a word): the group sets only their layout. */
  children: ReactNode;
  /** A count or a note that stands in the row but outside the group (la-4: "4 of 4 shown"), after it. */
  note?: ReactNode;
  className?: string;
  /**
   * The six types of Make an item alone (page 85, 85-J, 85-B1; prt-9): a choice on a tinted track, three equal columns,
   * the buttons running on to the next row, the chosen one (`aria-pressed="true"`) raised out of the track. A word that
   * does not fit its third still turns the group into the list (B19).
   */
  rowsOfThree?: boolean;
}) {
  const [ref, list] = useGroupList();
  const group = (
    <div ref={ref} className={`button-group${rowsOfThree ? ' button-group--track button-group--threes' : ''}${list ? ' button-group--list' : ''}${className && !note ? ` ${className}` : ''}`}>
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
