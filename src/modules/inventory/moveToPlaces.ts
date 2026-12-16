// Move to on an item's sheet (spec pack-tab-lists-and-rules, An item's sheet, A container's sheet; pt-8, pt-17, pt-18;
// critique finding 4; frames 85-B1, 85-B2; LR-7, #1028): the places this character has that a thing can go, the place
// it is in first and marked. A container that cannot take it stays listed with why (G-280, `cannotTake`). A container
// moves with all in it to Worn (or In hand) and the Party stash, never Carried loose or into another container. Pure,
// no words of the screen's own but the worn place's.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import type { EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine, NamedCarrier } from './inventory.ts';
import { cannotTake } from './packTabView.ts';
import { EQUIP_SLOTS, isContainer, isWornSlot } from './packView.ts';

export type MovePlace =
  | { kind: 'equip'; words: 'Worn' | 'In hand'; current: boolean }
  | { kind: 'loose'; current: boolean }
  | { kind: 'container'; line: InventoryLine; why: 'kind' | 'full' | null; current: boolean }
  | { kind: 'stash'; to: NamedCarrier; current: false };

/**
 * The places for `line` on its character's `carrier`, in 85-B1's order (the one it is in first): Worn or In hand where
 * its slot lets it (a container always has one; the words are the row's, `wornText`: Worn for a worn slot, else In hand), Carried loose, each container, the Party stash. The
 * stash's own lines have none (no Move to there, as built).
 */
export function moveToPlaces(
  line: InventoryLine,
  lines: readonly InventoryLine[],
  mode: EncumbranceMode,
  { carrier, stash, rules }: { carrier: NamedCarrier; stash: NamedCarrier | null; rules?: EncumbranceRules },
): MovePlace[] {
  if (!carrier.actorId) return [];
  const container = isContainer(line);
  const slot = typeof line.details.slot === 'string' ? line.details.slot : '';
  const wears = (EQUIP_SLOTS as readonly string[]).includes(slot) || container || line.equipped;
  const loose = !line.equipped && line.containerLineId === null;
  const places: MovePlace[] = [
    ...(wears ? [{ kind: 'equip' as const, words: isWornSlot(slot) ? ('Worn' as const) : ('In hand' as const), current: line.equipped }] : []),
    // A container is never put down loose (pt-18), but where it is now still shows.
    ...(!container || loose ? [{ kind: 'loose' as const, current: loose }] : []),
    ...lines
      .filter((c) => isContainer(c) && c.id !== line.id && c.approval === 'approved' && (!container || c.id === line.containerLineId))
      .map((c) => {
        const current = c.id === line.containerLineId && !line.equipped;
        return { kind: 'container' as const, line: c, why: current ? null : cannotTake(c, line, lines, mode, rules), current };
      }),
    ...(stash ? [{ kind: 'stash' as const, to: stash, current: false as const }] : []),
  ];
  const here = places.filter((p) => p.current);
  return [...here, ...places.filter((p) => !p.current)];
}
