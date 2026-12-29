// The eyes of one place's rows of book text for one group: which are open, and a tap that shows or hides one (place.showRow,
// place.hideRow). Used by the place's book text (PlaceBook.tsx). Read again when a row's show, its Undo or a group's members change.
// A row that describes a hidden way shows and hides that way with it (#2437, lineWays.ts): the row first, then the way.
// When the way fails, the row stays as it now is, the pop-up says so, and the next tap tries the way alone, once: the tap
// after that turns the eye again, so that a way that always fails never holds a row open.
import { useRef } from 'react';
import { failed as refused, ok, runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { hideBookRow, loadBookRowEyes, showBookRow } from '../modules/expedition/bookRowShows.ts';
import type { BookRowEyes } from '../ui/BookRows.tsx';
import { onScreen, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useBookRowVersion } from './campaignLog.tsx';
import { useStoredEyes, type Explain } from './eyeTaps.tsx';
import { settleLineWays } from './lineWays.ts';
import { registry } from './services.ts';

const eyeKey = (rowId: string, tableRow: number | null) => (tableRow === null ? rowId : `${rowId}#${tableRow}`);

/** The row is shown (or hidden) and its hidden way is not: what the pop-up says. */
export const WAY_LEFT = {
  shown: { title: 'The hidden way isn’t shown', why: 'Players read this line, but they don’t have the way yet. Tap the eye to try again.' },
  hidden: { title: 'Players still have the hidden way', why: 'This line is hidden, but the way isn’t. Tap the eye to try again.' },
} as const;

export interface BookRowEyesAt {
  placeId: string;
  group: number;
}

/** `at`: the place and the group; null: no eyes, and nothing is read. `book`: the place's entry in its pack. `eyes` is null until one read has succeeded (#1962). */
export function useBookRowEyes({ db, user, campaignId, at, book, explain }: { db: Db; user: CurrentUser; campaignId: string; at: BookRowEyesAt | null; book: { packId: string; entryId: string }; explain: Explain }) {
  const toast = useToast();
  /** The rows whose way did not follow, and how each row stood. */
  const left = useRef(new Map<string, boolean>());
  /** One row's ways after another's: two rows may describe one way. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const { shown, toggle, glowClass, failed, retry } = useStoredEyes({
    here: at && `${at.placeId}|${at.group}`,
    version: useBookRowVersion(),
    load: async () => (at && (await loadBookRowEyes(db, at.placeId, at.group)))?.map((eye) => eyeKey(eye.rowId, eye.tableRow)) ?? null,
    explain,
  });

  function tapRow(at: BookRowEyesAt, rowId: string, tableRow: number | null) {
    const row = { campaignId, placeId: at.placeId, group: at.group, rowId, ...(tableRow === null ? {} : { tableRow }) };
    const key = eyeKey(rowId, tableRow);
    const button = tappedButton();
    const kept = `${at.placeId}|${at.group}|${key}`;
    const again = left.current.get(kept) === (shown?.has(key) ?? false);
    left.current.delete(kept);
    let wayOnly = again;
    const send = async (show: boolean) => {
      const second = wayOnly;
      wayOnly = false;
      const done = second ? ok(null) : await runCommand(registry, db, user, show ? showBookRow : hideBookRow, row);
      // A table is shown a row at a time, so it is no way's line.
      if (!done.ok || tableRow !== null) return done;
      const settled = queue.current.then(() => settleLineWays(db, user, { campaignId, ...book, rowId }, show)).catch(() => false);
      queue.current = settled;
      if (await settled) return done;
      const { title, why } = WAY_LEFT[show ? 'shown' : 'hidden'];
      if (second) return refused<null>(title);
      left.current.set(kept, show);
      if (onScreen(button)) explain(title, why, button);
      else toast({ text: `${title}. ${why}`, error: true });
      return done;
    };
    toggle(key, send, again);
  }

  const eyes: BookRowEyes | null = shown && {
    shown: (rowId, tableRow) => shown.has(eyeKey(rowId, tableRow)),
    // A row's own key and its table rows' keys.
    shownOf: (rowId) => [...shown].filter((key) => key === rowId || key.startsWith(`${rowId}#`)).length,
    onToggle: (rowId, tableRow) => at && tapRow(at, rowId, tableRow),
    glowClass: (className, rowId, tableRow) => glowClass(className, eyeKey(rowId, tableRow)),
  };
  return { eyes, failed, retry };
}
