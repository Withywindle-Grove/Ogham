// Two weapons in hand (fx3-11, #822; docs/05 "Weapon in hand"): Wield on a weapon keeps the weapons already in hand
// while the hands of all of them, the new one included, are two or fewer; otherwise every other weapon in hand is put
// away. An item's hands are its pack's `hands`, 1 when not given. Pure; the Wield passes what it puts away to
// `inventory.equip`, which changes them in the same request, so one Undo brings back what was in hand.
import type { InventoryLine } from './inventory.ts';
import { isWeapon, wornText } from './packView.ts';

/** The hands a character has for weapons (fx3-11: "while both fit two hands"). */
export const HANDS = 2;

/** How many hands an item takes: its `hands`, a whole number of 1 or more, else 1 (the pack's silence never blocks). */
export function handsOf(line: Pick<InventoryLine, 'details'>): number {
  const hands = line.details.hands;
  return typeof hands === 'number' && Number.isInteger(hands) && hands >= 1 ? hands : 1;
}

/**
 * What Wield on `line` puts away: none while the weapons in hand (worn ones aside, pib-1) and `line` fit `HANDS`; else
 * every weapon in hand but `line`.
 */
export function putAwayOnWield(line: InventoryLine, lines: readonly InventoryLine[]): InventoryLine[] {
  const others = lines.filter((l) => l.id !== line.id && isWeapon(l) && wornText(l) === 'In hand');
  const used = others.reduce((sum, l) => sum + handsOf(l), handsOf(line));
  return used <= HANDS ? [] : others;
}
