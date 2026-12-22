// Two weapons in hand (fx3-11, #822; docs/05 "Weapon in hand"): Wield on a weapon keeps the weapons already in hand
// while the hands of all of them, the new one included, are two or fewer; otherwise every other weapon in hand is put
// away. An item's hands are its pack's `hands`, 1 when not given. The equip plan (LR-12, #1083; ap5-8) holds the rule:
// `inventory.equip` and `inventory.equipAnyway` work it out from the line and the lines the screen shows, and it feeds
// their write (what goes out of hand in the same request, so one Undo brings back what was in hand), the change and its
// prediction, and the toast's words. At hand's Wield, the item sheet's Hold and the equip warning's "anyway" and "offer"
// pass only the line and the lines (sc-3); no screen works out what is put away.
import type { InventoryLine } from './inventory.ts';
import { listWords } from '../../core/nameWords.ts';
import { isWeapon, isWornSlot, shownName, wornText } from './packView.ts';

/** The hands a character has for weapons (fx3-11: "while both fit two hands"). */
export const HANDS = 2;

/** How many hands an item takes: its `hands`, a whole number of 1 or more, else 1 (the pack's silence never blocks). */
export function handsOf(line: Pick<InventoryLine, 'details'>): number {
  const hands = line.details.hands;
  return typeof hands === 'number' && Number.isInteger(hands) && hands >= 1 ? hands : 1;
}

/** What the plan reads of the thing put on: a line carried, or one about to be bought into the hands (#1016). */
export type PutOnLine = Pick<InventoryLine, 'id' | 'name' | 'category' | 'details' | 'equipped'>;

/** What putting `line` on does beside it: the lines it takes out of hand, and the toast's words (sc-4). */
export interface EquipPlan {
  putAway: InventoryLine[];
  words: string;
}

/**
 * The plan of putting `line` on, beside the carrier's `lines` as the screen shows them. `first`: the ids the equip
 * warning's offer takes off before it: they are out of hand by then, so they count for no hands and are not put away
 * again (#1021, #1098).
 */
export function equipPlan(line: PutOnLine, lines: readonly InventoryLine[], first: readonly string[] = []): EquipPlan {
  const putAway = putAwayOnWield(line, lines.filter((l) => !first.includes(l.id)));
  return { putAway, words: inHandWords(line, putAway) };
}

/**
 * What putting `line` in hand puts away: none for a line already in hand, none for anything but a weapon going into the
 * hands (armour, a worn weapon, a shield or a torch put on puts nothing away), and none while the weapons in hand (worn
 * ones aside, pib-1) and `line` fit `HANDS`; else every weapon in hand but `line`.
 */
function putAwayOnWield(line: PutOnLine, lines: readonly InventoryLine[]): InventoryLine[] {
  if (line.equipped || !isWeapon(line) || isWornSlot(line.details.slot)) return [];
  const others = lines.filter((l) => l.id !== line.id && isWeapon(l) && wornText(l) === 'In hand');
  const used = others.reduce((sum, l) => sum + handsOf(l), handsOf(line));
  return used <= HANDS ? [] : others;
}

/** The toast after a weapon goes in hand (sc-4): "Eel knife in hand; Boat hook put away", naming each put away. */
export function inHandWords(line: Pick<InventoryLine, 'name'>, putAway: readonly Pick<InventoryLine, 'name'>[]): string {
  const said = `${shownName(line.name)} in hand`;
  if (putAway.length === 0) return said;
  return `${said}; ${listWords(putAway.map((l) => shownName(l.name)))} put away`;
}
