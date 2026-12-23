// The book's text on the GM's place card, wired (#1671; scene-build SB3): the pack entry's `gm.text` through
// `bookRowsOf`, whole (a long GM fact too, pfs-3), and an eye on each row the GM may show. An eye's tap shows or hides
// the row to the group on the page at once (place.showRow, place.hideRow); a refusal puts the eye back and says why. No
// toast: the eye glows once and a second tap undoes it (92-6); the log keeps the change's Undo. The eyes are read again
// when a row's show, its Undo or a group's members change, never on a Next turn (`useBookRowVersion`). Until one read has
// succeeded no eye is drawn: a shut eye would say that players don't read a row they may be reading (#1962). Each
// heading's section starts shut (#2038), here and at a place read ahead. The text's pictures stand in their sections, each
// with its own eye (#2043; placePictures.tsx).
import { useMemo } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { allParts, allPictures, bookCardOf } from '../modules/expedition/bookCard.ts';
import { hideBookRow, loadBookRowEyes, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { bookPicturesOf, bookRowsOf, type BookTap } from '../modules/expedition/bookRows.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { BookRows, type BookRowEyes } from '../ui/BookRows.tsx';
import { useBookRowVersion } from './campaignLog.tsx';
import { useStoredEyes } from './eyeTaps.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { usePlacePictures } from './placePictures.tsx';
import { registry } from './services.ts';

/** A setting's entry, as a box's tap names it. */
export type BookEntry = AtHandRead['entries'][number];

/** The line where the pack gives a place no book text. */
export const NO_BOOK_TEXT = 'The pack has no book text for this place.';
export const EYES_UNREAD = 'Couldn’t read what the players were shown.';

export interface PlaceBookProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The place's pack entry, and its pack. */
  data: Record<string, unknown>;
  packId: string;
  /** The campaign's entries: what a box opens, and the tables; null while they are read. */
  read: AtHandRead | null;
  /** The place and the group the eyes show to; or why an eye shows nothing here (read ahead, between expeditions). */
  eyes: { placeId: string; group: number } | { blocked: () => void; group: number };
  /** The screen's pop-up for a refusal. */
  explain: (title: string, why: string, button?: Element | null) => void;
  onTap: (tap: BookTap<BookEntry>, button: Element) => void;
  onCreature: (statBlockId: string, button: Element) => void;
  onTable: (tableId: string, button: Element) => void;
}

const NO_ENTRIES: readonly BookEntry[] = [];

export function PlaceBook({ db, user, campaignId, data, packId, read, eyes, explain, onTap, onCreature, onTable }: PlaceBookProps) {
  const entries = read?.entries ?? NO_ENTRIES;
  const card = useMemo(() => bookCardOf(bookRowsOf(data, entries), bookPicturesOf(data)), [data, entries]);
  const tableEntry = useMemo(() => tableEntriesOf(entries, packId), [entries, packId]);
  const parts = allParts(card);
  const hasRows = parts.some(({ row, under }) => row.id !== null || under.some((list) => list.row.id !== null));
  const live = useEyes({ db, user, campaignId, at: hasRows && 'placeId' in eyes ? eyes : null, explain });
  const pictures = allPictures(card);
  const drawn = usePlacePictures({ db, user, at: { campaignId, group: eyes.group, packId }, pictures, held: 'blocked' in eyes ? eyes.blocked : null, explain });

  if (parts.length === 0 && pictures.length === 0) return <p className="place-page__hint">{NO_BOOK_TEXT}</p>;
  return (
    <>
      {(live.failed || drawn.eyesFailed) && (
        <PictureFailed
          words={EYES_UNREAD}
          onRetry={() => {
            if (live.failed) live.retry();
            if (drawn.eyesFailed) drawn.retryEyes();
          }}
        />
      )}
      <BookRows card={card} tableEntry={tableEntry} pictures={drawn.pictures} eyes={'blocked' in eyes ? shutEyes(eyes.blocked) : live.eyes} onTap={onTap} onCreature={onCreature} onTable={onTable} />
    </>
  );
}

/** Eyes that show nothing here: each shut, its tap says why. */
const shutEyes = (blocked: () => void): BookRowEyes => ({ shown: () => false, shownOf: () => 0, onToggle: blocked, glowClass: (className) => className });

const eyeKey = (rowId: string, tableRow: number | null) => (tableRow === null ? rowId : `${rowId}#${tableRow}`);

/** The eyes of one place's rows for one group, each tapped as `useEyeTaps` says. */
function useEyes({ db, user, campaignId, at, explain }: Pick<PlaceBookProps, 'db' | 'user' | 'campaignId' | 'explain'> & { at: { placeId: string; group: number } | null }) {
  const { shown, toggle, glowClass, failed, retry } = useStoredEyes({
    here: at && `${at.placeId}|${at.group}`,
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
