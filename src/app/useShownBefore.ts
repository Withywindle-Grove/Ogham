// Which of a place's lines were ever shown to players (#2672), for the GM's sheets that must pick between two lines of one person or
// hoard. Read only while such a sheet is open (`open`) and only where the page's own read can't tell.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { linesInDoubt, loadShownBefore } from '../modules/expedition/shownBefore.ts';

export interface ShownBefore {
  /** Of the lines in doubt, those shown before; null when none was asked for, while they are read, and when that failed. */
  lines: ReadonlySet<string> | null;
  reading: boolean;
  /** After a failure, reads again; else nothing. */
  retry: () => void;
}

export function useShownBefore(db: Db, pieces: readonly Piece[], open: boolean): ShownBefore {
  const doubt = open ? linesInDoubt(pieces).join(' ') : '';
  const [tries, setTries] = useState(0);
  /** The answer for these lines; null `lines`: it failed. */
  const [read, setRead] = useState<{ doubt: string; lines: ReadonlySet<string> | null } | null>(null);
  // Closed, nothing is kept: the next sheet reads again.
  if (!doubt && read) setRead(null);
  useEffect(() => {
    if (!doubt) return;
    let live = true;
    // Read again while open, a failure keeps what was read of the same lines.
    const done = (lines: ReadonlySet<string> | null) => live && setRead((was) => ({ doubt, lines: lines ?? (was?.doubt === doubt ? was.lines : null) }));
    void loadShownBefore(db, doubt.split(' ')).then(done, () => done(null));
    return () => {
      live = false;
    };
  }, [db, doubt, pieces, tries]);
  const now = doubt && read?.doubt === doubt ? read : null;
  return {
    lines: now?.lines ?? null,
    reading: doubt !== '' && now === null,
    retry: () => {
      if (!now || now.lines) return;
      setRead(null);
      setTries((n) => n + 1);
    },
  };
}
