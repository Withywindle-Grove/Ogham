// The GM's note on what a player added or moved (PLT10, PLT11; #1843; page 99, 99-G3 and 99-H1, approved 2026-12-22): one
// tile a player among the GM's notices, with Undo beside the words, on a phone under them. ✕ puts it away on all the
// GM's devices; Undo takes back what is left and says so. The note is worked out from the log (addedNotes.ts), and both
// acts name the newest line it showed, so an add the GM has not read stays open. No player's screen reads it.
import { useCallback } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadAddedNotes, putAddedAway, takeBackAdded, type AddedNote } from '../modules/inventory/addedNotes.ts';
import { Icon } from '../ui/icons.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { addedIcon, addedWords, takenBackWords, type AddedNames } from './addedWords.ts';
import { useAddedVersion } from './campaignLog.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { useLiveRead } from './liveRead.ts';
import { registry } from './services.ts';
import { usePhone } from './useWide.ts';
import './GmAddedNotes.css';

const asRead = (notes: AddedNote[]) => notes;

/** `active`: the GM's Scene shows. `players`: null until they are read, and until then no note shows. */
export function GmAddedNotes({ db, user, campaignId, active, players, setting }: { db: Db; user: CurrentUser; campaignId: string; active: boolean; players: AddedNames['players'] | null; setting: AddedNames['setting'] }) {
  const load = useCallback(() => loadAddedNotes(db, campaignId), [db, campaignId]);
  const notes = useLiveRead({ load, hold: asRead, active, version: useAddedVersion() });
  const phone = usePhone();
  const show = useToast();
  if (!players) return null;
  const names = { players, setting };

  /** The tile goes at once; refused, it is back and a toast says why. */
  const act = async (note: AddedNote, send: () => Promise<CommandResult<unknown>>) => {
    const refused = await notes.tap((now) => now.filter((n) => n.playerUserId !== note.playerUserId), send);
    if (refused !== null) show({ text: refused, error: true });
  };
  const takeBack = (note: AddedNote) =>
    act(note, async () => {
      const taken = await runCommand(registry, db, user, takeBackAdded, { campaignId, playerUserId: note.playerUserId, through: note.through });
      if (taken.ok) show({ text: takenBackWords(taken.value, note, names) });
      return taken;
    });

  const notices = (notes.value ?? []).map((note): GmNotice => {
    const words = addedWords(note, names);
    return {
      id: note.playerUserId,
      icon: addedIcon(note),
      words,
      onClose: () => void act(note, () => runCommand(registry, db, user, putAddedAway, { campaignId, playerUserId: note.playerUserId, through: note.through })),
      [phone ? 'below' : 'side']: <UndoAdded words={words} onUndo={() => void takeBack(note)} />,
    };
  });
  return <GmNoticeSource source="added" notices={notices} />;
}

export function UndoAdded({ words, onUndo }: { words: string; onUndo: () => void }) {
  return (
    <button type="button" className="button-secondary added-note__undo" aria-label={`Undo: ${words}`} onClick={onUndo}>
      <Icon name="anticlockwise-rotation" size={20} />
      Undo
    </button>
  );
}
