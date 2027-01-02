// Where a pop-up stands that opens beside what was tapped (Dialog's "Beside" variant; #2390): a spot of a map, which the
// card must never cover. On a phone it is the sheet at the foot, and the map makes room for the spot itself.
import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import { tokenPx } from './useAnchored.ts';

interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

/**
 * The card's top left corner: at the right of the spot where it fits inside the margins, else at the left, else under
 * it, else over it; along the other side it is in the middle of the spot, kept inside the margins.
 */
export function besidePlace({ spot, card, view, margin, gap }: { spot: Box; card: { width: number; height: number }; view: { width: number; height: number }; margin: number; gap: number }): { top: number; left: number } {
  const inside = (at: number, size: number, room: number) => Math.max(margin, Math.min(at, room - margin - size));
  const right = spot.right + gap;
  const left = spot.left - gap - card.width;
  const top = inside((spot.top + spot.bottom - card.height) / 2, card.height, view.height);
  if (right + card.width <= view.width - margin) return { top, left: right };
  if (left >= margin) return { top, left };
  const under = spot.bottom + gap;
  return { top: under + card.height <= view.height - margin ? under : spot.top - gap - card.height, left: inside((spot.left + spot.right - card.width) / 2, card.width, view.width) };
}

/** Runs `then` each time the spot itself is moved by its style, as a map moves its rings when the tablet is turned. Returns the stop. */
export function whenMoved(spot: Element, then: () => void): () => void {
  const watch = new MutationObserver(then);
  watch.observe(spot, { attributes: true, attributeFilter: ['style'] });
  return () => watch.disconnect();
}

/** Keeps `card` beside `spot` while it is open; no style under `sheetUnder` px, a phone, where the sheet's own rules place it, nor with no spot. */
export function useBeside(card: RefObject<HTMLElement | null>, spot: Element | undefined, sheetUnder: number): CSSProperties | undefined {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    if (!spot) return;
    const place = () => {
      const el = card.current;
      if (!el) return;
      const view = { width: document.documentElement.clientWidth || window.innerWidth, height: window.innerHeight };
      if (view.width < sheetUnder) return setAt(null);
      const next = besidePlace({ spot: spot.getBoundingClientRect(), card: { width: el.offsetWidth, height: el.offsetHeight }, view, margin: tokenPx('--gutter', 16), gap: tokenPx('--space-3', 12) });
      setAt((was) => (was && was.top === next.top && was.left === next.left ? was : next));
    };
    place();
    window.addEventListener('resize', place);
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    if (card.current) size?.observe(card.current);
    const moved = whenMoved(spot, place);
    return () => {
      window.removeEventListener('resize', place);
      size?.disconnect();
      moved();
    };
  }, [card, spot, sheetUnder]);
  // Never in the window's empty top (#2161; `--top-clear`).
  return at ? { top: `max(${at.top}px, var(--top-clear))`, left: `${at.left}px` } : undefined;
}
