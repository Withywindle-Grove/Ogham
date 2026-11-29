// The party stash's toast (K18e of docs/specs/scene-pack.md, piece F; page 45's FD2 and FD2b, approved 2026-11-26):
// a player's open screen hears of a GM's send to the stash by the log's version (Realtime, as the find card does), reads
// the new find lines it may read, and raises one toast per send it has not yet told, with no Undo (the send was the
// GM's). No card, no count, no tag: it reads nothing of the character's.
import { useEffect, useRef } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadNewestFindLines } from '../modules/expedition/findLines.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { coinAmountIn } from '../modules/inventory/purse.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { stashSends, stashToastWords } from './stashWords.ts';

// The newest find lines read at each reload: more than one whole send (at most 100 things, the coin and the GM's line).
const NEWEST = 200;

/**
 * Raises the stash toast on a player's screen while `on` (the player's own screen: never the GM's, nor the GM's view as
 * the player). The first read after the screen opens, and the first after the device was offline or hidden, only notes
 * where the log stands: a send made while the app was closed or away is told by the stash's row and the Log (sb4-1),
 * and a reload never tells a send twice. A new toast replaces the one showing (sb4-2, tr-7). `book`: drawn in the
 * book's faces, as every toast on the Pack tab is (K29).
 */
export function useStashToast(db: Db, user: CurrentUser, campaignId: string, on: boolean, book: boolean): void {
  const version = useLogVersion();
  const show = useToast();
  // The newest find line read so far; null until the first read (or after the device was away), which tells nothing.
  const mark = useRef<number | null>(null);
  const told = useRef(new Set<string>());
  const inBook = useRef(book);
  useEffect(() => {
    inBook.current = book;
  }, [book]);
  useEffect(() => {
    const away = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) mark.current = null;
    };
    window.addEventListener('offline', away);
    document.addEventListener('visibilitychange', away);
    return () => {
      window.removeEventListener('offline', away);
      document.removeEventListener('visibilitychange', away);
    };
  }, []);
  useEffect(() => {
    if (!on) return;
    let current = true;
    void (async () => {
      const lines = await loadNewestFindLines(db, campaignId, NEWEST);
      if (!current || !lines) return;
      const since = mark.current;
      mark.current = Math.max(since ?? 0, ...lines.map((e) => e.seq));
      // Read while away (offline, or hidden with the line still open): noted, never told (sb4-1).
      if (since === null || !navigator.onLine || document.visibilityState === 'hidden') return;
      const sends = stashSends(lines.filter((e) => e.seq > since)).filter((send) => !told.current.has(send.main.id));
      if (sends.length === 0) return;
      // Told even if a newer reload has begun meanwhile: the mark has moved past these sends.
      const setting = await loadCampaignSetting(db, user.id, campaignId).catch(() => null);
      const coinAmount = coinAmountIn(denominationsOf(setting?.rulesSets ?? []));
      for (const send of sends) {
        told.current.add(send.main.id);
        show({ text: stashToastWords(send, coinAmount), book: inBook.current });
      }
    })();
    return () => {
      current = false;
    };
  }, [db, user.id, campaignId, on, version, show]);
}
