// The on-screen keyboard over a phone's sheet (SB25; page 97, 97-H62). iPad and iPhone Safari, and Chrome on Android,
// lay the keyboard over the page and keep the page's height, so a list's last rows would stay behind it.
import { useLayoutEffect } from 'react';

/**
 * While the part that calls it is on screen, keeps `--keyboard-cover` on the page's root: how many pixels the keyboard
 * covers at the foot of the screen, 0 with none (and where the browser cannot say). The style adds it under the rows,
 * so the last one scrolls clear. A pinch zoom is no keyboard: the height is read as it would be with no zoom.
 */
export function useKeyboardCover(): void {
  useLayoutEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    const root = document.documentElement;
    const run = () => root.style.setProperty('--keyboard-cover', `${Math.max(0, Math.round(window.innerHeight - seen.height * seen.scale))}px`);
    run();
    seen.addEventListener('resize', run);
    return () => {
      seen.removeEventListener('resize', run);
      root.style.removeProperty('--keyboard-cover');
    };
  }, []);
}
