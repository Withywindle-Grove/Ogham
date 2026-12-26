// The toast after skill points are spent or moved (92-9; #1844): the pop-up closes, so the points leave the view, and the
// toast says them with Undo. One place for the Expertise pop-up and the Player tab's Edit.
import type { ChangeTarget, CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { registry } from './services.ts';
import { undoAnswered, whyNotUndone } from './undoWords.ts';

/** `target`: the row the command answered, whose change Undo takes back (FX3-15, #941); with none, no Undo. */
export function pointsToast(
  toast: (toast: { text: string; onUndo?: () => void; error?: boolean }) => void,
  { db, user, campaignId, command, target, text, onUndone }: { db: Db; user: CurrentUser; campaignId: string; command: string; target: ChangeTarget | null | undefined; text: string; onUndone: () => void },
): void {
  toast({
    text,
    ...(target
      ? {
          onUndo: () =>
            void undoAnswered((on) => undoLatest(registry, db, user, campaignId, command, on), target).then((undone) => {
              const why = whyNotUndone(undone);
              if (why) toast({ text: why, error: true });
              onUndone();
            }),
        }
      : {}),
  });
}
