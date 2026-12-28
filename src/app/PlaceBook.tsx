// The book's text on the GM's place card, wired (#1671; scene-build SB3): the pack entry's `gm.text` through
// `bookRowsOf`, whole (a long GM fact too, pfs-3), and an eye on each row the GM may show. An eye's tap shows or hides
// the row to the group on the page at once (place.showRow, place.hideRow); a refusal puts the eye back and says why. No
// toast: the eye glows once and a second tap undoes it (92-6); the log keeps the change's Undo. The eyes are read again
// when a row's show, its Undo or a group's members change, never on a Next turn (`useBookRowVersion`). Until one read has
// succeeded no eye is drawn: a shut eye would say that players don't read a row they may be reading (#1962). Each
// heading's section starts shut (#2038), here and at a place read ahead. The text's pictures stand in their sections, each
// with its own eye (#2043; placePictures.tsx).
// A row that a hazard of the place names is a trap (#1697; SB24): its name opens the trap's pop-up, which holds the row's
// own eye, so an eye tapped in either is the same one. Nothing opens by itself when the party comes in.
import { useMemo, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { allParts, allPictures, bookCardOf, type BookCard, type BookCardPart } from '../modules/expedition/bookCard.ts';
import { hideBookRow, loadBookRowEyes, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { bookPicturesOf, bookRowsOf, type BookTap } from '../modules/expedition/bookRows.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { trapRowsOf } from '../modules/expedition/trapRows.ts';
import { BookPartWords, BookRows, type BookRowEyes, type BookRowsProps } from '../ui/BookRows.tsx';
import { useBookRowVersion } from './campaignLog.tsx';
import { useStoredEyes } from './eyeTaps.tsx';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { usePlacePictures } from './placePictures.tsx';
import { registry } from './services.ts';
import { TrapPopUp } from './TrapPopUp.tsx';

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
  /**
   * The place and the group the eyes show to; or why an eye shows nothing here (read ahead, between expeditions); or the
   * party is on its way there (#2302): which eyes are open is not known, so none is drawn on a row, and a picture's says so.
   */
  eyes: { placeId: string; group: number } | { blocked: () => void; group: number } | { coming: () => void; group: number };
  /** The screen's pop-up for a refusal. */
  explain: (title: string, why: string, button?: Element | null) => void;
  onTap: (tap: BookTap<BookEntry>, button: Element) => void;
  onCreature: BookRowsProps<BookEntry>['onCreature'];
  onTable: (tableId: string, button: Element) => void;
  traps: PlaceTraps;
}

/** What the place's traps need: whose figures stand over the trap rules, and what a change of one does to the page. */
export interface PlaceTraps {
  group: number;
  /** The campaign's place, by which a trap's state is known; null for a place read ahead: its traps' states are not known. */
  placeId: string | null;
  party: readonly PartyMemberShown[];
  /** Why no trap changes here now (read ahead, between expeditions); null where the GM may change one. */
  held: { title: string; why: string } | null;
  /** Hit points and statuses may have changed. */
  onDone: () => void;
}

const NO_ENTRIES: readonly BookEntry[] = [];

export function PlaceBook({ db, user, campaignId, data, packId, read, eyes, explain, onTap, onCreature, onTable, traps }: PlaceBookProps) {
  const entries = read?.entries ?? NO_ENTRIES;
  const card = useMemo(() => bookCardOf(bookRowsOf(data, entries), bookPicturesOf(data)), [data, entries]);
  const tableEntry = useMemo(() => tableEntriesOf(entries, packId), [entries, packId]);
  const trapRows = useMemo(() => trapRowsOf(data), [data]);
  /** The row whose trap is open. */
  const [open, setOpen] = useState<string | null>(null);
  const parts = allParts(card);
  const hasRows = parts.some(({ row, under }) => row.id !== null || under.some((list) => list.row.id !== null));
  const live = useEyes({ db, user, campaignId, at: hasRows && 'placeId' in eyes ? eyes : null, explain });
  const pictures = allPictures(card);
  const drawn = usePlacePictures({ db, user, at: { campaignId, group: eyes.group, packId }, pictures, held: 'blocked' in eyes ? eyes.blocked : 'coming' in eyes ? eyes.coming : null, explain });

  if (parts.length === 0 && pictures.length === 0) return <p className="place-page__hint">{NO_BOOK_TEXT}</p>;
  const shownEyes = 'blocked' in eyes ? shutEyes(eyes.blocked) : live.eyes;
  const trap = open === null ? undefined : trapRows.get(open);
  const trapPart = trap && partOf(card, trap.rowId);
  // A table's rows are shown one by one, each by its own eye in the text (#1657): the table as a whole has none.
  const trapEyes = trapPart && !['table', 'tableRef'].includes(trapPart.row.block.kind) ? shownEyes : null;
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
      <BookRows card={card} tableEntry={tableEntry} pictures={drawn.pictures} eyes={shownEyes} onTap={onTap} onCreature={onCreature} onTable={onTable} traps={{ has: (rowId) => trapRows.has(rowId), onOpen: setOpen }} />
      {trap && trapPart && (
        <TrapPopUp
          db={db}
          user={user}
          campaignId={campaignId}
          {...traps}
          trap={trap}
          words={<BookPartWords part={trapPart} tableEntry={tableEntry} />}
          eye={trapEyes && { shown: trapEyes.shown(trap.rowId, null), onToggle: () => trapEyes.onToggle(trap.rowId, null), glowClass: (className) => trapEyes.glowClass(className, trap.rowId, null) }}
          explain={explain}
          // A late answer closes its own trap only, never one opened since.
          onClose={() => setOpen((now) => (now === trap.rowId ? null : now))}
        />
      )}
    </>
  );
}

/** The row with its lists under it, the list itself where it is the row asked for, or a heading with all that it folds. */
function partOf(card: BookCard<BookEntry>, rowId: string): Pick<BookCardPart<BookEntry>, 'row' | 'under'> | undefined {
  const headed = card.sections.map(({ heading, parts }) => ({ ...heading, under: parts.flatMap((part) => [part, ...part.under]) }));
  return [...headed, ...allParts(card).flatMap((part) => [part, ...part.under.map(({ row }) => ({ row, under: [] }))])].find(({ row }) => row.id === rowId);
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
