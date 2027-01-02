// Where a small card stands that points at a tapped button: the Pop-up from the button (ButtonTip.tsx) and its question
// (ButtonAsk.tsx).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { onScreen } from './onScreen.ts';

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

/** What the point needs before the tip's edge, in px: half a turned 16 px square (12) and the round corner (8). */
const POINT_ROOM = 20;

/** The fields of a form and their labels: what a blocked button's pop-up does not cover (`clear`). */
const FIELDS = 'label, input, select, textarea, [role="switch"]';

/**
 * Where the pop-up stands: above the button when the tip fits between the screen's top margin and the button, else
 * below it; its left edge at the button's, kept inside the margins; `point` is where its pointer stands from its left
 * edge, aimed at the button's middle, or at the tip's own where that middle is past the tip (or on its round corner).
 * `within`: the left and right edges it also keeps inside, where the page's tiles end before the margins do.
 * `clear`: what it does not cover (#2544): when it would above the button, it stands below, if it fits there.
 */
export function tipPlace({
  button,
  tip,
  view,
  margin,
  gap,
  within,
  clear = [],
}: {
  button: Box;
  tip: { width: number; height: number };
  view: { width: number; height: number };
  margin: number;
  gap: number;
  within?: { left: number; right: number } | undefined;
  clear?: readonly Box[];
}): { side: 'above' | 'below'; top: number; left: number; point: number } {
  const first = Math.max(margin, within?.left ?? margin);
  const last = Math.min(view.width - margin, within?.right ?? view.width);
  const left = Math.max(first, Math.min(button.left, last - tip.width));
  const over = button.top - gap - tip.height;
  const covers = clear.some((box) => box.bottom > over && box.top < over + tip.height && box.right > left && box.left < left + tip.width);
  const above = over >= margin && !(covers && button.bottom + gap + tip.height <= view.height - margin);
  const top = above ? over : button.bottom + gap;
  const middle = button.left + button.width / 2 - left;
  // A wide button's middle (a place's box of words, #1671) can be past the tip: then the point stands at the tip's own.
  const point = button.width > tip.width && middle > tip.width - POINT_ROOM ? tip.width / 2 : middle;
  return { side: above ? 'above' : 'below', top, left, point };
}

/** Read a length token (a `px` custom property) from the page, or the fallback where nothing is laid out. */
export function tokenPx(name: string, fallback: number): number {
  const read = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(read) ? read : fallback;
}

/**
 * Keeps `card` at its place by `anchor` while it is open (`tipPlace`), hidden until it is measured, and closes it when
 * `anchor` leaves the page or its kept tab hides: it never points at nothing. `words`: what it says, so it is measured again.
 * `within`: the part of the page whose sides it does not pass. `form`: the form whose fields and labels it keeps clear of.
 */
export function useAnchored(card: RefObject<HTMLElement | null>, anchor: Element, onClose: () => void, words: string, within: Element | null = null, form: Element | null = null): { side: 'above' | 'below'; style: CSSProperties } {
  const [at, setAt] = useState<ReturnType<typeof tipPlace> | null>(null);
  // Kept, so a new `onClose` does not start the watch again and miss an anchor that leaves in the same render.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const place = () => {
      const tip = card.current;
      if (!tip) return;
      const box = tip.getBoundingClientRect();
      const next = tipPlace({
        button: anchor.getBoundingClientRect(),
        tip: { width: box.width, height: box.height },
        view: { width: document.documentElement.clientWidth || window.innerWidth, height: window.innerHeight },
        margin: tokenPx('--gutter', 16),
        gap: tokenPx('--space-3', 12),
        within: within?.getBoundingClientRect(),
        clear: form ? [...form.querySelectorAll(FIELDS)].map((field) => field.getBoundingClientRect()) : [],
      });
      setAt((was) => (was && was.side === next.side && was.top === next.top && was.left === next.left && was.point === next.point ? was : next));
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [card, anchor, words, within, form]);

  useEffect(() => {
    const watch = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => !onScreen(anchor) && close.current()) : null;
    watch?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'inert'] });
    return () => watch?.disconnect();
  }, [anchor]);

  return {
    side: at?.side ?? 'above',
    style: at ? { top: `${at.top}px`, left: `${at.left}px`, ['--button-tip-point' as string]: `${at.point}px` } : { visibility: 'hidden' },
  };
}
