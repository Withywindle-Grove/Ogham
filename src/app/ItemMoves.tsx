// Drop on an item (B24, ruled 2026-10-25): one sheet with the shared how-many prompt (a stepper starting at the whole
// stack, plus "All N"; single items skip it). The main button names the result ("Drop 3"). The screen runs the change and
// shows the toast. Move to is the item's sheet's own list (moveToPlaces); Give has the app's one Give sheet (GiveSheet.tsx).
import { useState } from 'react';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { countWords, stackable } from '../modules/inventory/packView.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ActionBar } from '../ui/parts.tsx';
import { HowMany } from '../ui/LimitStepper.tsx';

export function MoveSheet({
  line,
  busy,
  onClose,
  onConfirm,
}: {
  line: InventoryLine;
  busy: boolean;
  onClose: () => void;
  onConfirm: (qty: number) => void;
}) {
  const [qty, setQty] = useState(line.qty);
  const many = stackable(line) && line.qty > 1;

  const words = many ? (qty === line.qty ? `all ${countWords(line, qty)}` : countWords(line, qty)) : line.name;
  const verb = many ? `Drop ${qty}` : 'Drop';

  const main = (
    <button type="button" className="button-primary" aria-busy={busy} onClick={() => onConfirm(qty)}>
      {verb}
    </button>
  );
  return (
    <Dialog label={`Drop ${line.name}`} onClose={onClose}>
      {many && (
        <div role="group" aria-label="How many">
          <span className="label">How many</span>
          <HowMany of={line.qty} value={qty} onChange={setQty} />
          <p className="auth__meta">{words}</p>
        </div>
      )}
      {/* The stacked foot on every width (page 96, 96-1B and 96-P1; docs/06 §1): Not now above the accent, the pop-up's
          last child so it stays in view while the list scrolls (the top button scrolled away on a long list, game
          feedback 5 and 14; the phone's bar sat in a wrapper as tall as itself, so it never stuck). */}
      <ActionBar stacked>
        <button type="button" className="button-secondary" onClick={onClose}>
          Not now
        </button>
        {main}
      </ActionBar>
    </Dialog>
  );
}
