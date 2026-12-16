// Page 71's states of the GM's Scene's slice (ST3a, #1200; spec speed-table ST3: "The catching-up pill and the error
// line follow page 71, as on the players' screens"), worked out as the Player screen works them out for a player's
// slices (PlayerScreen.tsx; pst-3, pst-4, pst-6, pst-12). The parts that show them are the players' own: the top row's
// "Catching up…" pill, its sentence (CatchingUpSay on a phone) and the Error line (PlayerStateLine, no-answer).
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { useOnline } from '../ui/creation.tsx';
import { GM_SCENE_SLICE } from './storeSlices.ts';
import { useCatchingUp, useGmScene, useNoAnswerAt } from './useCampaignStore.ts';

export interface GmSceneStates {
  /** The top row's pill (pst-3), while a read has been out a second over the last content; undefined: none. */
  pill: { open: boolean; onToggle: () => void } | undefined;
  /** The pill's sentence is open (pst-6). */
  sayShown: boolean;
  /** The Error line over the last content (pst-4): the newest read got no answer, online. */
  noAnswer: boolean;
  /** The Error line's Try again: the slice read again; what is on the screen stays. */
  retry: () => void;
}

/**
 * The states of the GM's Scene's slice for `userId` (null: the Scene isn't shown, and nothing is read or watched). With
 * nothing read yet, the Scene's own error shows instead (SceneTime.tsx), so the line here needs last content.
 */
export function useGmSceneStates(db: Db, userId: string | null, campaignId: string): GmSceneStates {
  const read = useGmScene(db, userId, campaignId);
  const on = userId !== null && read.status !== 'refused';
  // A read that failed while the device was offline does not count once it is back: only one that got no answer after
  // it came back online (pst-4), as on the Player screen.
  const online = useOnline();
  const noAnswerAt = useNoAnswerAt(db, userId, campaignId, GM_SCENE_SLICE);
  const [backOnlineAt, setBackOnlineAt] = useState(0);
  useEffect(() => {
    const back = () => setBackOnlineAt(Date.now());
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, []);
  const noAnswer = on && read.failed && read.value !== null && online && noAnswerAt > backOnlineAt;
  const slow = useCatchingUp(db, userId, campaignId, GM_SCENE_SLICE);
  const catchingUp = on && !read.failed && slow;
  // Its sentence (pst-6), open from a tap on the pill until any tap closes it, or the fresh data is in.
  const [sayOpen, setSayOpen] = useState(false);
  const sayShown = catchingUp && sayOpen;
  if (!catchingUp && sayOpen) setSayOpen(false);
  useEffect(() => {
    if (!sayShown) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.offline-pill')) return;
      setSayOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [sayShown]);
  return {
    pill: catchingUp ? { open: sayOpen, onToggle: () => setSayOpen((open) => !open) } : undefined,
    sayShown,
    noAnswer,
    retry: read.retry,
  };
}
