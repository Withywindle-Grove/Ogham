// Training for a level (the level-up loop, LU10, #832; docs/specs/level-up-loop.md, "The readers", `trainingOf`;
// rulings lu-16 to lu-19; page 75, frames 75-D1 to D5, approved 2026-12-08). Pure:
//   trainingOf: from the pack's training gate (`RequirementGate`, levelUpRules.ts), the weeks (the roll the player
//     entered, times the alone factor), the cost (coin × the weeks rolled × the character's present level as the pack
//     says, times the alone factor; #2642), its words ("3 weeks at level 3 × 50 herons a week"), and the mentors who
//     qualify (same class, a level above the character's present one, `trainsTo` at or above the level trained for)
//     apart from those shown who train another class (named, not listed).
//   packMentorsOf: the GM's list from every loaded pack: each person with a `mentor` block (07 §5), with its words.
//   trainingCoinOf: the coin the cost is counted in, the setting's base coin.
import { diceAverage } from './creationRules.ts';
import type { Denomination } from '../inventory/coinWords.ts';
import { mentorOf, type RequirementGate } from '../library/levelUpRules.ts';
import { entryByRef } from '../library/stack.ts';
import type { MentorWords } from './levelUpData.ts';

/** A mentor as training reads it: their id on the GM's list (null for a pack's person not yet on it) and their words. */
export interface TrainingMentor extends MentorWords {
  id: string;
}

export interface TrainingInput {
  /** The level trained for; the cost and the mentor's own level read the one before it (`presentLevel`). */
  level: number;
  /** Alone (true) or with a mentor. */
  alone: boolean;
  /** The weeks as rolled (or the pack's set weeks): before the alone factor. */
  roll: number;
  /** The character's class (its id), for the mentors who qualify. */
  classId: string | null;
  /** The mentors the player may pick from: those the GM has shown. */
  mentors: readonly TrainingMentor[];
}

export interface TrainingRead {
  /** The weeks the training takes: the roll, times the alone factor. */
  weeks: number;
  /** The weeks the cost is counted from: the roll, without the alone factor (#2642, point 3). */
  paidWeeks: number;
  /** The cost in the setting's base coin (0: free). */
  cost: number;
  /** The rate per week (or per level, or flat) the cost is counted from; null when the pack gives no cost. */
  rate: number | null;
  /** The mentors who qualify, in the order given. */
  mentors: TrainingMentor[];
  /** Mentors shown who train another class: named, not listed (75-D2). */
  otherClass: TrainingMentor[];
  /** The pack lets the character train alone. */
  aloneAllowed: boolean;
}

/** The level the character has while they train: one below the level trained for (#2642). */
const presentLevel = (trainedFor: number) => trainedFor - 1;

/** Does this mentor train that class? */
const trainsClass = (m: MentorWords, classId: string | null) => m.classes === 'any' || (classId !== null && m.classes.includes(classId));

/** The weeks the pack opens on: a roll's average (dice entry A), a set number, or 1 when it gives neither. */
export function weeksOpening(rule: RequirementGate): { weeks: number; dice: string | null } {
  if (rule.weeks && 'set' in rule.weeks) return { weeks: rule.weeks.set, dice: null };
  if (rule.weeks && 'roll' in rule.weeks) return { weeks: Math.max(1, diceAverage(rule.weeks.roll) ?? 1), dice: rule.weeks.roll };
  return { weeks: 1, dice: null };
}

