// Every bonus of a kindred, a class and the picked traits as one list (#2597; docs/07, "Bonuses"): the `bonuses` field,
// and the older `acBonus`, `saveBonus`, `saveBonusByCon` and `retainerLoyaltyBonus`. Pure; every word and number is the pack's.
//  - `when` is a situation only the table can tell, in the book's words. Such a bonus never joins a number by itself.
//    The one exception is armour class, whose `when` may be about the armour worn (bonuses.ts `acBonusCounts`).
//  - An entry the format doesn't allow is passed over whole (`bonusProblems`, which the pack checker says): half of one,
//    or one whose situation is lost, would count at the wrong times.
//  - Two bonuses for one situation both stand here: which counts is for the figure that shows them.
import { rowAtLevel } from '../library/byLevel.ts';
import { conSaveBonus, saveKeyOf } from '../library/fills.ts';
import { plainTrimmed } from '../library/linkMarks.ts';
import { bodyAttacksOf } from './bodyAttacks.ts';
import { acBonusesOf, saveBonusesOf, type PickedBonuses } from './bonuses.ts';

/** The weapons a bonus is for: a kind, or the items by their ids. */
export type BonusWeapons = 'melee' | 'missile' | readonly string[];

/** What a bonus does to damage: adds to it, multiplies it ("double damage"), or puts other dice in the weapon's place. */
export type DamageBonus = { add: number } | { times: number } | { dice: string };

/** One bonus: who gives it, when it holds, and each number it changes, worked out for the character's level. */
export interface Bonus {
  /** "Bog folk", "Lantern Warden", a picked trait's name. */
  source: string;
  from: 'kindred' | 'class' | 'trait';
  /** The situation in the book's words; null when it always holds. */
  when: string | null;
  /** The weapons it is for; null for any. Only an attack or a damage bonus names them. */
  with: BonusWeapons | null;
  /** The attacks of the character's body that `with` names (#2601), by id: no item has their names. */
  bodyNames?: ReadonlyMap<string, string>;
  attack?: number;
  damage?: DamageBonus;
  reaction?: number;
  loyalty?: number;
  /** By the score's key; `most` is the highest the score may then be. */
  scores?: { by: Readonly<Record<string, number>>; most: number | null };
  /** On every save, or by the save's key; `vs` is what the save is against, null for anything. */
  saves?: { bonus: number | Readonly<Record<string, number>>; vs: string | null };
  initiative?: number | 'winsTies';
  /** The highest face that surprises the character. */
  surprisedOn?: number;
  /** By the score's key, then the column of its table: how many rows higher that column is read. */
  columnSteps?: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /** From `acBonus` alone; `bonuses` has no armour class. */
  armourClass?: number;
}

