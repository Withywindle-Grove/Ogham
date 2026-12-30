import { useLayoutEffect, useRef, type RefObject } from 'react';

/** `onGone` as the part leaves the page with the focus still in it, so the page can give the focus a new place. */
export function useLeftWithFocus(part: RefObject<HTMLElement | null>, onGone: (() => void) | undefined): void {
  const gone = useRef(onGone);
  useLayoutEffect(() => {
    gone.current = onGone;
  });
  useLayoutEffect(() => {
    const at = part.current;
    // Before the part leaves the page, while the focus is still in it.
    return () => {
      if (at?.contains(document.activeElement)) gone.current?.();
    };
  }, [part]);
}
