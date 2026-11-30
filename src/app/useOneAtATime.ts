// One change at a time (cs-7; the town's list, its sheet's eyes and the stock table): a second tap before the first
// lands is ignored, so it is never saved from an old copy (and refused). One guard for the town's screens.
import { useRef } from 'react';

/** Runs `work` unless one is still running; null when it was ignored. */
export function useOneAtATime(): <T>(work: () => Promise<T>) => Promise<T | null> {
  const busy = useRef(false);
  return async <T,>(work: () => Promise<T>): Promise<T | null> => {
    if (busy.current) return null;
    busy.current = true;
    try {
      return await work();
    } finally {
      busy.current = false;
    }
  };
}
