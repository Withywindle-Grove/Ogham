// What a character's own things show at the left of the new Player tab (docs/specs/player-tab.md, PLT3; ptb-22; #1835):
// each weapon in hand always, every other thing only while it is pinned. "Hide from At hand" is not read. Pure.
import type { InventoryLine } from './inventory.ts';
import { isWeapon, wornText } from './packView.ts';

/** In hand and a weapon, a torch held as one too; a shield counts in Armour class instead. */
const isWeaponInHand = (line: InventoryLine): boolean => wornText(line) === 'In hand' && line.details.slot !== 'shield' && isWeapon(line);

/** `lit`: the burning light's line, which has a tile of its own, so no row; held as a weapon it still shows as one. */
export function leftLines(lines: readonly InventoryLine[], lit: string | null): { inHand: InventoryLine[]; pinned: InventoryLine[] } {
  const inHand = lines.filter(isWeaponInHand);
  return { inHand, pinned: lines.filter((l) => l.pinned && l.id !== lit && !inHand.includes(l)) };
}
