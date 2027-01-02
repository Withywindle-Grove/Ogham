// A thing as the equip checks read it, and the hands it takes for this character. Apart from the screens that check
// (EquipWarning.tsx), so the figures read the same test (disallowedArmour.ts).
import type { Value } from '../modules/library/expression.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { baseArmourChoices } from '../modules/characters/play.ts';
import { armourStoodFor } from '../modules/inventory/armourSubstitutes.ts';
import { handsByUser } from '../modules/inventory/handsByUser.ts';

/** What the equip checks read of a line: a line carried, or one about to be put on (Add item), built without a cast (cs-14). */
export type EquipLine = Pick<InventoryLine, 'id' | 'name' | 'category' | 'details' | 'sourceEntryId' | 'baseArmourId' | 'equipped'>;

/**
 * A line as the equip checks read it. With the context's item lookup, magic armour whose base is picked when it's
 * found also carries its `chosenBase` (the base item) or, before one is chosen, its `baseOptions` (the bases it
 * offers), so allows() checks the class against the base (area 3 re-check, 2026-11-03). Armour also carries `standsFor`,
 * the armours it replaces on the character's kindred (#2676).
 */
export const asItem = (line: EquipLine, context?: EquipContext | null): Value => {
  const details = line.details as Record<string, Value>;
  // The category the equip check reads (pp-5): the item's own, else the line's copy of it.
  const category = typeof details.category === 'string' ? details.category : (line.category ?? '');
  const lookup = context?.item;
  // An item with a base is read through it (pp-6, eq-1): the setting's base entry rides along; a base the setting lacks, none.
  const base = lookup && typeof details.baseId === 'string' && details.baseId ? lookup(details.baseId) : null;
  const item: Record<string, Value> = { ...details, category, id: line.sourceEntryId ?? line.id, name: line.name, ...(base ? { base } : {}) };
  const choices = lookup ? baseArmourChoices(line.details.armour) : null;
  const chosenId = lookup && choices ? line.baseArmourId : null;
  const chosen = lookup && chosenId ? lookup(chosenId) : null;
  // The armours it stands for on this kindred (#2676), by its own id and its bases': the one chosen, else each it offers.
  // Only the setting's lists say it: a `standsFor` in the line's own details never counts.
  delete item.standsFor;
  if (lookup && details.slot === 'armour') {
    const bases = chosen && chosenId ? [chosenId] : (choices ?? []);
    const standsFor = armourStoodFor(context.character, [line.sourceEntryId ?? line.id, ...(typeof details.baseId === 'string' ? [details.baseId] : []), ...bases], lookup);
    if (standsFor.length > 0) item.standsFor = standsFor;
  }
  if (!lookup || !choices) return item;
  return chosen ? { ...item, chosenBase: chosen } : { ...item, baseOptions: choices.map(lookup).filter((b): b is Value => b !== null) };
};

/** What's needed to check a character's gear: the setting's hooks and the character, read once. */
export interface EquipContext {
  hooks: Record<string, unknown>[];
  /** The character, with its class, kindred and current class form (`formId`, eq-8). */
  character: Value;
  /** The setting's item by its pack id (magic armour's bases, an item's `baseId`), or null; without it a base isn't checked. */
  item?: (id: string) => Value | null;
  /** The rules sets' weapon rules (07 `weaponRules`, eq-7), the pack on top first; null without any. */
  weaponRules?: Value;
}

/** The hands this character needs for a line by its kindred's or class's own rule (07 `handsAllowed`, #2651); null without one. */
export const handsFor = (context: EquipContext | null | undefined, line: EquipLine): number | null => (context ? handsByUser(context.character, asItem(line, context)) : null);

/** The lines with the hands each takes for this character (`handsFor`), for the two-hands rule; the same lines without such a rule. */
export function withHandsFor<T extends EquipLine>(context: EquipContext | null | undefined, lines: readonly T[]): T[] {
  return lines.map((line) => {
    const hands = handsFor(context, line);
    return hands === null ? line : { ...line, handsFor: hands };
  });
}
