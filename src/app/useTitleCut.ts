import { useEffect, useState, type RefObject } from 'react';

/**
 * Whether the top row's title is cut, ending in "…" (dec-14 row 3, ruled 2026-11-24, 2 and 8). Measured, not guessed:
 * the span keeps its box while hidden, so the reading stays steady. `watch` false (no title, or the GM's view, whose
 * title takes the focus as it opens) reads not cut. `key` changes when the title does, so it is measured again.
 */
export function useTitleCut(heading: RefObject<HTMLElement | null>, watch: boolean, key: unknown): boolean {
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = heading.current;
    if (!el || !watch) return;
    let current = true;
    const measure = () => current && setCut(el.scrollWidth > el.clientWidth + 1);
    measure();
    void document.fonts?.ready.then(measure);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    return () => {
      current = false;
      observer?.disconnect();
    };
  }, [heading, watch, key]);
  // Not watched reads not cut, whatever the last measure said.
  return watch && cut;
}
