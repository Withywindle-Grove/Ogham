// The icon of an item's kind on the Player tab's rows (#1835; page 99, 99-P2): read from what the pack gives the item, as
// its row's button is (`atHandAction`, `oneUpVerb`). Pure.
import { oneUpVerb } from '../core/useWords.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { isWeapon } from '../modules/inventory/packView.ts';
import type { SetIconName } from '../ui/iconSet.ts';

const WAND = /(^|-)(wands?|rods?|sta(ff|ffs|ves))(-|$)/;
const OIL = /(^|-)oils?(-|$)/;

export function itemKindIcon(line: Pick<InventoryLine, 'category' | 'details' | 'stack' | 'qty'>): SetIconName {
  const category = (line.category || '').toLowerCase();
  const verb = oneUpVerb(line);
  if (typeof line.details.lightTypeId === 'string') return 'torch';
  if (WAND.test(category)) return 'crystal-wand';
  if (verb === 'Drink' || OIL.test(category)) return 'round-bottom-flask';
  if (verb === 'Eat') return 'bread';
  if (verb === 'Fire') return 'quiver';
  if (isWeapon(line)) return 'sword-hilt';
  if (line.details.slot === 'armour') return 'robe';
  return 'knapsack';
}
