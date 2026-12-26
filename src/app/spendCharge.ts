// Use a charge, wherever it appears (At hand's row, the light's row, the item's sheet): one way to spend it, say so and
// take it back (finding 9 of frame 47-3, ruled "A" by Francis, 28 Nov 2026: a toast with Undo everywhere; page 92
// part 2 keeps that toast only where the count is hidden, `useSpendCharge`).
import { aUnit, chargeUnitOf } from '../core/chargeUnit.ts';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { keepingRow, undoAnswered, undoRunResult } from './undoWords.ts';
import { seemsSpent, useCharge } from '../modules/inventory/charges.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { shownName } from '../modules/inventory/packView.ts';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import type { Run } from './packHelpers.ts';
import { registry } from './services.ts';

/**
 * The words of Use a charge's toast, in the unit the line's copy names ("Used a portion of Rum bottle."; G-233). Never a
 * count: hidden charges stay hidden (hard rule 5).
 */
function chargeUsedWords(line: Pick<InventoryLine, 'name' | 'details'>, spent: boolean): string {
  return spent ? `Nothing happens. ${shownName(line.name)} seems spent.` : `Used ${aUnit(chargeUnitOf(line.details).one)} of ${shownName(line.name)}.`;
}

/** Use with none left ("Rum bottle has no portions left."; dg-6). */
const noneLeftWords = (line: Pick<InventoryLine, 'name' | 'details'>): string => `${line.name} has no ${chargeUnitOf(line.details).many} left.`;

/**
 * Use a charge's tap: an item that is off, or with no charges left, says why through `onNote` (never a disabled
 * button), called within the tap, so the caller's `tappedButton()` finds the tapped button (the pop-up from it, page 92
 * part 2, 92-8; #1357); otherwise `inventory.useCharge` (logged 'simple'). The count shown drops, so no toast; Undo is
 * the log's. With hidden charges (the holder, not the GM), a toast with Undo, the log's Undo of this person's newest use,
 * and with none left, nothing happens and the holder is told it seems spent (ruled 2026-10-24), with the same Undo.
 */
export function useSpendCharge({
  db,
  user,
  campaign,
  line,
  carrier,
  busy,
  run,
  offReason,
  onNote,
  gmHere,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  line: InventoryLine;
  carrier: NamedCarrier;
  busy: boolean;
  run: Run;
  offReason: string | null;
  /** Why the tap does nothing, said from the tapped button: call `tappedButton()` inside it (#1357). */
  onNote: (text: string) => void;
  /** The GM outside the view as the player: they see the hidden count already, so "seems spent" isn't theirs. */
  gmHere: boolean;
}): (where?: { countHidden?: boolean; close?: boolean }) => void {
  const toast = useToast();
  // On the row the use answered (FX3-15, #849): the line, or its secret row for hidden charges.
  const undo = (on: ChangeTarget | null) => () =>
    void run(async () => {
      return undoRunResult(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, useCharge.name, row), on));
    });
  // `countHidden`: the place tapped shows no count (the light's own pop-up shuts and its tile has none; review of #1337,
  // Important 2), so the use is said in a toast with Undo, as for hidden charges.
  // `close`: a use that is saved closes the pop-up it was tapped in; one refused leaves it open (#1836).
  return ({ countHidden = false, close = false } = {}) => {
    if (busy) return;
    if (offReason) return onNote(offReason);
    if (!line.chargesHidden && (line.chargesLeft ?? 0) <= 0) return onNote(noneLeftWords(line));
    void (async () => {
      const ref = { id: line.id, carrier, version: line.version };
      const used = keepingRow(() => runCommand(registry, db, user, useCharge, { line: ref, hidden: line.chargesHidden }));
      const done = await run(used.write, close);
      if (!done) return;
      // Page 92 part 2 (table 92-T): a count the row shows is a result the screen shows, so no toast (Undo in the log);
      // hidden charges show no count, so the person is told, with Undo (an effect out of sight), as is a use from a
      // place that shows no count (`countHidden`).
      if (!countHidden && (!line.chargesHidden || gmHere)) return;
      const spent = line.chargesHidden && !gmHere && (await seemsSpent(db, line.id));
      toast({ text: chargeUsedWords(line, spent), onUndo: undo(used.row()) });
    })();
  };
}
