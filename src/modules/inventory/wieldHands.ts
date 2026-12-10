// Two weapons in hand (fx3-11, #822; docs/05 "Weapon in hand"): Wield on a weapon keeps the weapons already in hand
// while the hands of all of them, the new one included, are two or fewer; otherwise every other weapon in hand is put
// away. An item's hands are its pack's `hands`, 1 when not given. Pure; the Wield passes what it puts away to
// `inventory.equip`, which changes them in the same request, so one Undo brings back what was in hand. The item sheet's
// Hold and the equip warning's "anyway" and "offer" follow the same rule, through this one function (sc-3).
import type { InventoryLine } from './inventory.ts';
import { isWeapon, isWornSlot, shownName, wornText } from './packView.ts';

/** The hands a character has for weapons (fx3-11: "while both fit two hands"). */
export const HANDS = 2;

/** How many hands an item takes: its `hands`, a whole number of 1 or more, else 1 (the pack's silence never blocks). */
export function handsOf(line: Pick<InventoryLine, 'details'>): number {
  const hands = line.details.hands;
  return typeof hands === 'number' && Number.isInteger(hands) && hands >= 1 ? hands : 1;
}

/**
 * What putting `line` in hand (At hand's Wield, the item sheet's Hold) puts away: none for anything but a weapon going
 * into the hands (armour, a worn weapon, a shield or a torch put on puts nothing away), and none while the weapons in
 * hand (worn ones aside, pib-1) and `line` fit `HANDS`; else every weapon in hand but `line`.
 */
export function putAwayOnWield(line: InventoryLine, lines: readonly InventoryLine[]): InventoryLine[] {
  if (!isWeapon(line) || isWornSlot(line.details.slot)) return [];
  const others = lines.filter((l) => l.id !== line.id && isWeapon(l) && wornText(l) === 'In hand');
  const used = others.reduce((sum, l) => sum + handsOf(l), handsOf(line));
  return used <= HANDS ? [] : others;
}

/** The toast after a weapon goes in hand (sc-4): "Eel knife in hand; Boat hook put away", naming each put away. */
export function inHandWords(line: Pick<InventoryLine, 'name'>, putAway: readonly Pick<InventoryLine, 'name'>[]): string {
  const said = `${shownName(line.name)} in hand`;
  if (putAway.length === 0) return said;
  const names = putAway.map((l) => shownName(l.name));
  const away = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`;
  return `${said}; ${away} put away`;
}
