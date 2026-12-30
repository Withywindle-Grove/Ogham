// The row under the reader's eye stays where it was when the finds' card arrives, grows or shrinks, and when a new row
// comes in or goes (p45-19), unless she is at the very top of the page: there the card comes in where she sees it (FD10b).
// The browser's own anchoring (where it has it) may have done it already; this moves only what is left.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { anchorIn } from '../packFinds.ts';

/** `key`: what changes when a find comes or goes. */
export function useEyeStays(page: RefObject<HTMLElement | null>, key: string) {
  const anchor = useRef<ReturnType<typeof anchorIn>>(null);
  useLayoutEffect(() => {
    const was = anchor.current;
    if (!was || was.atTop || !was.el.isConnected) return;
    const moved = was.el.getBoundingClientRect().top - was.top;
    if (moved !== 0) window.scrollBy?.(0, moved);
  }, [key]);
  useLayoutEffect(() => {
    anchor.current = anchorIn(page.current);
  });
  useEffect(() => {
    const note = () => {
      anchor.current = anchorIn(page.current);
    };
    window.addEventListener('scroll', note, { passive: true });
    return () => window.removeEventListener('scroll', note);
  }, [page]);
}
