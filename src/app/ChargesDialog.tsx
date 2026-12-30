// The charges prompt for the GM when a charged item is first handed out (part of the Pack; ruled 2026-10-24).
import { capitalised, gmChargeUnitOf } from '../core/chargeUnit.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { recordRoll } from '../core/rolls.ts';
import { chargesOf, chargesWithheld, setCharges, type ChargeRules } from '../modules/inventory/charges.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { RollPrompt } from '../ui/RollPrompt.tsx';
import type { Run } from './packHelpers.ts';
import { registry } from './services.ts';

/** The charges prompt for the GM when a charged item is first handed out: the roll, or Later (from its flag). */
export function ChargesDialog({
  db,
  user,
  line,
  rules,
  campaignId,
  carrier,
  busy,
  run,
  onDone,
  entry = null,
}: {
  db: Db;
  user: CurrentUser;
  line: InventoryLine;
  rules: ChargeRules;
  campaignId: string;
  carrier: NamedCarrier;
  busy: boolean;
  run: Run;
  onDone: () => void;
  /** The GM's copy of the item's entry: its unit names the roll (piece C; the line's copy's when null), and its dice are
   *  the roll's where the line withholds them (#1995). */
  entry?: ResolvedEntry | null;
}) {
  const dice = chargesOf(line, rules, false, entry?.data)?.dice ?? null;
  if (dice === null) return null;
  const hidden = line.chargesHidden || rules.hidden || chargesWithheld(line);
  // The roll named for what it fills ("Portions (3)"; G-233), in the GM's copy's unit (the prompt is the GM's).
  const label = capitalised(gmChargeUnitOf(entry?.data, line.details).many);
  return (
    <Dialog label={`${label} of ${line.name}`} onClose={onDone}>
      <RollPrompt
        label={label}
        expression={dice}
        busy={busy}
        onCancel={onDone}
        onRolled={(value) =>
          void run(async () => {
            const rolled = await runCommand(registry, db, user, recordRoll, { campaignId, expression: dice, result: value, purpose: 'charges', gmOnly: hidden });
            if (!rolled.ok) return rolled;
            return runCommand(registry, db, user, setCharges, { line: { id: line.id, carrier }, value, hidden, roll: `${dice} → ${value}` });
          }).then((done) => done && onDone())
        }
      />
      {hidden && <p className="auth__meta">Only you see this count.</p>}
    </Dialog>
  );
}
