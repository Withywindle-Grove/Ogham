// A kindred's own armour in place of another (07 `races[].armourSubstitutes`, cs-6): the equip check's side of it (#2676).
// Read by the caller that builds the item for the check (app/EquipWarning.tsx, asItem). Pure.
import type { Value } from '../library/expression.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The armours an item stands for on this kindred: those its `armourSubstitutes` replaces with the item, or with the
 * item's base. A class that may wear one of them may wear the item (equipBlocksApart). `character.race` is the
 * kindred as the class plays it (cs-4: a class that replaces its kindred's rules drops the list). `ids` are the item's
 * own id and its bases'; `lookup` is the setting's item by its id, an old id included, so a renamed item still counts. Nothing for a
 * kindred without the list.
 */
export function armourStoodFor(character: Value, ids: readonly string[], lookup: (id: string) => Value | null): Value[] {
  const race = isRecord(character) ? character.race : null;
  if (!isRecord(race) || !isRecord(race.armourSubstitutes)) return [];
  const idNow = (id: string) => {
    const found = lookup(id);
    return isRecord(found) && typeof found.id === 'string' ? found.id : id;
  };
  const own = new Set(ids.map(idNow));
  return Object.entries(race.armourSubstitutes).flatMap(([replaced, given]) => {
    const armour = typeof given === 'string' && own.has(idNow(given.trim())) ? lookup(replaced) : null;
    return armour === null ? [] : [armour];
  });
}
