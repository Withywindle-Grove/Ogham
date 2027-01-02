// An attack of the body (#2601; docs/07, "Attacks of the body"): fists, claws or a breath that a class, a kindred, a
// trait or one of their abilities gives, read as a weapon that nobody carries. It is no bonus (bonusList.ts) and no item:
// it is never wielded, and no weapon skill, class list or "every weapon's die" rule is read for it. Pure; every word and
// number is the pack's.
import { rangeOf } from '../inventory/weaponModes.ts';
import { rowAtLevel } from '../library/byLevel.ts';
import { plainTrimmed } from '../library/linkMarks.ts';
import type { PickedBonuses } from './bonuses.ts';

/** One attack of the body at the character's level. */
export interface BodyAttack {
  id: string;
  name: string;
  /** Its dice at this level ("1d4"). */
  damage: string;
  kind: 'melee' | 'missile';
  /** The pack's `range`, in a weapon's own shape. */
  range?: unknown;
  from: 'kindred' | 'class' | 'trait';
  /** The ability that gives it, with its words as the pack has them; null for one that stands on its owner. */
  ability: Record<string, unknown> | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown): value is string => typeof value === 'string' && plainTrimmed(value) !== '';
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isDice = (value: unknown): value is string => typeof value === 'string' && /^\d*d\d+(\s*[+−-]\s*\d+)?$/i.test(value.trim());

/** What is wrong with one entry of `attacks`, a line each, for the pack checker. Empty when the app reads it. */
export function bodyAttackProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['should be { "id", "name", "damage", "kind", "range"? }'];
  const problems = Object.keys(value)
    .filter((key) => !['id', 'name', 'damage', 'kind', 'range'].includes(key))
    .map((key) => `"${key}" isn't a part of an attack of the body`);
  for (const key of ['id', 'name']) if (!isWords(value[key])) problems.push(`has no ${key}`);
  const byLevel = isRecord(value.damage) && Array.isArray(value.damage.byLevel) ? value.damage.byLevel : [];
  const rows = byLevel.length > 0 && byLevel.every((row: unknown) => isRecord(row) && isWhole(row.level) && row.level >= 1 && isDice(row.value));
  if (!isDice(value.damage) && !rows) problems.push(`damage ${JSON.stringify(value.damage)} should be dice ("1d4"), or { "byLevel": [{ "level", "value": "1d4" }] }`);
  if (value.kind !== 'melee' && value.kind !== 'missile') problems.push(`kind ${JSON.stringify(value.kind)} should be "melee" or "missile"`);
  if (value.range !== undefined && rangeOf(value.range) === null) problems.push('range should be a weapon\'s: { "unit", "bands": [{ "name", "upTo", "toHit" }] }');
  return problems;
}

/** One entry of `attacks` at a level; none when the format doesn't allow it, or below the first row of its damage. */
function attackAt(raw: unknown, level: number, from: BodyAttack['from'], ability: Record<string, unknown> | null): BodyAttack[] {
  if (!isRecord(raw) || bodyAttackProblems(raw).length > 0) return [];
  const damage = isRecord(raw.damage) ? rowAtLevel(raw.damage.byLevel, level)?.value : raw.damage;
  if (!isDice(damage)) return [];
  // `bodyAttackProblems` has read `kind` as one of the two.
  return [{ id: plainTrimmed(raw.id), name: plainTrimmed(raw.name), damage: damage.trim(), kind: raw.kind as BodyAttack['kind'], ...(raw.range !== undefined ? { range: raw.range } : {}), from, ability }];
}

/** An owner's own `attacks`, then those of each of its abilities that the character's level has reached. */
function attacksOf(owner: { attacks?: unknown; abilities?: unknown } | null, from: BodyAttack['from'], level: number): BodyAttack[] {
  if (!owner) return [];
  const listed = (holder: { attacks?: unknown }, ability: Record<string, unknown> | null) => (Array.isArray(holder.attacks) ? holder.attacks : []).flatMap((raw: unknown) => attackAt(raw, level, from, ability));
  const reached = (Array.isArray(owner.abilities) ? owner.abilities : []).filter(isRecord).filter((a) => !isWhole(a.fromLevel) || a.fromLevel <= level);
  return [...listed(owner, null), ...reached.flatMap((a) => listed(a, a))];
}

/**
 * The character's attacks of the body: the kindred's (as the class plays it, `raceDataAsPlayed`), the class's, then the
 * picked traits'. One id is one attack: where two of them give it, the later one stands in the first one's place.
 */
export function bodyAttacksOf({ race, klass, level, picked }: { race: Record<string, unknown> | null; klass: Record<string, unknown> | null; level: number; picked: readonly PickedBonuses[] }): BodyAttack[] {
  const all = [...attacksOf(race, 'kindred', level), ...attacksOf(klass, 'class', level), ...picked.flatMap((trait) => attacksOf(trait, 'trait', level))];
  return [...new Map(all.map((attack) => [attack.id, attack])).values()];
}

/** The attack as the weapon figures read an item (play.ts): `bodyAttack` says that its id is its own, and no item's. */
export const asWeapon = (attack: BodyAttack): Record<string, unknown> => ({ id: attack.id, name: attack.name, bodyAttack: true, weaponTags: [attack.kind], weapon: { damage: attack.damage, ...(attack.range !== undefined ? { range: attack.range } : {}) } });
