// Move to on an item's sheet (spec pack-tab-lists-and-rules, An item's sheet, A container's sheet; pt-8, pt-17, pt-18;
// critique finding 4; frames 85-B1, 85-B2; LR-7, #1028): the places this character has that a thing can go, the place
// it is in first and marked. A container that cannot take it stays listed with why (G-280, `cannotTake`). A container
// moves with all in it to Worn (or In hand), never Carried loose or into another container. No Party Stash: Give to
// lists it first (F-070). Pure, no words of the screen's own but the worn place's.
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import type { EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine, NamedCarrier } from './inventory.ts';
import { cannotTake } from './packTabView.ts';
import { EQUIP_SLOTS, isContainer, isWornSlot } from './packView.ts';

export type MovePlace =
  | { kind: 'equip'; words: 'Worn' | 'In hand'; current: boolean }
  | { kind: 'loose'; current: boolean }
  | { kind: 'container'; line: InventoryLine; why: 'kind' | 'full' | null; current: boolean };

/**
 * The places for `line` on its character's `carrier`, in 85-B1's order (the one it is in first): Worn or In hand where
 * its slot lets it (a container always has one; the words are the row's, `wornText`: Worn for a worn slot, else In hand), Carried loose, each container. The
 * stash's own lines have none (no Move to there, as built).
 */
export function moveToPlaces(line: InventoryLine, lines: readonly InventoryLine[], mode: EncumbranceMode, at: { carrier: NamedCarrier; rules?: EncumbranceRules }): MovePlace[] {
  const places = placesInOrder(line, lines, mode, at);
  return [...places.filter((p) => p.current), ...places.filter((p) => !p.current)];
}

/**
 * The places on the new Pack tab's pop-up (#1875; pkb-3, pkb-33; 100-P5, P27): the same, but each keeps its own spot, so a
 * tile never moves; a container that takes another kind of thing is left out; and a container may be put down loose.
 */
export function popUpPlaces(line: InventoryLine, lines: readonly InventoryLine[], mode: EncumbranceMode, at: { carrier: NamedCarrier; rules?: EncumbranceRules }): MovePlace[] {
  return placesInOrder(line, lines, mode, { ...at, looseBag: true }).filter((p) => p.kind !== 'container' || p.why !== 'kind');
}

function placesInOrder(
  line: InventoryLine,
  lines: readonly InventoryLine[],
  mode: EncumbranceMode,
  { carrier, rules, looseBag = false }: { carrier: NamedCarrier; rules?: EncumbranceRules; looseBag?: boolean },
): MovePlace[] {
  if (!carrier.actorId) return [];
  const container = isContainer(line);
  const slot = typeof line.details.slot === 'string' ? line.details.slot : '';
  const wears = (EQUIP_SLOTS as readonly string[]).includes(slot) || container || line.equipped;
  const loose = !line.equipped && line.containerLineId === null;
  return [
    ...(wears ? [{ kind: 'equip' as const, words: isWornSlot(slot) ? ('Worn' as const) : ('In hand' as const), current: line.equipped }] : []),
    // On today's sheet a container is never put down loose (pt-18), but where it is now still shows.
    ...(!container || loose || looseBag ? [{ kind: 'loose' as const, current: loose }] : []),
    ...lines
      .filter((c) => isContainer(c) && c.id !== line.id && c.approval === 'approved' && (!container || c.id === line.containerLineId))
      .map((c) => {
        const current = c.id === line.containerLineId && !line.equipped;
        return { kind: 'container' as const, line: c, why: current ? null : cannotTake(c, line, lines, mode, rules), current };
      }),
  ];
}

/**
 * What a Move to place holds, as a count of things (ff-7; 94-7C: "what it holds at the right"): Worn (or In hand)
 * counts the things worn or in hand, Carried loose the things neither worn nor in a container, and neither counts a
 * container, which the Pack list draws as its own box (so the counts read as the list's "Worn and in hand" and
 * "Carried loose"); a container counts the things in it. The thing on the sheet counts where it is.
 */
export function placeHolds(place: MovePlace, lines: readonly InventoryLine[]): number {
  if (place.kind === 'container') return lines.filter((l) => !l.equipped && l.containerLineId === place.line.id).length;
  const loose = place.kind === 'loose';
  return lines.filter((l) => !isContainer(l) && (loose ? !l.equipped && l.containerLineId === null : l.equipped)).length;
}
