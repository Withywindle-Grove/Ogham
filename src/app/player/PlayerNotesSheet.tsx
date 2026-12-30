// A player's Notes (scene-build SB14 "Notes", scn-3; #1692; the look of page 97's 97-G7): one writing box, opened from
// the Caller tile. It saves as the player types (`notesWriter`). The GM opens the same page in the player's view, to
// read only. No title: the tile just tapped says it (Francis, 2026-12-22).
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { loadPlayerNotes, type PlayerNotes } from '../../modules/expedition/playerNotes.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { tappedButton } from '../../ui/onScreen.ts';
import { InfoButton, SkeletonRows } from '../../ui/parts.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { useSticky } from '../stickyState.ts';
import { NOTES_FULL, notesWriter, type NotesNow, type NotesWriter } from './notesWriter.ts';
import './PlayerNotesSheet.css';

const UNREAD = "Couldn't load the notes. Check your connection and try again.";

function Unread({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="player-notes">
      <p className="form-error" role="alert">
        {UNREAD}
      </p>
      <button type="button" className="button-secondary player-notes__act" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** The line under the box: what became of the words, and the one act that is due, if any. */
function State({ now, writer }: { now: NotesNow; writer: NotesWriter }) {
  if (now.status === 'failed') {
    return (
      <>
        <p className="form-error" role="alert">
          Couldn't save. What you typed is kept here.
        </p>
        <button type="button" className="button-secondary player-notes__act" onClick={writer.flush}>
          Try again
        </button>
      </>
    );
  }
  if (now.status === 'changed') {
    return (
      <>
        <p className="form-error" role="alert">
          You wrote on another device since. Which page stays?
        </p>
        <div className="player-notes__acts">
          <button type="button" className="button-secondary" onClick={writer.keepMine}>
            This one
          </button>
          <button type="button" className="button-secondary" onClick={writer.takeOther}>
            The other one
          </button>
        </div>
      </>
    );
  }
  const words = now.body.length >= NOTES_FULL ? 'The page is full.' : now.status === 'waiting' ? 'Saving' : now.status === 'saved' ? 'Saved' : '';
  return <p className="player-notes__state">{words}</p>;
}

function OwnNotes({ db, user, campaignId, onClose }: { db: Db; user: CurrentUser; campaignId: string; onClose: () => void }) {
  const fresh = useMemo(() => notesWriter(db, user, campaignId), [db, user, campaignId]);
  // Kept past the sheet: the page typed and closed goes on saving, and one that failed is here when it opens again; only
  // for who typed it, since what is kept outlives a sign-out (hard rule 5).
  const [writer] = useSticky(`playerNotes:${user.id}:${campaignId}`, fresh);
  const now = useSyncExternalStore(writer.subscribe, writer.now);
  const about = useBlockedSheet();
  const state = useId();
  const show = useToast();
  useEffect(() => {
    writer.open();
    const away = () => {
      if (document.visibilityState === 'hidden') writer.flush();
    };
    document.addEventListener('visibilitychange', away);
    return () => {
      document.removeEventListener('visibilitychange', away);
      // Changed on another device: no Try again, which could only be refused again. The sheet, opened again, asks.
      writer.leave((why) => show({ text: "Your notes weren't saved", error: true, ...(why === 'failed' ? { action: { label: 'Try again', run: writer.flush } } : {}) }));
    };
  }, [writer, show]);
  const info = <InfoButton label="Notes" onOpen={() => about.explain('Your GM can read this.', '', tappedButton())} />;
  return (
    <Dialog label="Notes" titleInfo={info} onClose={onClose}>
      {now.status === 'loading' ? (
        <SkeletonRows rows={4} label="Loading your notes" />
      ) : now.status === 'unread' ? (
        <Unread onRetry={writer.open} />
      ) : (
        <div className="player-notes">
          <textarea className="field__input field__textarea player-notes__page" aria-label="Your notes" aria-describedby={state} maxLength={NOTES_FULL} value={now.body} onChange={(e) => writer.type(e.target.value)} />
          <div id={state} className="player-notes__foot">
            <State now={now} writer={writer} />
          </div>
        </div>
      )}
      {about.sheet}
    </Dialog>
  );
}

function ReadNotes({ db, campaignId, playerId, onClose }: { db: Db; campaignId: string; playerId: string; onClose: () => void }) {
  const [page, setPage] = useState<PlayerNotes | null | 'error'>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current = true;
    void loadPlayerNotes(db, campaignId, playerId).then((found) => current && setPage(found ?? 'error'));
    return () => {
      current = false;
    };
  }, [db, campaignId, playerId, tries]);
  return (
    <Dialog label="Notes" firstRow={null} onClose={onClose}>
      {page === null ? (
        <SkeletonRows rows={4} label="Loading the notes" />
      ) : page === 'error' ? (
        <Unread
          onRetry={() => {
            setPage(null);
            setTries((n) => n + 1);
          }}
        />
      ) : (
        <p className={`player-notes__read${page.body ? '' : ' player-notes__read--none'}`}>{page.body || 'Nothing written yet.'}</p>
      )}
    </Dialog>
  );
}

/** `reads`: the player whose page the GM reads; null for the signed-in player's own. */
export function PlayerNotesSheet({ reads, ...rest }: { db: Db; user: CurrentUser; campaignId: string; reads: string | null; onClose: () => void }) {
  return <SheetScope.Provider value>{reads === null ? <OwnNotes {...rest} /> : <ReadNotes {...rest} playerId={reads} />}</SheetScope.Provider>;
}
