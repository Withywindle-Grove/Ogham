// The GM's Notes (scene-build SB6; #1677): `PlaceNotesSheet`, one writing box for the place on the page (97-G7), opened
// from the Caller tile's Notes; it saves as the GM types into the place's own notes, which only the GM reads. And
// `GmNotesList`, "GM notes" in the app menu: every place with notes, the newest first; a tap opens that place's box, and
// Back returns to the list. No titles: what was tapped already said it (Francis, 2026-12-22).
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { GM_NOTES_FULL, loadNotedPlaces, loadPlacePage, splitNotes, type NotedPlace } from '../modules/expedition/gmNotes.ts';
import { editPlace, type Place } from '../modules/expedition/placePlay.ts';
import { keyedName } from '../modules/expedition/placeTree.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ListRow, RowList, SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { pageWriter, type PageNow, type PageWriter } from './pageWriter.ts';
import { registry } from './services.ts';
import { useSticky } from './stickyState.ts';
import './GmNotes.css';

const nameOf = (place: Place) => keyedName(place.pack?.key ?? null, place.name);

function Unread({ words, onRetry }: { words: string; onRetry: () => void }) {
  return (
    <div className="gm-notes">
      <p className="form-error" role="alert">
        {words}
      </p>
      <button type="button" className="button-secondary gm-notes__act" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** Under the box: the one act that is due, if any. */
function Due({ now, writer }: { now: PageNow; writer: PageWriter }) {
  if (now.status === 'failed') {
    return (
      <>
        <p className="form-error" role="alert">
          Couldn't save. What you typed is kept here.
        </p>
        <button type="button" className="button-secondary gm-notes__act" onClick={writer.flush}>
          Try again
        </button>
      </>
    );
  }
  if (now.status !== 'changed') return null;
  return (
    <>
      <p className="form-error" role="alert">
        These notes changed somewhere else since. Which ones stay?
      </p>
      <div className="gm-notes__acts">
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
    <SheetScope.Provider value>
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
    </SheetScope.Provider>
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
    <SheetScope.Provider value>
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
          <RowList label="Places with notes">
            {found.map(({ place, first }) => (
              <ListRow key={place.id} title={nameOf(place)} sub={<span className="gm-notes__first">{first}</span>} openLabel={`${nameOf(place)}: ${first}`} onOpen={() => setOpen(place)} />
            ))}
          </RowList>
        ) : (
          <p className="gm-notes__none">No notes yet. On the Scene, tap the caller, then Notes, to write about the place you're in.</p>
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}
