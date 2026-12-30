// The GM's Notes (scene-build SB6; #1677): `PlaceNotesSheet`, one writing box for the place on the page (97-G7), opened
// from the Caller tile's Notes; it saves as the GM types into the place's own notes, which only the GM reads. And
// `GmNotesList`, "GM notes" in the app menu: every place with notes, the newest first; a tap opens that place's box, and
// Back returns to the list. No titles: what was tapped already said it (Francis, 2026-12-22).
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { GM_NOTES_FULL, loadNotedPlaces, loadPlacePage, splitNotes, type NotedPlace } from '../modules/expedition/gmNotes.ts';
import { editPlace, type Place } from '../modules/expedition/placePlay.ts';
import { keyedName } from '../modules/expedition/placeTree.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { ListRow, RowList, SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { pageWriter, type PageNow, type PageWriter } from './pageWriter.ts';
import { registry } from './services.ts';
import { useSticky } from './stickyState.ts';
import './GmNotes.css';

const nameOf = (place: Place) => keyedName(place.pack?.key ?? null, place.name);

/** What a pop-up of notes stands in: a sheet on a phone, in the book's faces wherever it opens from. */
function NotesScope({ children }: { children: ReactNode }) {
  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>{children}</BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}

function Unread({ words, onRetry }: { words: string; onRetry: () => void }) {
  return (
    <div className="gm-notes">
      <ErrorLine>{words}</ErrorLine>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

/** Under the box: the one act that is due, if any. */
function Due({ now, writer }: { now: PageNow; writer: PageWriter }) {
  if (now.status === 'failed') {
    return (
      <>
        <ErrorLine>Couldn't save. What you typed is kept here.</ErrorLine>
        <div className="dialog__actions">
          <button type="button" className="button-secondary" onClick={writer.flush}>
            Try again
          </button>
        </div>
      </>
    );
  }
  if (now.status !== 'changed') return null;
  return (
    <>
      <ErrorLine>These notes changed somewhere else since. Which ones stay?</ErrorLine>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" onClick={writer.keepMine}>
          These
        </button>
        <button type="button" className="button-secondary" onClick={writer.takeOther}>
          The other ones
        </button>
      </div>
    </>
  );
}

/** What became of the words, beside the ✕. */
const stateOf = (now: PageNow) => ([...now.body].length >= GM_NOTES_FULL ? 'The page is full.' : now.status === 'waiting' ? 'Saving' : now.status === 'saved' ? 'Saved' : '');

function placeWriter(db: Db, user: CurrentUser, place: Place): PageWriter {
  return pageWriter({
    load: () => loadPlacePage(db, place),
    save: async (body, from) => {
      const result = await runCommand(registry, db, user, editPlace, { campaignId: place.campaignId, place: { ...place, notes: null, notesVersion: from.version }, notes: splitNotes(body) });
      return result.ok ? result.value.notesVersion : result.reason === 'stale' ? 'stale' : null;
    },
  });
}

/** Give it a `key` of the place's id: the writer is one place's. */
export function PlaceNotesSheet({ db, user, place, onBack, onClose }: { db: Db; user: CurrentUser; place: Place; onBack?: () => void; onClose: () => void }) {
  const fresh = useMemo(() => placeWriter(db, user, place), [db, user, place]);
  // Kept past the sheet: a page typed and closed goes on saving, and one that failed is here when it opens again; only
  // for who typed it, since what is kept outlives a sign-out (hard rule 5).
  const [writer] = useSticky(`gmNotes:${user.id}:${place.id}`, fresh);
  const now = useSyncExternalStore(writer.subscribe, writer.now);
  const state = useId();
  const show = useToast();
  const name = nameOf(place);
  // A new name is not a reason to leave the page and open it again.
  const nameNow = useRef(name);
  useEffect(() => {
    nameNow.current = name;
  }, [name]);
  useEffect(() => {
    writer.open();
    const away = () => {
      if (document.visibilityState === 'hidden') writer.flush();
    };
    document.addEventListener('visibilitychange', away);
    return () => {
      document.removeEventListener('visibilitychange', away);
      // Changed somewhere else: no Try again, which could only be refused again. The sheet, opened again, asks.
      writer.leave((why) => show({ text: `Notes on ${nameNow.current} weren't saved`, error: true, ...(why === 'failed' ? { action: { label: 'Try again', run: writer.flush } } : {}) }));
    };
  }, [writer, show]);
  return (
    <NotesScope>
      <Dialog
        label="Notes"
        firstRow={
          <p id={state} className="gm-notes__state">
            {stateOf(now)}
          </p>
        }
        onBack={onBack}
        onEscape={onBack}
        onClose={onClose}
      >
        {now.status === 'loading' ? (
          <SkeletonRows rows={4} label="Loading the notes" />
        ) : now.status === 'unread' ? (
          <Unread words="Couldn't load the notes. Check your connection and try again." onRetry={writer.open} />
        ) : (
          <div className="gm-notes">
            <textarea
              className="field__input field__textarea gm-notes__page"
              aria-label={`Your notes on ${name}`}
              aria-describedby={state}
              maxLength={GM_NOTES_FULL}
              value={now.body}
              onChange={(e) => writer.type(e.target.value)}
            />
            <Due now={now} writer={writer} />
          </div>
        )}
      </Dialog>
    </NotesScope>
  );
}

export function GmNotesList({ db, user, campaignId, onClose }: { db: Db; user: CurrentUser; campaignId: string; onClose: () => void }) {
  const [found, setFound] = useState<NotedPlace[] | null | 'error'>(null);
  const [tries, setTries] = useState(0);
  const [open, setOpen] = useState<Place | null>(null);
  // Read again as the log moves, and on the way back from a place's page.
  const log = useLogVersion();
  const listed = open === null;
  useEffect(() => {
    if (!listed) return;
    let current = true;
    void loadNotedPlaces(db, campaignId).then((places) => current && setFound(places ?? 'error'));
    return () => {
      current = false;
    };
  }, [db, campaignId, tries, log, listed]);
  if (open) return <PlaceNotesSheet key={open.id} db={db} user={user} place={open} onBack={() => setOpen(null)} onClose={onClose} />;
  const some = Array.isArray(found) && found.length > 0;
  return (
    <NotesScope>
      <Dialog label="GM notes" firstRow={some ? <p className="gm-notes__state">Newest first.</p> : null} onClose={onClose}>
        {found === null ? (
          <SkeletonRows rows={4} label="Loading your notes" />
        ) : found === 'error' ? (
          <Unread
            words="Couldn't load your notes. Check your connection and try again."
            onRetry={() => {
              setFound(null);
              setTries((n) => n + 1);
            }}
          />
        ) : some ? (
          <div className="tile-surface gm-notes__list">
            <RowList label="Places with notes">
              {found.map(({ place, first }) => (
                <ListRow key={place.id} title={nameOf(place)} sub={<span className="gm-notes__first">{first}</span>} openLabel={`${nameOf(place)}: ${first}`} onOpen={() => setOpen(place)} />
              ))}
            </RowList>
          </div>
        ) : (
          <p className="gm-notes__none">No notes yet. On the Scene, tap the caller, then Notes, to write about the place you're in.</p>
        )}
      </Dialog>
    </NotesScope>
  );
}
