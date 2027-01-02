// The hands a thing takes for this user (07 `handsAllowed` on a class or race, ZS-T7; G-275; #2651): a large kindred
// that holds a two-handed weapon in one hand. Only the hands it takes: its damage, its own words ("two-handed") and what
// the class allows stay the thing's own. Pure.
import type { Value } from '../library/expression.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()) : []);

/** One entry of `handsAllowed` as the app reads it: item ids or weapon tags, and a whole number of hands, 1 or more. */
export interface HandsRule {
  items: string[];
  hands: number;
}

export function handsRuleOf(raw: unknown): HandsRule | null {
  if (!isRecord(raw)) return null;
  const items = words(raw.items);
  const hands = raw.hands;
  return items.length > 0 && typeof hands === 'number' && Number.isInteger(hands) && hands >= 1 ? { items, hands } : null;
}

const rulesOf = (owner: unknown): HandsRule[] => (isRecord(owner) && Array.isArray(owner.handsAllowed) ? owner.handsAllowed.flatMap((raw) => handsRuleOf(raw) ?? []) : []);

/**
 * The hands this character needs for an item, or null when the item's own `hands` holds. The kindred's rules are read
 * first (`character.race`, as the class plays it, cs-4), then the class's; the first that names the item decides: by its
 * id, its base's (`item.base`, pp-6), or a weapon tag of either, in any case.
 */
export function handsByUser(character: Value, item: Value): number | null {
  if (!isRecord(character) || !isRecord(item)) return null;
  const rules = [...rulesOf(character.race), ...rulesOf(character.class)];
  if (rules.length === 0) return null;
  const both: unknown[] = [item, item.base];
  const sources = both.filter(isRecord);
  const ids = sources.flatMap((s) => (typeof s.id === 'string' ? [s.id] : []));
  const tags = sources.flatMap((s) => words(s.weaponTags)).map((t) => t.toLowerCase());
  return rules.find((r) => r.items.some((name) => ids.includes(name) || tags.includes(name.toLowerCase())))?.hands ?? null;
}
