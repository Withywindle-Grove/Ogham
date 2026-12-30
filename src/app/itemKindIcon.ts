// The icon of an item's kind on the Player tab's and the Pack tab's rows (#1835, #1873; page 99, 99-P2; page 100, 100-P1,
// 100-P3): read from what the pack gives the item, as its row's button is (`atHandAction`, `oneUpVerb`). Pure.
import { oneUpVerb } from '../core/useWords.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { isTreasure, type EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import { isWeaponByKind, isWornSlot } from '../modules/inventory/packView.ts';
import type { SetIconName } from '../ui/iconSet.ts';

const WAND = /(^|-)(wands?|rods?|sta(ff|ffs|ves))(-|$)/;
const OIL = /(^|-)oils?(-|$)/;
/** Gear named as a flask or what stands in one ("Oil flask", "Holy water (vial)"), read from the name as a bag's is. */
export const isFlask = (name: string): boolean => /\b(oil|flask|vial)\b/i.test(name);
const HERB = /(^|-)herbs?(-|$)/;

/** A bag's icon on the new Pack tab (#1875; 100-P5, P27): one worn on the back is a knapsack, any other a tied bag. */
export const bagIcon = (line: Pick<InventoryLine, 'name'>): SetIconName => (/(back|knap|ruck|haver)-?(pack|sack)/i.test(line.name) ? 'knapsack' : 'swap-bag');

/**
 * `rules`: what counts as treasure. `typeHidden`: the thing's type is hidden from who looks (`typeHidden`, packView.ts),
 * so a wand has the icon of any other thing (hard rule 5).
 */
export function itemKindIcon(
  line: Pick<InventoryLine, 'name' | 'category' | 'details' | 'stack' | 'qty' | 'equipped'>,
  { rules, typeHidden = false }: { rules?: Pick<EncumbranceRules, 'treasureWeights'>; typeHidden?: boolean } = {},
): SetIconName | 'gem' {
  const category = (line.category || '').toLowerCase();
  const verb = oneUpVerb(line);
  if (typeof line.details.lightTypeId === 'string') return 'torch';
  if (!typeHidden && WAND.test(category)) return 'crystal-wand';
  if (verb === 'Drink' || OIL.test(category)) return 'round-bottom-flask';
  if (verb === 'Eat') return 'bread';
  if (verb === 'Fire') return 'striking-arrows';
  if (isWeaponByKind(line)) return line.equipped && !isWornSlot(line.details.slot) ? 'broadsword' : 'sword-hilt';
  if (line.details.slot === 'armour') return 'robe';
  if (line.details.slot === 'shield') return 'shield-bounces';
  if (HERB.test(category)) return 'herbs-bundle';
  if (rules && isTreasure(line, rules)) return 'gem';
  if (isFlask(line.name)) return 'round-bottom-flask';
  return 'swap-bag';
}
