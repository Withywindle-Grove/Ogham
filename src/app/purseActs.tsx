// What a coin pop-up does once its amount is right (moved out of PurseSheet.tsx by #1880, for the Purse on the Pack and
// Player tabs to share): a change shown at once with its toast, and the Undo of a coin change.
import type { ChangeTarget, CommandResult, CurrentUser } from '../core/commands.ts';
import { showUndo, tapRequest } from '../core/commandQueue.ts';
import type { Db } from '../core/supabase.ts';
import { dropUndo, undoGone } from '../core/tapUndo.ts';
import { undoLatest } from '../core/undo.ts';
import type { NamedCarrier } from '../modules/inventory/inventory.ts';
import { heldNow, purseKey } from '../modules/inventory/purse.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { useTapToast } from './tapShown.tsx';
import { answeredRow, whyNotUndone } from './undoWords.ts';

/** `carrier`: whose purse the pop-up is on. `onChanged`: coin moved, or a move was undone. */
export function usePurseActs({ db, user, carrier, onClose, onChanged }: { db: Db; user: CurrentUser; carrier: NamedCarrier; onClose: () => void; onChanged: () => void }) {
  const show = useToast();
  const tapToast = useTapToast();
  const { campaignId, name } = carrier;

  /**
   * Undoes this person's newest change of a kind on the purse the command answers (#711; FX3-15, #941): Undo on one
   * purse leaves another purse's change of the same kind. `answered`: that row, or, for a tap shown at once, its answer
   * still to come.
   */
  async function undo(type: string, answered: ChangeTarget | null | undefined | Promise<ChangeTarget | null | undefined>, request?: string) {
    // A spend shown at once is undone at once (DC1, #884): the coin comes back now, before the tap's answer is in.
    // A give or a take shown at once (DC7, #892) too, by this purse's coin key (the stash's by its place).
    const shown = carrier.actorId !== null || carrier.locationId !== null ? showUndo(db, user.id, campaignId, type, { value: purseKey(carrier), request }) : null;
    const on = await answered;
    // With no row to undo on, the coin shown back fades with the words (DC1's [fix]; review S16); a tap that went back
    // already shows its own.
    if (!on && shown) dropUndo(shown, undoGone(shown) ? null : whyNotUndone({ kind: 'nothing' }));
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaignId, type, on, undefined, shown) : { kind: 'nothing' });
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  }

  /**
   * A spend, a give or a take shown at once (DC7, #892), the coin moves as the pop-up shuts, with the toast and
   * Undo; refused or unanswered, the toast turns into the error toast and the coin comes back (pst-1, pst-9). A purse
   * short of coin by then is "someone changed this first", with what it holds now.
   */
  function moveAtOnce<T>(tap: Promise<CommandResult<T>>, text: string, type: string, keys: string[]) {
    onClose();
    const short = (result: { reason: string; message: string }) => {
      const now = heldNow(result.message, name);
      return now ? { reason: 'stale', now } : { reason: result.reason, now: null };
    };
    // The tap's own request: a second move stands on the same coin before this one's Undo is tapped (std-49).
    const request = tapRequest(db, user.id, campaignId, type, purseKey(carrier));
    void tapToast(tap, { text, onUndo: () => void undo(type, tap.then(answeredRow), request) }, { db, campaignId, keys, undoAtOnce: true }, short).then((result) => {
      if (result.ok) onChanged();
    });
  }

  return { undo, moveAtOnce };
}
