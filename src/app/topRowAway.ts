// The top row slides away on every screen, for players and the GM (#1461; Francis 20 Dec 2026: "The header should fold
// on every screen player and gm"), with the GM's Scene fold's rules (FB-6; ff-4; headerFoldRules.ts):
//   - at the top of the page, and until the page has scrolled past the row, it is as built;
//   - a scroll down past it slides its bar away ('strip' in the fold's words); what hangs below the bar (the GM's
//     Compact time strip, DG2; the View band, page 32) and the cover over the status bar stay in view;
//   - a scroll up of about 150 px brings it back over the page ('band'); a scroll down slides it away again;
//   - a new urgent or notice item brings it back (F-082, ruled 17 Dec), and so does the keyboard's focus moving into its
//     bar (not into what stays in view below it);
//   - while one of its own menus or a pop-up drawn inside it is open, or the keyboard's focus is in it, it stays.
// The GM's Scene keeps its own fold (headerFold.tsx), so the row there never slides away.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { FOLD_START, foldOnAlert, foldOnScroll, newArrived, type FoldState } from './headerFoldRules.ts';

/**
 * The next state after a scroll to `y`. `rowHeight`: the row's own height, the scroll past which it may slide away.
 * `held`: one of its menus or a pop-up inside it is open, or the keyboard's focus is in it; it stays in view.
 */
export function awayOnScroll(state: FoldState, y: number, rowHeight: number, held: boolean): FoldState {
  const past = y > rowHeight;
  if (held) return past ? { mode: 'band', lastY: y, peak: y } : { mode: 'top', lastY: y, peak: y };
  return foldOnScroll(state, y, past, false);
}

/** Whether the row is away (slid off the top of the screen). */
export function isAway(state: FoldState): boolean {
  return state.mode === 'strip';
}

/** Whether `node` is in the row's bar: in the row, not in what stays in view below it (`.top-row__below`). */
function inBar(row: HTMLElement, node: Element): boolean {
  return row.contains(node) && !node.closest('.top-row__below');
}

/** Something in the bar is open, or the keyboard's focus is in it: it must not slide away under the person. */
function heldOpen(el: HTMLElement): boolean {
  return Array.from(el.querySelectorAll('[aria-expanded="true"], :focus-visible, [role="dialog"]')).some((node) => inBar(el, node));
}

/**
 * How far the bar slides (`by`: the row less its safe-area cover and what hangs below the bar) and what stays in view
 * while it is away (`stays`: the cover and what hangs below), in px.
 */
export function awayLengths(el: HTMLElement): { by: number; stays: number } {
  const box = el.getBoundingClientRect();
  const cover = parseFloat(getComputedStyle(el).paddingTop) || 0;
  // The bar ends where what hangs below it begins (a gap between them goes with the bar); with nothing below, at the
  // row's foot.
  // A below with no box (the GM's empty Compact strip between expeditions, `display: none`) counts as none.
  const below = Array.from(el.children).find((child) => child.classList.contains('top-row__below') && child.getClientRects().length > 0);
  const end = below ? below.getBoundingClientRect().top - box.top : box.height;
  const by = Math.max(0, end - cover);
  return { by, stays: Math.max(0, box.height - by) };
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
    const read = () => {
      frame = 0;
      const el = row.current;
      if (el) apply(awayOnScroll(state.current, window.scrollY, el.getBoundingClientRect().height, heldOpen(el)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    back.current = () => apply(foldOnAlert(state.current, false));
    // The focus moving into the bar brings it back; into what stays in view below it (the Compact strip's Next turn,
    // focused by a mouse-down in Chromium) does not, or the bar would push the button from under the pointer.
    const onFocus = (event: FocusEvent) => {
      const at = event.target;
      if (at instanceof Element && row.current && inBar(row.current, at)) back.current();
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
