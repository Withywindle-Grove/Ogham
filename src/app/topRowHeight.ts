// The top row's height (TopRow.tsx): given to what sticks below it, and held in the page while the row is folded.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { awayLengths } from './topRowAway.ts';

/** Keeps `--top-row-h` at the row's height, and the page in its place as the GM's header folds to its strip (`folded`). */
export function useTopRowHeight(row: RefObject<HTMLElement | null>, away: boolean, folded: boolean): void {
  const whole = useRef(0);
  // Folded (FB-6), the row can be lower than the whole header (on a phone, by the line of words): the page under it keeps
  // its place by the difference, or it would jump as the header folds. WebKit does not hold it itself.
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || !folded) return;
    el.style.setProperty('margin-bottom', `${Math.max(0, whole.current - el.getBoundingClientRect().height)}px`);
    return () => {
      el.style.removeProperty('margin-bottom');
    };
  }, [row, folded]);
  // Its height, for what sticks below it (the landscape tabs, Add item's search). It grows with the text size. Away
  // (#1461), only what stays in view counts: the safe area's cover (awayLengths).
  useEffect(() => {
    const el = row.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const root = document.documentElement.style;
    const measure = () => {
      const lengths = awayLengths(el);
      const { height } = el.getBoundingClientRect();
      if (!folded) whole.current = height;
      el.style.setProperty('--top-row-away-by', `${lengths.by}px`);
      root.setProperty('--top-row-h', `${away ? lengths.stays : height}px`);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => {
      watch.disconnect();
      root.removeProperty('--top-row-h');
    };
  }, [row, away, folded]);
}
