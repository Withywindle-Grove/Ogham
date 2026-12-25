// Move to and Drop on an item (B19, B24, ruled 2026-10-25; "Put it" became Wear / Hold and Move to, ruled 2026-10-26, so
// wearing is its own button on the item): one sheet each, with the shared how-many prompt (a stepper starting at the
// whole stack, plus "All N"; single items skip it) and, for Move to, the shared destination list (grouped, room left per
// row, blocked rows explain on tap). The main button names the result ("Put in Backpack", "Drop 3"). The screen runs the
// change and shows the toast. Give has the app's one Give sheet (GiveSheet.tsx; #1672).
import { useState } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { countWords, isContainer, roomLeft, stackable } from '../modules/inventory/packView.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ActionBar, DestinationList, type Destination } from '../ui/parts.tsx';
import { HowMany } from '../ui/LimitStepper.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { keptKind, rememberPlace, startingPlace } from './lastPlace.ts';
import { withTheStart } from '../core/nameWords.ts';
import { tappedButton } from '../ui/onScreen.ts';

/** Where the item goes. */
export type Placement =
  | { kind: 'equip' }
  | { kind: 'carried' }
  | { kind: 'container'; containerId: string; name: string };

const CARRIED = '__carried__';

export function MoveSheet({
  action,
  line,
  lines,
  mode,
  busy,
  onClose,
  onConfirm,
}: {
  action: 'put' | 'drop';
  line: InventoryLine;
  /** Everything on this carrier (for containers and room left). */
  lines: InventoryLine[];
  mode: EncumbranceMode;
  busy: boolean;
  onClose: () => void;
  onConfirm: (qty: number, place: Placement | null) => void;
}) {
  const [qty, setQty] = useState(line.qty);
  // Why something can't be chosen: a refusal the app knows at once, so a pop-up (page 92 part 2, 92-T), never a box
  // in the sheet nor a toast; from the tapped button where the tap gives it (92-8).
  const blocked = useBlockedSheet();
  const setWhy = (text: string, button: Element | null = null) => blocked.explain(text, '', button);
  const many = stackable(line) && line.qty > 1;

  const destinations: Destination[] =
    action === 'put'
        ? [
            ...(line.equipped || line.containerLineId ? [{ id: CARRIED, name: 'Carried', group: 'Containers' as const }] : []),
            ...lines
              .filter((l) => isContainer(l) && l.id !== line.id && l.id !== line.containerLineId)
              .map((c) => {
                const room = roomLeft(c, lines, mode);
                return {
                  id: c.id,
                  name: c.name,
                  group: 'Containers' as const,
                  room: room ? `${room.left} of ${room.of} left` : undefined,
                  blocked: room && room.left === 0 ? 'Full' : undefined,
                };
              }),
          ]
        : [];
  // It starts on the last place used for this kind of item, else the first with room (B19).
  const [picked, setPicked] = useState<string | null>(() =>
    action === 'drop' ? null : startingPlace(action, keptKind(line), destinations),
  );
  const chosen = destinations.find((d) => d.id === picked) ?? null;

  const words = many ? (qty === line.qty ? `all ${countWords(line, qty)}` : countWords(line, qty)) : line.name;
  const verb =
    action === 'drop'
      ? many
        ? `Drop ${qty}`
        : 'Drop'
      : chosen?.id === CARRIED
            ? 'Carry it'
            : chosen
              ? `Put in ${chosen.name}`
              : 'Put in';

  function confirm(button: Element) {
    if (action === 'drop') return onConfirm(qty, null);
    if (!chosen) return setWhy('Choose where it goes.', button);
    if (chosen.blocked) return setWhy(chosen.blocked === 'Full' ? `${withTheStart(chosen.name)} is full.` : chosen.blocked, button);
    rememberPlace(action, keptKind(line), chosen.id);
    if (chosen.id === CARRIED) return onConfirm(qty, { kind: 'carried' });
    return onConfirm(qty, { kind: 'container', containerId: chosen.id, name: chosen.name });
  }

  const main = (
    <button type="button" className="button-primary" aria-busy={busy} onClick={(event) => confirm(event.currentTarget)}>
      {verb}
    </button>
  );
  const title = action === 'drop' ? `Drop ${line.name}` : `Move ${line.name}`;
  return (
    <Dialog label={title} onClose={onClose}>
      {many && (
        <div role="group" aria-label="How many">
          <span className="label">How many</span>
          <HowMany of={line.qty} value={qty} onChange={setQty} />
          <p className="auth__meta">{words}</p>
        </div>
      )}
      {action !== 'drop' && <DestinationList label="Move to" destinations={destinations} selected={picked} onSelect={setPicked} onBlocked={(why) => setWhy(why, tappedButton())} />}
      {blocked.sheet}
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
