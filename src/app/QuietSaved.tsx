// The quiet "Saved" of a settings screen (page 92 part 2, ⚑ 11, answered 2026-12-17; docs/06 "Toasts with Undo"): in
// place of the "Saved" toast, the word "Saved" in the muted meta line beside the screen's heading, for 3 seconds
// after a save, then gone. A failed save keeps its error toast. A screen reader hears it once, as a status.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import './QuietSaved.css';

/** How long "Saved" stays after the last save: the toast's 3 seconds (⚑ 8). */
export const QUIET_SAVED_MS = 3000;

/** Whether "Saved" shows now, and the call a save makes; a save while it shows starts its 3 seconds again. */
export function useQuietSaved(): { shown: boolean; saved: () => void } {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const saved = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    setShown(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setShown(false);
    }, QUIET_SAVED_MS);
  }, []);
  return { shown, saved };
}

/** A heading with the quiet "Saved" beside it; the status is always in the page, so its word is heard when it comes. */
export function SavedBeside({ heading, shown }: { heading: ReactNode; shown: boolean }) {
  return (
    <div className="quiet-saved__head">
      {heading}
      <span className="quiet-saved" role="status">
        {shown ? 'Saved' : ''}
      </span>
    </div>
  );
}
