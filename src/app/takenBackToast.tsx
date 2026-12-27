// The player's word of the GM's Undo on what they added (PLT10, #1843): one toast on their open screen, in the log's own
// words, "Your GM took back 20 silver (of 30) and Rope from Brannoch." The log's lines of the take-back bring it
// (campaignLog.tsx), so nothing is read until there is one. One made while the app was closed or away is told by the Log.
import { useEffect, useRef } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { describeEntry, loadLogNames } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { loadTakenFrom } from '../modules/inventory/addedNotes.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { coinAmountIn } from '../modules/inventory/purse.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useHeardTakeBacks } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { registry } from './services.ts';

/** `on`: the player's own screen, never the GM's. `book`: drawn in the book's faces, as every toast on the Pack tab. */
export function useTakenBackToast(db: Db, user: CurrentUser, campaignId: string, on: boolean, book: boolean): void {
  const heard = useHeardTakeBacks();
  const show = useToast();
  // What was heard before this screen opened is the Log's to tell.
  const told = useRef<Set<string> | null>(null);
  const inBook = useRef(book);
  useEffect(() => {
    inBook.current = book;
  }, [book]);
  useEffect(() => {
    if (told.current === null) {
      told.current = new Set(heard);
      return;
    }
    for (const request of heard) {
      if (told.current.has(request)) continue;
      told.current.add(request);
      if (!on) continue;
      void (async () => {
        const entry = await loadTakenFrom(db, campaignId, request, user.id);
        if (!entry) return;
        const [names, setting] = await Promise.all([loadLogNames(db, campaignId, user.id), loadCampaignSetting(db, user.id, campaignId).catch(() => null)]);
        // Whoever of the GMs did it, as every toast says it.
        if (entry.main.actorUserId) names.people.set(entry.main.actorUserId, 'Your GM');
        show({ text: describeEntry(entry, { ...names, coinAmount: coinAmountIn(denominationsOf(setting?.rulesSets ?? [])) }, registry), book: inBook.current });
      })();
    }
  }, [db, user.id, campaignId, on, heard, show]);
}
