// The book's text on the GM's place card, wired (#1671; scene-build SB3): the pack entry's `gm.text` through
// `bookRowsOf`, whole (a long GM fact too, pfs-3), and an eye on each row the GM may show. An eye's tap shows or hides
// the row to the group on the page at once (place.showRow, place.hideRow); a refusal puts the eye back and says why. No
// toast: the eye glows once and a second tap undoes it (92-6); the log keeps the change's Undo. The eyes are read again
// when a row's show, its Undo or a group's members change, never on a Next turn (bookRowEyes.tsx). Until one read has
// succeeded no eye is drawn: a shut eye would say that players don't read a row they may be reading (#1962). Each
// heading's section starts shut (#2038), here and at a place read ahead. The text's pictures stand in their sections, each
// with its own eye (#2043; placePictures.tsx).
// A row that a hazard of the place names is a trap (#1697; SB24): its name opens the trap's pop-up, which holds the row's
// own eye, so an eye tapped in either is the same one. Nothing opens by itself when the party comes in.
// The eye of a row that describes a hidden way shows and hides the way with the row (#2437; bookRowEyes.tsx).
// At a place read ahead a row's eye works too: the group reads the row when it arrives (#2388).
// In a town (#2246; twn-7) the boxes of people, groups and rules leave the card for full tiles (`tiles`, bookTiles.ts):
// drawn from here into the page's own slot, so the card and its tiles share one read of the eyes and one set of taps.
import { useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { allParts, allPictures, bookCardOf, bookRowName, type BookCard, type BookCardPart } from '../modules/expedition/bookCard.ts';
import { bookPicturesOf, bookRowsOf, showsWhole, type BookRow, type BookTap } from '../modules/expedition/bookRows.ts';
import { bookTilesOf, type BookTileKind } from '../modules/expedition/bookTiles.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { trapRowsOf } from '../modules/expedition/trapRows.ts';
import { BookTile, BookTileList } from '../ui/BookTile.tsx';
import { EyeToggle } from '../ui/parts.tsx';
import { BookPartWords, BookRows, type BookRowEyes, type BookRowsProps } from '../ui/BookRows.tsx';
import type { BookGiving } from './bookGiving.tsx';
import { useBookRowEyes, type BookRowEyesAt } from './bookRowEyes.tsx';
import type { BookLinks } from '../ui/bookLinks.ts';
import { useOpenTiles } from './openTiles.ts';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { usePlacePictures } from './placePictures.tsx';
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
  /** The entry's id in it, by which a hidden way names the place's lines (#2437). */
  entryId: string;
  /** The campaign's entries: what a box opens, and the tables; null while they are read. */
  read: AtHandRead | null;
  /**
   * The place and the group the eyes show to; or a place read ahead, where a row's eye waits for that group (#2388) and
   * a picture's says why not (`ahead`); or why an eye shows nothing here (between expeditions); or the party is on its
   * way there (#2302): which eyes are open is not known, so none is drawn on a row, and a picture's says so.
   */
  eyes: BookRowEyesAt | { ahead: () => void; group: number; first?: BookRowEyesAt['first'] } | { blocked: () => void; group: number } | { coming: () => void; group: number };
  /** The screen's pop-up for a refusal. */
  explain: (title: string, why: string, button?: Element | null) => void;
  onTap: (tap: BookTap<BookEntry>, button: Element) => void;
  onCreature: BookRowsProps<BookEntry>['onCreature'];
  onTable: (tableId: string, button: Element) => void;
  /** What a tap can give (#2383); left out, no row has the sign. */
  giving?: BookGiving['tap'];
  /** What a link in the words opens (#2355); left out, a linked name is no tap. */
  links?: BookLinks;
  traps: PlaceTraps;
  /** A town's page: the slot of its full tiles, which place they are (what the device keeps open), and those of no row. */
  tiles?: { slot: Element | null; place: string; more?: readonly { kind: BookTileKind; key: string; title: string; words: ReactNode }[]; /** A person's sheet is open: where their row's eye stands on it (M36). */ onSheet?: { personId: string; slot: HTMLElement } | null };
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

export function PlaceBook({ db, user, campaignId, data, packId, entryId, read, eyes, explain, onTap, onCreature, onTable, giving, links, traps, tiles }: PlaceBookProps) {
  const entries = read?.entries ?? NO_ENTRIES;
  const ownRef = read?.packs.find((p) => p.packId === packId)?.refId ?? null;
  const card = useMemo(() => bookCardOf(bookRowsOf(data, entries, ownRef), bookPicturesOf(data)), [data, entries, ownRef]);
  const tableEntry = useMemo(() => tableEntriesOf(entries, packId), [entries, packId]);
  const trapRows = useMemo(() => trapRowsOf(data), [data]);
  const { card: left, tiles: apart } = useMemo(() => (tiles ? bookTilesOf(card, (row) => row.id !== null && trapRows.has(row.id)) : { card, tiles: [] }), [tiles, card, trapRows]);
  const more = tiles?.more ?? [];
  const fold = useOpenTiles(user.id, tiles?.place ?? '', apart.length + more.length);
  /** The row whose trap is open. */
  const [open, setOpen] = useState<string | null>(null);
  const parts = allParts(card);
  const hasRows = parts.some(({ row, under }) => row.id !== null || under.some((list) => list.row.id !== null));
  const live = useBookRowEyes({ db, user, campaignId, at: !hasRows ? null : 'placeId' in eyes ? eyes : 'ahead' in eyes ? { placeId: null, group: eyes.group, first: eyes.first } : null, book: { packId, entryId }, explain });
  const pictures = allPictures(card);
  const drawn = usePlacePictures({ db, user, at: { campaignId, group: eyes.group, packId }, pictures, held: 'blocked' in eyes ? eyes.blocked : 'coming' in eyes ? eyes.coming : 'ahead' in eyes ? eyes.ahead : null, explain });

  const shownEyes = 'blocked' in eyes ? shutEyes(eyes.blocked) : live.eyes;
  const trap = open === null ? undefined : trapRows.get(open);
  const trapPart = trap && partOf(card, trap.rowId);
  // A table's rows are shown one by one, each by its own eye in the text (#1657): the table as a whole has none.
  const trapEyes = trapPart && showsWhole(trapPart.row.block) ? shownEyes : null;
  const rows = { tableEntry, pictures: drawn.pictures, eyes: shownEyes, onTap, onCreature, onTable, ...(giving && { giving }), ...(links && { links }), traps: { has: (rowId: string) => trapRows.has(rowId), onOpen: setOpen } };
  // One alone stands open with nothing to fold it (twn-7).
  const foldOf = (key: string) => (apart.length + more.length === 1 ? { open: true } : { open: fold.open(key), onToggle: () => fold.toggle(key) });
  const eyeOf = (row: BookRow<BookEntry>) => {
    const { id } = row;
    return id !== null && shownEyes ? (
      <span className={shownEyes.glowClass('book-tile__eye', id, null)}>
        <EyeToggle label={`Show players: ${bookRowName(row)}`} shown={shownEyes.shown(id, null)} onChange={() => shownEyes.onToggle(id, null)} />
      </span>
    ) : null;
  };
  const sheet = tiles?.onSheet;
  const onSheet = sheet && parts.find(({ row }) => row.tap?.kind === 'npc' && row.tap.id === sheet.personId);
  return (
    <>
      {sheet && onSheet && createPortal(eyeOf(onSheet.row), sheet.slot)}
      {(live.failed || drawn.eyesFailed) && (
        <PictureFailed
          words={EYES_UNREAD}
          onRetry={() => {
            if (live.failed) live.retry();
            if (drawn.eyesFailed) drawn.retryEyes();
          }}
        />
      )}
      {parts.length === 0 && pictures.length === 0 ? <p className="place-page__hint">{NO_BOOK_TEXT}</p> : <BookRows card={left} {...rows} />}
      {tiles?.slot &&
        createPortal(
          <BookTileList>
            {apart.map(({ kind, key, part }) => (
              <BookTile key={key} kind={kind} title={bookRowName(part.row)} eye={eyeOf(part.row)} {...foldOf(key)}>
                <BookRows card={{ pictures: [], parts: [part], sections: [], sources: [] }} {...rows} inTile />
              </BookTile>
            ))}
            {more.map(({ kind, key, title, words }) => (
              <BookTile key={key} kind={kind} title={title} {...foldOf(key)}>
                {words}
              </BookTile>
            ))}
          </BookTileList>,
          tiles.slot,
        )}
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
