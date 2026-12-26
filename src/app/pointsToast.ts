// The toast after skill points are spent or moved (92-9; #1844): the pop-up closes, so the points leave the view, and the
// toast says them with Undo. One place for the Expertise pop-up and the Player tab's Edit.
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { findLatestChange, undoChange } from '../core/undo.ts';
import { registry } from './services.ts';

/** `target`: the row the command answered, whose change Undo takes back (FX3-15, #941); with none, no Undo. */
export async function pointsToast(
  toast: (toast: { text: string; onUndo?: () => void; error?: boolean }) => void,
  { db, user, campaignId, command, target, text, onUndone }: { db: Db; user: CurrentUser; campaignId: string; command: string; target: ChangeTarget | null | undefined; text: string; onUndone: () => void },
): Promise<void> {
  const found = target ? await findLatestChange(db, campaignId, command, user.id, target) : null;
  const eventId = found?.kind === 'found' ? found.eventId : null;
  toast({
    text,
    ...(eventId
      ? {
          onUndo: () =>
            void runCommand(registry, db, user, undoChange, { campaignId, eventId, authorUserId: user.id }).then((undone) => {
              if (!undone.ok) toast({ text: undone.message, error: true });
              onUndone();
            }),
        }
      : {}),
  });
}
