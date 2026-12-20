// The top row slides away on every screen, for players and the GM (#1461; Francis 20 Dec 2026: "The header should fold
// on every screen player and gm"), with the GM's Scene fold's rules (FB-6; ff-4; headerFoldRules.ts):
//   - at the top of the page, and until the page has scrolled past the row, it is as built;
//   - a scroll down past it slides it away ('strip' in the fold's words), with what hangs below its bar (the GM's
//     Compact time strip, DG2, by Francis's card, 20 Dec, "Strip goes away too"; the View band, page 32, read as part of
//     the "whole header" that card names); only the cover
//     over the status bar stays;
//   - a scroll up of about 150 px brings it back over the page ('band'); a scroll down slides it away again;
//   - a new urgent or notice item brings it back (F-082, ruled 17 Dec), and so does the keyboard's focus moving into it;
//   - while one of its own menus or a pop-up drawn inside it is open, or the keyboard's focus is in it, it stays;
//   - a move up the page makes itself as it gets shorter (a group folding above) does not bring it back.
// The GM's Scene keeps its own fold (headerFold.tsx), so the row there never slides away.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { FOLD_START, foldOnAlert, foldOnScroll, newArrived, type FoldState } from './headerFoldRules.ts';

/**
 * The next state after a scroll to `y`. `rowHeight`: the row's own height, the scroll past which it may slide away.
 * `held`: one of its menus or a pop-up inside it is open, or the keyboard's focus is in it; it stays in view.
 * `shrank`: the page got shorter since the last reading. A move up then is the page's own (a group folded above), not
 * the person's, so the row keeps its place (it wins over the scroll rule; `held` wins over it). A move down is read as
 * ever.
 */
export function awayOnScroll(state: FoldState, y: number, rowHeight: number, held: boolean, shrank = false): FoldState {
  const past = y > rowHeight;
  if (held) return past ? { mode: 'band', lastY: y, peak: y } : { mode: 'top', lastY: y, peak: y };
  // The page's own move up: the row keeps its place, and the next scroll is measured from here.
  if (shrank && y < state.lastY) return past ? { mode: state.mode, lastY: y, peak: y } : { mode: 'top', lastY: y, peak: y };
  return foldOnScroll(state, y, past, false);
}

/** Whether the row is away (slid off the top of the screen). */
export function isAway(state: FoldState): boolean {
  return state.mode === 'strip';
}

/** Something in the row is open, or the keyboard's focus is in it: it must not slide away under the person. */
function heldOpen(el: HTMLElement): boolean {
  return el.querySelector('[aria-expanded="true"], :focus-visible, [role="dialog"]') !== null;
}

/**
 * How far the row slides (`by`: all of it but its safe-area cover) and what stays in view while it is away (`stays`:
 * the cover), in px.
 */
export function awayLengths(el: HTMLElement): { by: number; stays: number } {
  const height = el.getBoundingClientRect().height;
  const cover = Math.min(height, parseFloat(getComputedStyle(el).paddingTop) || 0);
  return { by: height - cover, stays: cover };
}

/**
 * The host, in TopRow: whether the row is away now. `on`: the screen lets it slide away (not the GM's Scene, which
 * folds its own way). `alerts`: the ids of what waits (urgent and notice items); a new one brings the row back.
 */
export function useTopRowAway(row: RefObject<HTMLElement | null>, on: boolean, alerts: readonly string[]): boolean {
  const [away, setAway] = useState(false);
  const state = useRef<FoldState>(FOLD_START);
  const back = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!on) return;
    // The row's element is read at each step: the bar can be drawn again as another element (its kind changes as the
    // screen settles), and a step on the old one would read a row of no height.
    const apply = (next: FoldState) => {
      state.current = next;
      setAway(isAway(next));
    };
    let frame = 0;
    let pageHeight = document.documentElement.scrollHeight;
    const read = () => {
      frame = 0;
      const el = row.current;
      const height = document.documentElement.scrollHeight;
      const shrank = height < pageHeight;
      pageHeight = height;
      if (el) apply(awayOnScroll(state.current, window.scrollY, el.getBoundingClientRect().height, heldOpen(el), shrank));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    back.current = () => apply(foldOnAlert(state.current, false));
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Node && row.current?.contains(event.target)) back.current();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('focusin', onFocus);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('focusin', onFocus);
      if (frame) cancelAnimationFrame(frame);
      back.current = () => undefined;
      state.current = FOLD_START;
      setAway(false);
    };
  }, [row, on]);
  const seen = useRef<ReadonlySet<string> | null>(null);
  const key = alerts.join('\n');
  useEffect(() => {
    const now = key ? key.split('\n') : [];
    if (newArrived(seen.current, now)) back.current();
    seen.current = new Set(now);
  }, [key]);
  return on && away;
}
