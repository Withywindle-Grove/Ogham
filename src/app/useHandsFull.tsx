// "Both hands full. Which do you replace?" (docs/specs/pack-tab.md, PKT5; #1876; 100-P7, Q7): asked from the button that
// puts a thing in hand, on every screen that has one. The rule is the equip plan's (wieldHands.ts, `ask`).
import { useCallback, useState, type ReactNode } from 'react';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { shownName } from '../modules/inventory/packView.ts';
import { HANDS_FULL } from '../modules/inventory/wieldHands.ts';
import { ButtonAsk } from '../ui/ButtonAsk.tsx';
import { onScreen } from '../ui/onScreen.ts';

/** `ask(held, button, onPick)` asks which of `held` goes; nothing changes until one is picked. Render `question` once. */
export function useHandsFull(): { question: ReactNode; ask: (held: readonly InventoryLine[], button: Element | null, onPick: (id: string) => void) => void } {
  const [open, setOpen] = useState<{ held: readonly InventoryLine[]; button: Element; onPick: (id: string) => void } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  return {
    question: open && (
      <ButtonAsk
        {...HANDS_FULL}
        answers={open.held.map((l) => ({ id: l.id, label: shownName(l.name) }))}
        anchor={open.button}
        onPick={(id) => {
          close();
          open.onPick(id);
        }}
        onClose={close}
      />
    ),
    // A button that has left the screen since the tap (the player went to another tab) asks nothing.
    ask: (held, button, onPick) => onScreen(button) && setOpen({ held, button, onPick }),
  };
}
