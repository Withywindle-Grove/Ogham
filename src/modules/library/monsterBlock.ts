// A stat block at the table (spec monsters-at-the-table, piece A, MT-1; rulings mdc-1 to mdc-26 and m63-1 to m63-12):
// the one function that gives a block's hit-points plan (one shared rule, one function: the Add foes sheet and the
// foes on the card both read it), the setting's monster hit die (07 `rulesSets[].monsterHitDie`) and the block's book
// entry (`spread`, the shape a class's has, and `imageId`). The app never rolls: a plan says what to roll or what to
// take. Pure; nothing here is a screen. The checker's half is scripts/pack-additions.mjs (`monsterBlockNotes`).
import { diceAverage } from '../characters/creationRules.ts';
import { readSpread } from './spread.ts';
import type { RuleBlock } from './ruleText.ts';

/** One Hit Dice choice of a range line (07 `hitDiceChoices`): `count` of the setting's die, plus `add`. Integers. */
export interface HitDiceChoice {
  count: number;
  add: number;
}

/** What a stat block's hit points are, for adding foes (the spec's hit-points plan). */
export type HpPlan =
  /** Dice and their average: "2d8+1", 10; `averageWorkedOut` when the block prints no average and the app worked it out. */
  | { kind: 'dice'; dice: string; average: number; averageWorkedOut: boolean }
  /** A fixed number: no roll. */
  | { kind: 'fixed'; value: number }
  /** A range of Hit Dice: the GM picks one first ("How many Hit Dice?"), then it is dice. */
  | { kind: 'choose'; choices: HitDiceChoice[]; die: string }
  /** The page says they vary (`hpVaries`): its own words, and boxes. */
  | { kind: 'varies'; words: string }
  /** Nothing to go on: boxes, "Set max". */
  | { kind: 'none' };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : null);
/** A whole number of 0 or more, as a number or as words of digits alone ("12"). */
const wholeOf = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\s*\d+\s*$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** A die as the setting names it: "d8", "1d8" or "D8" read as "d8"; null for anything else. */
export function readDie(value: unknown): string | null {
  const m = typeof value === 'string' ? /^\s*1?\s*d\s*(\d+)\s*$/i.exec(value) : null;
  return m && Number(m[1]) >= 2 ? `d${Number(m[1])}` : null;
}

/** The setting's monster hit die: the first rules set (top pack first) that names one readably; null for none. */
export function monsterHitDieOf(rulesSets: readonly Record<string, unknown>[]): string | null {
  for (const rules of rulesSets) {
    const die = readDie(rules.monsterHitDie);
    if (die) return die;
  }
  return null;
}

/**
 * A block's `hitDiceChoices`, read: each `{ count, add? }` with `count` a whole number of 1 or more and `add` a whole
 * number (0 when left out); an entry that isn't is left out (the checker names it); a choice given twice is kept once.
 * Null when the block has no `hitDiceChoices` at all.
 */
export function readHitDiceChoices(value: unknown): HitDiceChoice[] | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((raw): HitDiceChoice[] => {
    if (!isRecord(raw) || !Number.isInteger(raw.count) || (raw.count as number) < 1) return [];
    if (raw.add !== undefined && !Number.isInteger(raw.add)) return [];
    const choice = { count: raw.count as number, add: (raw.add as number | undefined) ?? 0 };
    const key = `${choice.count}/${choice.add}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [choice];
  });
}

/** A choice as dice: 4 and "d8" → "4d8"; with an add, "4d8+2" or "4d8-1". */
export const choiceDice = (choice: HitDiceChoice, die: string): string => `${choice.count}${die}${choice.add > 0 ? `+${choice.add}` : choice.add < 0 ? `${choice.add}` : ''}`;

/** Dice with their average, the printed one if any; never below 0. Null when `dice` isn't dice. */
function diceOf(dice: string, printed: number | null): HpPlan | null {
  const worked = diceAverage(dice);
  if (worked === null) return null;
  return printed !== null ? { kind: 'dice', dice, average: printed, averageWorkedOut: false } : { kind: 'dice', dice, average: Math.max(0, worked), averageWorkedOut: true };
}

/**
 * A stat block's hit-points plan, from its data and the setting's monster hit die (`monsterHitDieOf`). In order:
 * - `hitDiceChoices` (a range line): `choose`, its `hp` and `hpAverage` ignored. With a `picked` choice, `dice` (count ×
 *   die + add, its average worked out and rounded down). With no monster hit die there is no die to give, so `none`.
 * - `hpVaries` true: `varies`, with the block's own words for its hit points ("" when it gives none).
 * - `hp` as dice ("2d8+1", or "2d8+1 (10)" with the average written after it): `dice`, the average `hpAverage` (or the
 *   one in brackets) where the block prints one, else worked out, rounded down and marked.
 * - `hp` a whole number (or `hpAverage` alone): `fixed`.
 * - anything else: `none`.
 * The app never rolls.
 */
export function hpPlan(data: Record<string, unknown>, monsterHitDie: string | null, picked?: HitDiceChoice): HpPlan {
  const choices = readHitDiceChoices(data.hitDiceChoices);
  if (choices !== null) {
    const die = readDie(monsterHitDie);
    if (!die || choices.length === 0) return { kind: 'none' };
    if (picked) return diceOf(choiceDice(picked, die), null) ?? { kind: 'none' };
    return { kind: 'choose', choices, die };
  }
  if (data.hpVaries === true) return { kind: 'varies', words: words(data.hp) ?? '' };
  const hp = words(data.hp);
  if (hp !== null) {
    const fixed = wholeOf(hp);
    if (fixed !== null) return { kind: 'fixed', value: fixed };
    // "2d8+1 (10)": the dice, and the average written after them.
    const m = /^(.*?)\s*\((\d+)\)\s*$/.exec(hp);
    const dice = (m ? m[1]! : hp).trim();
    const printed = wholeOf(data.hpAverage) ?? (m ? Number(m[2]) : null);
    const plan = diceOf(dice, printed);
    if (plan) return plan;
  }
  const average = wholeOf(data.hpAverage);
  return average !== null ? { kind: 'fixed', value: average } : { kind: 'none' };
}

/** A stat block's whole entry in the book's words (07 `spread`, mdc-17) and its picture (`imageId`), for the GM. */
export interface StatBlockBook {
  /** The entry's blocks in the book's order, its source blocks left out; empty when the pack gives none. */
  blocks: RuleBlock[];
  /** The entry's source lines, for the foot of From the book. */
  sources: string[];
  /** The block's picture's id (07, images), or null. */
  imageId: string | null;
}

/** A stat block's book entry and picture, as the pack gives them. A stat block is the GM's alone (07, statBlocks). */
export function statBlockBook(data: Record<string, unknown>): StatBlockBook {
  // The spread is read as a class's is; a stat block has no after-level text.
  const spread = readSpread({ spread: data.spread });
  return { blocks: spread?.blocks ?? [], sources: spread?.sources ?? [], imageId: words(data.imageId) };
}