/** trainingOf (seam 1): the weeks, the cost and the mentors who qualify, for a training alone or with a mentor. */
export function trainingOf(rule: RequirementGate, input: TrainingInput): TrainingRead {
  const alone = input.alone && rule.alone !== null;
  const weeks = Math.max(0, Math.round(input.roll * (alone ? rule.alone!.weeksTimes : 1)));
  // Alone, the cost factor is held against the whole price with a mentor: the longer weeks don't raise it (#2642).
  const paidWeeks = Math.max(0, Math.round(input.roll));
  const rate = rule.cost ? rule.cost.coin : null;
  const cost = rule.cost
    ? Math.round(rule.cost.coin * (rule.cost.perWeek ? paidWeeks : 1) * (rule.cost.timesLevel ? presentLevel(input.level) : 1) * (alone ? rule.alone!.costTimes : 1))
    : 0;
  const fits = (m: TrainingMentor) =>
    (!rule.by.levelAbove || m.level > presentLevel(input.level)) && (m.trainsTo === null || m.trainsTo >= input.level);
  const ofClass = (m: TrainingMentor) => !rule.by.sameClass || trainsClass(m, input.classId);
  return {
    weeks,
    paidWeeks,
    cost,
    rate,
    mentors: input.mentors.filter((m) => ofClass(m) && fits(m)),
    otherClass: input.mentors.filter((m) => !ofClass(m)),
    aloneAllowed: rule.alone !== null,
  };
}

const figure = (n: number) => n.toLocaleString('en');

/**
 * The cost's working in words (75-D3): "3 weeks at level 3 × 50 herons a week"; "Level 3 × 50 herons"; "3 weeks × 50
 * herons a week"; alone with a cost factor, ", × 0.5 alone" after it. The weeks are those paid for
 * (`paidWeeks`). `level` is the level trained for; the words name the character's present one, which the cost is counted
 * from. `coin` names an amount ("50 herons").
 */
export function costWords(rule: RequirementGate, read: TrainingRead, level: number, alone: boolean, coin: (n: number) => string): string {
  if (!rule.cost) return '';
  const rate = rule.cost.perWeek ? `${coin(rule.cost.coin)} a week` : coin(rule.cost.coin);
  const weeks = `${read.paidWeeks} ${read.paidWeeks === 1 ? 'week' : 'weeks'}`;
  const base = rule.cost.perWeek
    ? rule.cost.timesLevel
      ? `${weeks} at level ${presentLevel(level)} × ${rate}`
      : `${weeks} × ${rate}`
    : rule.cost.timesLevel
      ? `Level ${presentLevel(level)} × ${rate}`
      : rate;
  const times = alone && rule.alone && rule.alone.costTimes !== 1 ? `, × ${figure(rule.alone.costTimes)} alone` : '';
  return `${base}${times}`;
}

/** The setting's base coin (the `currency` entry worth 1), else its first; null with none. */
export function trainingCoinOf(rulesSets: readonly Record<string, unknown>[], denominations: readonly Denomination[]): Denomination | null {
  for (const rules of [...rulesSets].reverse()) {
    if (!Array.isArray(rules.currency)) continue;
    const base = rules.currency.find((c: unknown) => typeof c === 'object' && c !== null && (c as { valueInBase?: unknown }).valueInBase === 1) as { key?: unknown } | undefined;
    const found = base && denominations.find((d) => d.key === base.key);
    if (found) return found;
    break;
  }
  return denominations[0] ?? null;
}

/** A pack's person who trains (07 §5 `mentor`), with the pack and entry it comes from, as the GM's list shows it. */
export interface PackMentor {
  packId: string;
  entryId: string;
  words: MentorWords;
}

type Entry = { kind: string; packId: string; packEntryId: string; name: string; data: Record<string, unknown> };

/** A place's name as players read it (its `playerView.name`), else its own. */
function placeName(entries: readonly Entry[], placeId: string | null): string {
  if (!placeId) return '';
  const place = entryByRef(entries, 'location', placeId);
  if (!place) return '';
  const view = place.data.playerView;
  const said = typeof view === 'object' && view !== null ? (view as { name?: unknown }).name : undefined;
  return typeof said === 'string' && said.trim() ? said.trim() : place.name;
}

/** packMentorsOf: every loaded pack's people with a `mentor` block, in the packs' order, with their words (lu-16). */
export function packMentorsOf(entries: readonly Entry[]): PackMentor[] {
  return entries.flatMap((e) => {
    if (e.kind !== 'npc') return [];
    const mentor = mentorOf(e.data);
    if (!mentor) return [];
    return [{ packId: e.packId, entryId: e.packEntryId, words: { name: e.name, classes: mentor.classes, level: mentor.level, trainsTo: mentor.trainsTo, place: placeName(entries, mentor.placeId) } }];
  });
}
