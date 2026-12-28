// The eyes of one place's rows of book text for one group: which are open, and a tap that shows or hides one (place.showRow,
// place.hideRow). Used by the place's book text (PlaceBook.tsx) and by a hazard's eye in Hidden here (HiddenHere.tsx;
// #2346), so an eye tapped in either is the same one. Read again when a row's show, its Undo or a group's members change.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { hideBookRow, loadBookRowEyes, showBookRow } from '../modules/expedition/bookRowShows.ts';
import type { BookRowEyes } from '../ui/BookRows.tsx';
import { useBookRowVersion } from './campaignLog.tsx';
import { useStoredEyes, type Explain } from './eyeTaps.tsx';
import { registry } from './services.ts';

const eyeKey = (rowId: string, tableRow: number | null) => (tableRow === null ? rowId : `${rowId}#${tableRow}`);

export interface BookRowEyesAt {
  placeId: string;
  group: number;
  /** Counted up each time a pop-up with these eyes opens, so it never starts from what an earlier opening read. */
  opening?: number;
}

/** `at`: the place and the group; null: no eyes, and nothing is read. `eyes` is null until one read has succeeded (#1962). */
export function useBookRowEyes({ db, user, campaignId, at, explain }: { db: Db; user: CurrentUser; campaignId: string; at: BookRowEyesAt | null; explain: Explain }) {
  const { shown, toggle, glowClass, failed, retry } = useStoredEyes({
    here: at && `${at.placeId}|${at.group}|${at.opening ?? 0}`,
    version: useBookRowVersion(),
    load: async () => (at && (await loadBookRowEyes(db, at.placeId, at.group)))?.map((eye) => eyeKey(eye.rowId, eye.tableRow)) ?? null,
    explain,
  });
  const eyes: BookRowEyes | null = shown && {
    shown: (rowId, tableRow) => shown.has(eyeKey(rowId, tableRow)),
    // A row's own key and its table rows' keys.
    shownOf: (rowId) => [...shown].filter((key) => key === rowId || key.startsWith(`${rowId}#`)).length,
    onToggle: (rowId, tableRow) => {
      if (!at) return;
      const row = { campaignId, placeId: at.placeId, group: at.group, rowId, ...(tableRow === null ? {} : { tableRow }) };
      toggle(eyeKey(rowId, tableRow), (show) => runCommand(registry, db, user, show ? showBookRow : hideBookRow, row));
    },
    glowClass: (className, rowId, tableRow) => glowClass(className, eyeKey(rowId, tableRow)),
  };
  return { eyes, failed, retry };
}
