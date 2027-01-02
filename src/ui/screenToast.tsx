// One toast of a screen's own at a time, which goes with the screen (std-49).
import { useCallback, useEffect, useRef } from 'react';
import { useToastSwap, type Show, type ToastRequest } from './ToastHost.tsx';

/**
 * For a screen whose toast's Undo puts back what the screen itself held, not a logged change: one such toast at a time
 * (an older one's Undo would put back what was there before the newer pick), and it goes with the screen, as its Undo
 * would then reach nothing. With `over`, it goes when that turns true: what the Undo opens would stand over something else.
 */
export function useScreenToast(over = false): Show {
  const { show, take } = useToastSwap();
  const last = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      if (last.current !== undefined) take(last.current);
    },
    [take],
  );
  useEffect(() => {
    if (over && last.current !== undefined) take(last.current);
  }, [over, take]);
  return useCallback((toast: ToastRequest) => void (last.current = show(toast, last.current)), [show]);
}