/** The character the list is worked out for: the kindred as the class plays it (`raceDataAsPlayed`), and the picked traits. */
export interface BonusesFor {
  race: Record<string, unknown> | null;
  klass: Record<string, unknown> | null;
  level: number;
  scores: Record<string, number>;
  picked: readonly PickedBonuses[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isWords = (value: unknown): value is string => typeof value === 'string' && plainTrimmed(value) !== '';

const isByLevel = (value: unknown): value is { byLevel: unknown } => isRecord(value) && Object.hasOwn(value, 'byLevel');
/** A number as `bonuses` writes one: whole, or `{ byLevel: [{ level, value }] }`. */
const isAmount = (value: unknown): boolean =>
  isWhole(value) || (isByLevel(value) && Array.isArray(value.byLevel) && value.byLevel.length > 0 && value.byLevel.every((row: unknown) => isRecord(row) && isWhole(row.level) && row.level >= 1 && isWhole(row.value)));
const isTable = (value: unknown, each: (part: unknown) => boolean): value is Record<string, unknown> => isRecord(value) && Object.keys(value).length > 0 && Object.values(value).every(each);

const AMOUNT = 'a whole number, or { "byLevel": [{ "level", "value" }] }';
/** Each number a bonus may carry: whether a value is one the app reads, and what it should be. */
const NUMBERS: Record<string, { reads: (value: unknown) => boolean; shape: string }> = {
  attack: { reads: isAmount, shape: AMOUNT },
  damage: {
    reads: (v) => isAmount(v) || (isRecord(v) && Object.keys(v).length === 1 && (isAmount(v.times) || (typeof v.dice === 'string' && /^\d*d\d+(\s*[+−-]\s*\d+)?$/i.test(v.dice.trim())))),
    shape: `${AMOUNT}, or { "times": 2 }, or { "dice": "3d4" }`,
  },
  reaction: { reads: isAmount, shape: AMOUNT },
  loyalty: { reads: isAmount, shape: AMOUNT },
  scores: { reads: (v) => !isByLevel(v) && isTable(v, isAmount), shape: `{ "<score>": ${AMOUNT} }` },
  saves: { reads: (v) => isAmount(v) || (!isByLevel(v) && isTable(v, isAmount)), shape: `${AMOUNT}, or { "<save>": the same }` },
  initiative: { reads: (v) => v === 'winsTies' || isAmount(v), shape: `${AMOUNT}, or "winsTies"` },
  surprisedOn: { reads: isAmount, shape: `the highest face that surprises: ${AMOUNT}` },
  columnSteps: { reads: (v) => isTable(v, (columns) => isTable(columns, isAmount)), shape: '{ "<score>": { "<column>": 1 } }' },
};
const FOR_WEAPONS = ['attack', 'damage'];

/** What is wrong with one entry of `bonuses`, a line each, for the pack checker. Empty when the app reads it. */
export function bonusProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['should be { "when"?: "<the situation>", "with"?: …, and the numbers it changes }'];
  const problems: string[] = [];
  const numbers = Object.keys(value).filter((key) => Object.hasOwn(NUMBERS, key));
  for (const key of Object.keys(value)) {
    if (['when', 'with', 'most', 'vs'].includes(key) || numbers.includes(key)) continue;
    problems.push(/^(ac|acBonus|armou?rClass)$/i.test(key) ? `"${key}": an armour class bonus goes in acBonus` : `"${key}" isn't a part of a bonus`);
  }
  if (value.when !== undefined && !isWords(value.when)) problems.push(`when ${JSON.stringify(value.when)} should be the situation in words ("in bright light"); leave it out for a bonus that always holds`);
  for (const key of numbers) if (!NUMBERS[key]!.reads(value[key])) problems.push(`${key} ${JSON.stringify(value[key])} should be ${NUMBERS[key]!.shape}`);
  if (numbers.length === 0) problems.push('names no number it changes');
  if (value.with !== undefined) {
    if (value.with !== 'melee' && value.with !== 'missile' && !(Array.isArray(value.with) && value.with.length > 0 && value.with.every(isWords))) problems.push(`with ${JSON.stringify(value.with)} should be "melee", "missile" or a list of item ids`);
    const others = numbers.filter((key) => !FOR_WEAPONS.includes(key));
    if (others.length > 0) problems.push(`with is for attack and damage alone; put ${others.join(', ')} in an entry of its own`);
  }
  if (value.most !== undefined && !(isWhole(value.most) && value.scores !== undefined)) problems.push('most should be a whole number, the highest value of the scores it stands beside');
  if (value.vs !== undefined && !(isWords(value.vs) && value.saves !== undefined)) problems.push('vs should be what the save is against, in words, beside saves');
  return problems;
}

/** The number at a level; null for none, and below the first row of `byLevel`. */
function numberAt(value: unknown, level: number): number | null {
  const number = isByLevel(value) ? rowAtLevel(value.byLevel, level)?.value : value;
  return isWhole(number) ? number : null;
}

/** What it adds at a level (`numberAt`); null for nought too, which adds nothing. */
const amountAt = (value: unknown, level: number): number | null => numberAt(value, level) || null;

/** A table's numbers at a level, those that are none left out; null when nothing is left. */
function amountsAt(value: unknown, level: number): Record<string, number> | null {
  if (!isRecord(value)) return null;
  const kept = Object.entries(value).flatMap(([key, each]) => {
    const amount = amountAt(each, level);
    return amount === null ? [] : [[key.trim(), amount] as const];
  });
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

function damageAt(value: unknown, level: number): DamageBonus | null {
  if (isRecord(value) && typeof value.dice === 'string') return { dice: value.dice.trim() };
  if (isRecord(value) && value.times !== undefined) {
    const times = amountAt(value.times, level);
    return times === null ? null : { times };
  }
  const add = amountAt(value, level);
  return add === null ? null : { add };
}

function stepsAt(value: unknown, level: number): Record<string, Record<string, number>> | null {
  if (!isRecord(value)) return null;
  const kept = Object.entries(value).flatMap(([score, columns]) => {
    const steps = amountsAt(columns, level);
    return steps ? [[score.trim(), steps] as const] : [];
  });
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

type Giver = Pick<Bonus, 'source' | 'from'>;
/** A bonus of an older field: no weapons, and no situation but the one its field words. */
const older = (giver: Giver, when: string | null = null) => ({ ...giver, when, with: null });

/** One entry of `bonuses` at a level; none when the format doesn't allow it, or when it changes nothing yet. */
function bonusAt(raw: unknown, level: number): Omit<Bonus, keyof Giver>[] {
  if (!isRecord(raw) || bonusProblems(raw).length > 0) return [];
  const [attack, reaction, loyalty] = [raw.attack, raw.reaction, raw.loyalty].map((v) => amountAt(v, level));
  // A face, not a change to one: 0 is never surprised.
  const surprisedOn = numberAt(raw.surprisedOn, level);
  const damage = damageAt(raw.damage, level);
  const scores = amountsAt(raw.scores, level);
  const saves = isRecord(raw.saves) && !isByLevel(raw.saves) ? amountsAt(raw.saves, level) : amountAt(raw.saves, level);
  const initiative = raw.initiative === 'winsTies' ? raw.initiative : amountAt(raw.initiative, level);
  const columnSteps = stepsAt(raw.columnSteps, level);
  const numbers: Partial<Bonus> = {
    ...(attack ? { attack } : {}),
    ...(damage ? { damage } : {}),
    ...(reaction ? { reaction } : {}),
    ...(loyalty ? { loyalty } : {}),
    ...(scores ? { scores: { by: scores, most: isWhole(raw.most) ? raw.most : null } } : {}),
    ...(saves ? { saves: { bonus: saves, vs: plainTrimmed(raw.vs) || null } } : {}),
    ...(initiative ? { initiative } : {}),
    ...(surprisedOn !== null ? { surprisedOn } : {}),
    ...(columnSteps ? { columnSteps } : {}),
  };
  if (Object.keys(numbers).length === 0) return [];
  const weapons = raw.with === 'melee' || raw.with === 'missile' ? raw.with : Array.isArray(raw.with) ? raw.with.map((id) => plainTrimmed(id)) : null;
  return [{ when: plainTrimmed(raw.when) || null, with: weapons, ...numbers }];
}

/** An owner's own `bonuses`, then those of each of its abilities the character's level has reached; the giver is the caller's to name. */
export function ownBonuses(owner: { bonuses?: unknown; abilities?: unknown }, level: number): Omit<Bonus, keyof Giver>[] {
  const reached = (Array.isArray(owner.abilities) ? owner.abilities : []).filter(isRecord).filter((a) => !isWhole(a.fromLevel) || a.fromLevel <= level);
  return [owner, ...reached].flatMap((from) => (Array.isArray(from.bonuses) ? from.bonuses : [])).flatMap((raw: unknown) => bonusAt(raw, level));
}
const newBonuses = (owner: { bonuses?: unknown; abilities?: unknown }, giver: Giver, level: number): Bonus[] => ownBonuses(owner, level).map((b) => ({ ...giver, ...b }));

/** A `saveBonus`: its own condition is what the save is against. */
const oldSaves = (field: unknown, giver: Giver): Bonus[] =>
  saveBonusesOf(field).map((b) => ({ ...older(giver), saves: { bonus: b.saves ? Object.fromEntries(b.saves.map((key) => [key, b.bonus])) : b.bonus, vs: b.against } }));

/** A kindred's `saveBonusByCon` at the character's score: a bonus for each save it names, "D(poison)" against poison alone. */
function conSaves(race: Record<string, unknown>, scores: Record<string, number>, giver: Giver): Bonus[] {
  const bonus = conSaveBonus(race, scores);
  const named = isRecord(race.saveBonusByCon) && Array.isArray(race.saveBonusByCon.saves) ? race.saveBonusByCon.saves.filter(isWords) : [];
  if (!bonus) return [];
  return named.map(saveKeyOf).map(({ key, against }) => ({ ...older(giver), saves: { bonus: { [key]: bonus }, vs: against } }));
}

function oldLoyalty(field: unknown, giver: Giver): Bonus[] {
  return isWhole(field) && field !== 0 ? [{ ...older(giver), loyalty: field }] : [];
}

/**
 * The list: armour class first, in the order its breakdown has (`acBonusesOf`), then the kindred's, the class's and each
 * picked trait's, the older fields of each before its `bonuses`.
 */
export function bonusListOf({ race, klass, level, scores, picked }: BonusesFor): Bonus[] {
  const nameOf = (data: Record<string, unknown> | null, fallback: string) => plainTrimmed(data?.name) || fallback;
  const kindred: Giver = { source: nameOf(race, 'Your kindred'), from: 'kindred' };
  const ofClass: Giver = { source: nameOf(klass, 'Your class'), from: 'class' };
  const body = new Map(bodyAttacksOf({ race, klass, level, picked }).map((a) => [a.id, a.name]));
  const named = (bonus: Bonus): Bonus => (Array.isArray(bonus.with) && bonus.with.some((id: string) => body.has(id)) ? { ...bonus, bodyNames: body } : bonus);
  const armour = (from: Bonus['from'], bonuses: ReturnType<typeof acBonusesOf>): Bonus[] => bonuses.map((b) => ({ ...older({ source: b.source, from }, b.when), armourClass: b.value }));
  return [
    ...armour('kindred', acBonusesOf(race, null, level)),
    ...armour('class', acBonusesOf(null, klass, level)),
    ...armour('trait', acBonusesOf(null, null, level, picked)),
    ...(race ? [...conSaves(race, scores, kindred), ...oldSaves(race.saveBonus, kindred), ...oldLoyalty(race.retainerLoyaltyBonus, kindred), ...newBonuses(race, kindred, level)] : []),
    ...(klass ? [...oldSaves(klass.saveBonus, ofClass), ...newBonuses(klass, ofClass, level)] : []),
    ...picked.flatMap((trait) => {
      const giver: Giver = { source: trait.name, from: 'trait' };
      return [...oldSaves(trait.saveBonus, giver), ...oldLoyalty(trait.retainerLoyaltyBonus, giver), ...newBonuses(trait, giver, level)];
    }),
  ].map(named);
}
