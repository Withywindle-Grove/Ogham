// What the bonuses of a character (bonusList.ts) do to attacks and damage (#2598; docs/07, "Bonuses"). One with no
// situation joins the rolls of the weapons it is for; one for a situation stands beside them with what to roll then,
// and never in a number, a tile or a row. Pure; every word and number is the pack's.
import { capitalised } from '../../core/chargeUnit.ts';
import { listWords } from '../../core/nameWords.ts';
import type { Bonus, DamageBonus } from './bonusList.ts';
import { signed } from './explain.ts';
import { aOrAn } from './patrons.ts';

/** The kind of attack a roll is for; null for a weapon the pack gives none. */
export type AttackKind = 'melee' | 'missile' | null;

/** The character's bonuses, and every id the weapon goes by (its own, its base's, and those they replaced). */
export interface BonusesOnWeapon {
  bonuses?: readonly Bonus[] | undefined;
  weaponIds?: readonly string[] | undefined;
}

const fits = (bonus: Bonus, kinds: readonly AttackKind[], ids: readonly string[]): boolean =>
  bonus.with === null || (typeof bonus.with === 'string' ? kinds.includes(bonus.with) : bonus.with.some((id) => ids.includes(id)));

/** "doubled", said of the whole damage: the app never says whether what is added to the dice doubles too. */
const timesWords = (times: number): string => (times === 2 ? 'doubled' : times === 3 ? 'tripled' : `times ${times}`);

/** The change to damage in words: "+1 damage", "double damage", "3d4 damage". */
function damageWords(damage: DamageBonus): string {
  if ('add' in damage) return `${signed(damage.add)} damage`;
  if ('dice' in damage) return `${damage.dice.replace(/^1(?=d\d)/i, '')} damage`;
  return damage.times === 2 ? 'double damage' : damage.times === 3 ? 'triple damage' : `damage times ${damage.times}`;
}

/** What always holds for any of these kinds of attack with a weapon, each part named by its giver ("Bog folk, missile weapons"). */
export function alwaysOn({ bonuses = [], weaponIds = [] }: BonusesOnWeapon, ...kinds: AttackKind[]) {
  const on = {
    hit: [] as { label: string; value: number }[],
    damage: [] as { label: string; value: number }[],
    /** Other dice in the place of the weapon's. */
    dice: null as { label: string; dice: string } | null,
    times: [] as { label: string; value: string }[],
  };
  for (const bonus of bonuses) {
    if (bonus.when !== null || !fits(bonus, kinds, weaponIds)) continue;
    const label = typeof bonus.with === 'string' ? `${bonus.source}, ${bonus.with} weapons` : bonus.source;
    if (bonus.attack) on.hit.push({ label, value: bonus.attack });
    if (!bonus.damage) continue;
    if ('add' in bonus.damage) on.damage.push({ label, value: bonus.damage.add });
    else if ('dice' in bonus.damage) on.dice ??= { label, dice: bonus.damage.dice };
    else on.times.push({ label, value: timesWords(bonus.damage.times) });
  }
  return on;
}

/** One roll as it is in a situation: who gives the bonus, what it changes ("+3 to hit"), and the finished roll. */
export interface RollAtTimes {
  when: string;
  source: string;
  change: string;
  dice: string;
  adds: number;
  limits: string | null;
}

/** The class's first, then the kindred's and the picked traits', as a weapon's own rows go. */
const ORDER = { class: 0, kindred: 1, trait: 2 } as const;
const inOrder = (bonuses: readonly Bonus[]): Bonus[] => [...bonuses].sort((a, b) => ORDER[a.from] - ORDER[b.from]);

/** Whether `a` is no better than `b` at a number; false for two that no number compares ("double damage" and "+1"). */
const noBetter = {
  hit: (a: Bonus, b: Bonus) => (a.attack ?? 0) <= (b.attack ?? 0),
  damage: ({ damage: a }: Bonus, { damage: b }: Bonus) => {
    if (!a || !b) return false;
    if ('add' in a) return 'add' in b && a.add <= b.add;
    if ('times' in a) return 'times' in b && a.times <= b.times;
    return 'dice' in b && a.dice === b.dice;
  },
} as const;

/** Of the bonuses for one number in one situation, only the better one (Francis, 29 Dec 2026); on a tie the first. */
function betterOnly(bonuses: readonly Bonus[], roll: 'hit' | 'damage', situation: (bonus: Bonus) => string): Bonus[] {
  const kept: Bonus[] = [];
  for (const bonus of bonuses) {
    const rivals = kept.filter((k) => situation(k) === situation(bonus));
    if (rivals.some((k) => noBetter[roll](bonus, k))) continue;
    // It takes the first beaten one's place, so the order stays the givers'.
    const [first, ...others] = rivals.filter((k) => noBetter[roll](k, bonus));
    if (first) kept.splice(kept.indexOf(first), 1, bonus);
    else kept.push(bonus);
    for (const other of others) kept.splice(kept.indexOf(other), 1);
  }
  return kept;
}

