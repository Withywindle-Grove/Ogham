// The toasts after a give at a place (#1672), for treasure there and for what a person there carries: each with the
// give's own Undo, and a refused Undo told in the error toast; and after a thing there is destroyed (#1674).
import type { CurrentUser } from '../core/commands.ts';
import { runCommand } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { undoFind } from '../modules/expedition/findSend.ts';
import { destroyTreasure, giveOutside } from '../modules/expedition/hoardUnits.ts';
import { useToast, useToastSwap } from '../ui/ToastHost.tsx';
import { receiverOverLimit } from './receiverLoad.ts';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';

export function useGiveToasts({ db, user, campaignId, refresh }: { db: Db; user: CurrentUser; campaignId: string; refresh: () => void }) {
  const show = useToast();
  const swap = useToastSwap();
  const undoneBy = (undo: () => Promise<string | null>) =>
    void undo().then((problem) => {
      refresh();
      if (problem) show({ text: problem, error: true });
    });

  /** Units gone from the place, not into play; `on` is the row the command wrote, for its Undo. */
  const gone = (command: string, on: ChangeTarget | null, text: string) =>
    void show({ text, onUndo: () => undoneBy(async () => whyNotUndone(on ? await undoLatest(registry, db, user, campaignId, command, on) : { kind: 'nothing' })) });

  return {
    /** A send inside the party. Past the receiver's limit the same toast says so, once their load is read; never a refusal. */
    async sent(eventId: string, to: string | null, text: string) {
      let undone = false;
      const toast = {
        text,
        onUndo: () => {
          undone = true;
          undoneBy(async () => {
            const back = await runCommand(registry, db, user, undoFind, { campaignId, eventId });
            return back.ok ? null : back.message;
          });
        },
      };
      const id = swap.show(toast);
      const warning = to === null ? null : await receiverOverLimit(db, user, campaignId, to).catch(() => null);
      if (warning && !undone) swap.replace(id, { ...toast, warning });
    },
    /** A gift outside the party (#1732). */
    gaveAway: (on: ChangeTarget | null, to: string, words: string) => gone(giveOutside.name, on, `Gave ${words} away to ${to}.`),
    /** A thing found here destroyed (#1674). */
    destroyed: (on: ChangeTarget | null, words: string) => gone(destroyTreasure.name, on, `Destroyed ${words}.`),
  };
}
