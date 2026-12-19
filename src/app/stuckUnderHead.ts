// A row that stays in view just under its pop-up's sticky head (ruling 12 of sitting C on PR 1053; 85-C1): Add item's
// search row. Its CSS sticks it at `--add-item-head`, the head's height, measured here.
import { useCallback } from 'react';

/**
 * A ref for the row: each time the row is drawn (again after Make an item's Back, too) it measures the pop-up's head
 * (`.dialog__head`, its sibling) into `--add-item-head`, and again when the head's height changes (a long title, a
 * larger text size), in the next frame (a change of look inside the observer's own call is a loop to the browser).
 */
export function useStuckUnderHead() {
  return useCallback((row: HTMLDivElement | null) => {
    const head = row?.parentElement?.querySelector<HTMLElement>(':scope > .dialog__head');
    if (!row || !head) return;
    const measure = () => row.style.setProperty('--add-item-head', `${head.offsetHeight}px`);
    measure();
    let frame = 0;
    const size =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(measure);
          })
        : null;
    size?.observe(head);
    return () => {
      cancelAnimationFrame(frame);
      size?.disconnect();
    };
  }, []);
}