const has = { hit: (b: Bonus) => b.attack !== undefined, damage: (b: Bonus) => b.damage !== undefined } as const;

/** What always holds for every melee or missile weapon, a line each ("Missile +1 from Bog folk"), as `explainAttack` says a score's. */
export const alwaysLines = (bonuses: readonly Bonus[]): string[] =>
  (['melee', 'missile'] as const).flatMap((kind) => bonuses.flatMap((b) => alwaysOn({ bonuses: [b] }, kind).hit.map((p) => `${capitalised(kind)} ${signed(p.value)} from ${b.source}`)));

/** The same roll in each situation that changes it, from the roll as it always is; `withDie`, in `adds`, goes when its die goes. */
export function atTimesOn({ bonuses = [], weaponIds = [] }: BonusesOnWeapon, kind: AttackKind, roll: { roll: 'hit' | 'damage'; dice: string; adds: number; withDie?: number; limits: string | null }): RollAtTimes[] {
  const held = inOrder(bonuses).filter((b) => b.when !== null && has[roll.roll](b) && fits(b, [kind], weaponIds));
  return betterOnly(held, roll.roll, (b) => b.when!.toLowerCase()).map((bonus) => {
    const then = { when: bonus.when!, source: bonus.source, dice: roll.dice, adds: roll.adds, limits: roll.limits };
    if (roll.roll === 'hit') return { ...then, change: `${signed(bonus.attack!)} to hit`, adds: roll.adds + bonus.attack! };
    const damage = bonus.damage!;
    const change = damageWords(damage);
    if ('add' in damage) return { ...then, change, adds: roll.adds + damage.add };
    if ('dice' in damage) return { ...then, change, dice: damage.dice, adds: roll.adds - (roll.withDie ?? 0) };
    return { ...then, change, limits: [timesWords(damage.times), roll.limits].filter(Boolean).join(', ') };
  });
}

/** One row of "Only at times" in words (src/ui/AtTimes.tsx). */
export interface AtTimesWords {
  words: string;
  from: string;
  then: string[];
}

/** An item's name inside a sentence, with its article: "an eel knife"; a name with a capital further on keeps its own. */
function weaponInWords(name: string): string {
  const inside = /[A-Z]/.test(name.slice(1)) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  return /[^s]s$/i.test(inside) ? inside : aOrAn(inside);
}

/**
 * The Attack pop-up's rows, with no weapon in mind: every bonus for a situation, and every one for named weapons alone,
 * which is in no number there. Each says the weapons in words. One for weapons that neither the setting nor the
 * character's body has is left out.
 */
export function attackAtTimes(bonuses: readonly Bonus[], itemName: (id: string) => string | null): AtTimesWords[] {
  const wordsOf = (bonus: Bonus): string | null => {
    if (bonus.with === null) return capitalised(bonus.when ?? '');
    const names = typeof bonus.with === 'string' ? [`a ${bonus.with} weapon`] : [...new Set(bonus.with.flatMap((id) => bonus.bodyNames?.get(id) ?? itemName(id) ?? []))].map(weaponInWords);
    if (names.length === 0) return null;
    const weapons = `with ${names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} or ${names.at(-1)!}`}`;
    return bonus.when === null ? capitalised(weapons) : `${capitalised(bonus.when)}, ${weapons}`;
  };
  const listed = inOrder(bonuses)
    .filter((b) => b.when !== null || Array.isArray(b.with))
    .flatMap((bonus) => {
      const words = wordsOf(bonus);
      return words === null ? [] : [{ bonus, words }];
    });
  const wordsFor = new Map(listed.map((l) => [l.bonus, l.words]));
  const rows = new Map<string, { words: string; sources: Set<string>; hit: string[]; damage: string[] }>();
  const kept = { hit: new Set<Bonus>(), damage: new Set<Bonus>() };
  for (const roll of ['hit', 'damage'] as const) {
    const those = listed.map((l) => l.bonus).filter(has[roll]);
    // With no situation each counts on its weapon (alwaysOn), so none beats another.
    const [always, atTimes] = [those.filter((b) => b.when === null), those.filter((b) => b.when !== null)];
    for (const b of [...always, ...betterOnly(atTimes, roll, (x) => wordsFor.get(x)!.toLowerCase())]) kept[roll].add(b);
  }
  for (const { bonus, words } of listed) {
    // The first giver sets a situation's place, also when a later one's number beats it.
    const row = rows.get(words.toLowerCase()) ?? { words, sources: new Set<string>(), hit: [], damage: [] };
    rows.set(words.toLowerCase(), row);
    if (kept.hit.has(bonus) || kept.damage.has(bonus)) row.sources.add(bonus.source);
    if (kept.hit.has(bonus)) row.hit.push(`${signed(bonus.attack!)} to hit`);
    if (kept.damage.has(bonus)) row.damage.push(damageWords(bonus.damage!));
  }
  return [...rows.values()].filter((row) => row.sources.size > 0).map(({ words, sources, hit, damage }) => ({ words, from: `from ${listWords([...sources])}`, then: [...hit, ...damage] }));
}
