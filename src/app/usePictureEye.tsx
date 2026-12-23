// The eye on a creature's or a person's picture for the group on the page (scene-build SB4, "Pictures"; #1673; 97-G32).
// A tap shows at once and glows, with no toast (92-6); a second tap undoes it, and the log keeps its Undo.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { hidePicture, loadPictureEye, type PictureEye, type PictureInput } from '../modules/expedition/pictureShows.ts';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { usePicturesVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { showEntryPicture } from './showEntryPicture.ts';
import { useTapGlow } from './tapGlow.ts';

export interface PictureEyeView {
  /** Null while it is read, or where the entry has no picture that may be shown: no eye. */
  shown: boolean | null;
  toggle: () => void;
  glowClass: (className: string) => string;
  /** The read failed: the sheet says so, with Try again. */
  failed: boolean;
  retry: () => void;
}

/** `showHeld`: says why the picture can't be shown from here; hiding one that players still see works all the same. */
export function usePictureEye({
  db,
  user,
  at,
  showHeld,
  explain,
}: {
  db: Db;
  user: CurrentUser;
  at: PictureInput;
  showHeld: ((button: Element | null) => void) | null;
  explain: (title: string, why: string, button?: Element | null) => void;
}): PictureEyeView {
  const toast = useToast();
  const { glow, glowClass } = useTapGlow();
  const version = usePicturesVersion();
  const [tries, setTries] = useState(0);
  const [eye, setEye] = useState<PictureEye | null>(null);
  const [failed, setFailed] = useState(false);
  // The tap under way: what it asks for. Another tap while it runs changes what is asked, and goes after it.
  const [asked, setAsked] = useState<boolean | null>(null);
  const wanted = useRef<boolean | null>(null);
  // An answer read before a tap's own answer would show the eye as it was: only the newest read counts.
  const reads = useRef(0);
  const key = `${at.campaignId}|${at.group}|${at.entry.packId}|${at.entry.kind}|${at.entry.entryId}`;

  useEffect(() => {
    const mine = ++reads.current;
    void loadPictureEye(db, at).then((found) => {
      if (mine !== reads.current) return;
      if (found) setEye(found);
      setFailed(!found);
    });
    const newest = reads;
    return () => {
      newest.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the picture and the group
  }, [db, key, version, tries]);

  const shown = eye?.picture ? (asked ?? eye.shown) : null;

  async function toggle() {
    if (shown === null) return;
    const button = tappedButton();
    const waiting = wanted.current !== null;
    const want = !(wanted.current ?? shown);
    if (want && showHeld) return showHeld(button);
    wanted.current = want;
    setAsked(want);
    if (waiting) return;
    let refused: string | null = null;
    let sent: boolean | null = null;
    while (refused === null && wanted.current !== sent) {
      sent = wanted.current;
      const result = sent ? await showEntryPicture(registry, db, user, at) : await runCommand(registry, db, user, hidePicture, at);
      if (!result.ok) refused = result.message;
      else {
        const now = sent;
        // A read under way was asked before this answer.
        reads.current++;
        setEye((was) => was && { ...was, shown: now });
      }
    }
    wanted.current = null;
    setAsked(null);
    if (refused !== null) return sayFailed(explain, toast, refused, button);
    glow(key);
  }

  return { shown, toggle: () => void toggle(), glowClass: (className) => glowClass(className, key), failed: failed && eye === null, retry: () => setTries((n) => n + 1) };
}
