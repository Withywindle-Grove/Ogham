// The book's text on the GM's place card, wired (#1671; scene-build SB3): the pack entry's `gm.text` through
// `bookRowsOf`, whole (a long GM fact too, pfs-3), and an eye on each row the GM may show. An eye's tap shows or hides
// the row to the group on the page at once (place.showRow, place.hideRow); a refusal puts the eye back and says why. No
// toast: the eye glows once and a second tap undoes it (92-6); the log keeps the change's Undo. The eyes are read again
// when a row's show, its Undo or a group's members change, never on a Next turn (`useBookRowVersion`). Until one read has
// succeeded no eye is drawn: a shut eye would say that players don't read a row they may be reading (#1962).
// A row that a hazard of the place names is a trap (#1697; SB24): its name opens the trap's pop-up, which holds the row's
// own eye, so an eye tapped in either is the same one. Nothing opens by itself when the party comes in.
import { useEffect, useMemo, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { bookCardOf, type BookCard, type BookCardPart } from '../modules/expedition/bookCard.ts';
import { hideBookRow, loadBookRowEyes, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { bookRowsOf, type BookTap } from '../modules/expedition/bookRows.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { trapRowsOf } from '../modules/expedition/trapRows.ts';
import { BookPartWords, BookRows, type BookRowEyes } from '../ui/BookRows.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useBookRowVersion } from './campaignLog.tsx';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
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
  /** The place and the group the eyes show to; or why an eye shows nothing here (read ahead, between expeditions). */
  eyes: { placeId: string; group: number } | { blocked: () => void };
  /** The screen's pop-up for a refusal. */
  explain: (title: string, why: string, button?: Element | null) => void;
  onTap: (tap: BookTap<BookEntry>, button: Element) => void;
  onCreature: (statBlockId: string, button: Element) => void;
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
  const card = useMemo(() => bookCardOf(bookRowsOf(data, entries)), [data, entries]);
  const tableEntry = useMemo(() => tableEntriesOf(entries, packId), [entries, packId]);
  const trapRows = useMemo(() => trapRowsOf(data), [data]);
  /** The row whose trap is open. */
  const [open, setOpen] = useState<string | null>(null);
  const hasRows = card.parts.some(({ row, under }) => row.id !== null || under.some((list) => list.row.id !== null));
  const at = 'placeId' in eyes ? eyes : null;
  const live = useEyes({ db, user, campaignId, at: hasRows ? at : null, explain });

  if (card.parts.length === 0) return <p className="place-page__hint">{NO_BOOK_TEXT}</p>;
  const shownEyes = 'blocked' in eyes ? shutEyes(eyes.blocked) : live.eyes;
  const trap = open === null ? undefined : trapRows.get(open);
  const trapPart = trap && partOf(card, trap.rowId);
  return (
    <>
      {live.failed && <PictureFailed words={EYES_UNREAD} onRetry={live.retry} />}
      <BookRows card={card} tableEntry={tableEntry} eyes={shownEyes} onTap={onTap} onCreature={onCreature} onTable={onTable} traps={{ has: (rowId) => trapRows.has(rowId), onOpen: setOpen }} />
      {trap && trapPart && (
        <TrapPopUp
          db={db}
          user={user}
          campaignId={campaignId}
          {...traps}
          trap={trap}
          words={<BookPartWords part={trapPart} tableEntry={tableEntry} />}
          eye={shownEyes && { shown: shownEyes.shown(trap.rowId, null), onToggle: () => shownEyes.onToggle(trap.rowId, null), glowClass: (className) => shownEyes.glowClass(className, trap.rowId, null) }}
          explain={explain}
          // A late answer closes its own trap only, never one opened since.
          onClose={() => setOpen((now) => (now === trap.rowId ? null : now))}
        />
      )}
    </>
  );
}

/** The row with its lists under it, or the list itself where it is the row asked for. */
function partOf(card: BookCard<BookEntry>, rowId: string): Pick<BookCardPart<BookEntry>, 'row' | 'under'> | undefined {
  return card.parts.flatMap((part) => [part, ...part.under.map(({ row }) => ({ row, under: [] }))]).find(({ row }) => row.id === rowId);
}

/** Eyes that show nothing here: each shut, its tap says why. */
const shutEyes = (blocked: () => void): BookRowEyes => ({ shown: () => false, onToggle: blocked, glowClass: (className) => className });

const eyeKey = (rowId: string, tableRow: number | null) => (tableRow === null ? rowId : `${rowId}#${tableRow}`);

/**
 * The eyes of one place for one group. A tap counts at once and waits for its answer in `asked`; taps on one eye go one
 * after the other, so the last tap is what stays.
 */
function useEyes({ db, user, campaignId, at, explain }: Pick<PlaceBookProps, 'db' | 'user' | 'campaignId' | 'explain'> & { at: { placeId: string; group: number } | null }) {
  const toast = useToast();
  const { glow, glowClass } = useTapGlow();
  const version = useBookRowVersion();
  const [tries, setTries] = useState(0);
  // `shown` is null while no read of this place and group has succeeded.
  const [stored, setStored] = useState<{ at: string; shown: ReadonlySet<string> | null; failed: boolean } | null>(null);
  const [asked, setAsked] = useState<ReadonlyMap<string, boolean>>(new Map());
  const wanted = useRef(new Map<string, boolean>());
  const here = at ? `${at.placeId}|${at.group}` : '';
  // An answer read before a tap's own answer would show the eye as it was: only the newest read counts.
  const reads = useRef(0);

  useEffect(() => {
    if (!at) return;
    const mine = ++reads.current;
    void loadBookRowEyes(db, at.placeId, at.group).then((found) => {
      if (mine !== reads.current) return;
      setStored((was) => (found ? { at: here, shown: new Set(found.map((eye) => eyeKey(eye.rowId, eye.tableRow))), failed: false } : { at: here, shown: was?.at === here ? was.shown : null, failed: true }));
    });
    const newest = reads;
    return () => {
      newest.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `here` names the place and the group
  }, [db, here, version, tries]);

  const now = stored?.at === here ? stored : null;
  const askedKey = (key: string) => `${here}|${key}`;
  const isShown = (key: string) => asked.get(askedKey(key)) ?? now?.shown?.has(key) ?? false;

  async function toggle(rowId: string, tableRow: number | null) {
    if (!at) return;
    const button = tappedButton();
    const key = eyeKey(rowId, tableRow);
    const ask = askedKey(key);
    const want = !(wanted.current.get(ask) ?? isShown(key));
    const waiting = wanted.current.has(ask);
    wanted.current.set(ask, want);
    setAsked((had) => new Map(had).set(ask, want));
    if (waiting) return;
    let refused: string | null = null;
    let sent: boolean | undefined;
    while (refused === null && wanted.current.get(ask) !== sent) {
      sent = wanted.current.get(ask) === true;
      const result = await runCommand(registry, db, user, sent ? showBookRow : hideBookRow, { campaignId, placeId: at.placeId, group: at.group, rowId, ...(tableRow === null ? {} : { tableRow }) });
      if (!result.ok) refused = result.message;
      else {
        const shown = sent;
        // A read under way was asked before this answer.
        reads.current++;
        setStored((was) => (was?.at === here && was.shown ? { ...was, shown: withKey(was.shown, key, shown) } : was));
      }
    }
    wanted.current.delete(ask);
    setAsked((had) => new Map([...had].filter(([k]) => k !== ask)));
    if (refused !== null) return sayFailed(explain, toast, refused, button);
    glow(ask);
  }

  const eyes: BookRowEyes | null = now?.shown
    ? { shown: (rowId, tableRow) => isShown(eyeKey(rowId, tableRow)), onToggle: (rowId, tableRow) => void toggle(rowId, tableRow), glowClass: (className, rowId, tableRow) => glowClass(className, askedKey(eyeKey(rowId, tableRow))) }
    : null;
  return { eyes, failed: now?.failed ?? false, retry: () => setTries((n) => n + 1) };
}

function withKey(keys: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> {
  const next = new Set(keys);
  if (on) next.add(key);
  else next.delete(key);
  return next;
}
