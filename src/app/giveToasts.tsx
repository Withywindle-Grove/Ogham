// The toasts after a give at a place (#1672), for treasure there and for what a person there carries: each with the
// give's own Undo, and a refused Undo told in the error toast; and after a thing there is destroyed (#1674). `back`: what
// else the Undo puts back once the thing is, where the give ended something (an encounter); it answers why it couldn't.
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

type Back = () => Promise<string | null>;

export function useGiveToasts({ db, user, campaignId, refresh, whileUndoing = async (undo) => void (await undo()) }: { db: Db; user: CurrentUser; campaignId: string; refresh: () => void; whileUndoing?: (undo: () => Promise<unknown>) => Promise<void> }) {
  const show = useToast();
  const swap = useToastSwap();
  const undoneBy = (undo: () => Promise<string | null>, back?: Back) =>
    void whileUndoing(async () => {
      const refused = await undo();
      // Read again before `back` too: a read asked before the Undo could still say that nothing is left, and end it again.
      refresh();
      const problem = refused ?? (back ? await back() : null);
      if (back) refresh();
      if (problem) show({ text: problem, error: true });
    });

  /** Units gone from the place, not into play; `on` is the row the command wrote, for its Undo. */
  const gone = (command: string, on: ChangeTarget | null, text: string, back?: Back) =>
    void show({ text, onUndo: () => undoneBy(async () => whyNotUndone(on ? await undoLatest(registry, db, user, campaignId, command, on) : { kind: 'nothing' }), back) });

  return {
    /** A send inside the party. Past the receiver's limit the same toast says so, once their load is read; never a refusal. */
    async sent(eventId: string, to: string | null, text: string, back?: Back) {
      let undone = false;
      const toast = {
        text,
        onUndo: () => {
          undone = true;
          undoneBy(async () => {
            const undid = await runCommand(registry, db, user, undoFind, { campaignId, eventId });
            return undid.ok ? null : undid.message;
          }, back);
        },
      };
      const id = swap.show(toast);
      const warning = to === null ? null : await receiverOverLimit(db, user, campaignId, to).catch(() => null);
      if (warning && !undone) swap.replace(id, { ...toast, warning });
    },
    /** A gift outside the party (#1732). */
    gaveAway: (on: ChangeTarget | null, to: string, words: string, back?: Back) => gone(giveOutside.name, on, `Gave ${words} away to ${to}.`, back),
    /** A thing found here destroyed (#1674). */
    destroyed: (on: ChangeTarget | null, words: string) => gone(destroyTreasure.name, on, `Destroyed ${words}.`),
  };
}
