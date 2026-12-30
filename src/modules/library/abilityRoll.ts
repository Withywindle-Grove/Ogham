// The pack's roll on an ability (ruled 2026-11-29, plf-5, `docs/design/rulings/player-feedback-2026-11-29.md`; G-236):
// an ability of a class, a kindred or a trait-list entry may carry `roll: { die, target, rollMode?, when? }`, one fixed
// chance in a skill's shape (07, classes' `abilities`): a die of "d6" or "%", a whole-number target on it, the skill's
// two roll modes, and the situation it holds in, when it does not always hold (#2555). A roll the app can't read is passed over, never guessed; the pack checker names it
// (scripts/pack-ability-rolls.mjs). Pure.
import { plainTrimmed } from './linkMarks.ts';
import type { SkillChance } from './skillChance.ts';

const ABILITY_ROLL_DICE = ['d6', '%'] as const;
const ABILITY_ROLL_MODES = ['x-in-6', 'equal-or-over'] as const;

/** One fixed chance an ability offers, as the pack gives it: "2-in-6" is { die: 'd6', target: 2 }. */
export interface AbilityRoll {
  die: (typeof ABILITY_ROLL_DICE)[number];
  target: number;
  /** As a skill's (CS-5a): "x-in-6" (the default) or "equal-or-over" ("5+ on 1d6"). Absent when the pack leaves it out. */
  rollMode?: (typeof ABILITY_ROLL_MODES)[number];
  /** The one situation the chance holds in, in the book's words after "when": "wading" (#2555). Absent: it always holds. */
  when?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** The faces of a roll's die: "%" is a d100, else a d6. The one place this is decided (cs-6). */
export const facesOf = (die: AbilityRoll['die']): 6 | 100 => (die === '%' ? 100 : 6);
// Each list widened to `readonly unknown[]` (always true of a readonly tuple) so `includes` takes any value.
const isDie = (die: unknown): die is AbilityRoll['die'] => (ABILITY_ROLL_DICE as readonly unknown[]).includes(die);
const isMode = (mode: unknown): mode is NonNullable<AbilityRoll['rollMode']> => (ABILITY_ROLL_MODES as readonly unknown[]).includes(mode);
const isWhen = (when: unknown): when is string => typeof when === 'string' && plainTrimmed(when) !== '';
const targetOn = (target: unknown, die: AbilityRoll['die']): target is number => typeof target === 'number' && Number.isInteger(target) && target >= 1 && target <= facesOf(die);

/**
 * What's wrong with a `roll`, one line each, for the pack checker (plf-6): not a roll at all; a die other than the two;
 * a target that isn't a whole number from 1 to the die's faces (100 for "%"); an unknown roll mode; a `when` with no
 * words. Empty when good.
 */
export function abilityRollProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['should be { "die": "d6" | "%", "target": <a whole number>, "rollMode"?: "x-in-6" | "equal-or-over", "when"?: "<the situation>" }'];
  const problems: string[] = [];
  if (!isDie(value.die)) problems.push(`die ${JSON.stringify(value.die) ?? '(none)'} should be "d6" or "%"`);
  else if (!targetOn(value.target, value.die)) problems.push(`target ${JSON.stringify(value.target) ?? '(none)'} should be a whole number from 1 to ${facesOf(value.die)}`);
  if (value.rollMode !== undefined && !isMode(value.rollMode)) problems.push(`rollMode ${JSON.stringify(value.rollMode)} should be "x-in-6" or "equal-or-over"`);
  if (value.when !== undefined && !isWhen(value.when)) problems.push(`when ${JSON.stringify(value.when)} should be the situation in words ("wading"); leave it out for a chance that always holds`);
  return problems;
}

/** Whether a `roll` is one the app reads: the same checks as `abilityRollProblems`, none failing. */
function isAbilityRoll(value: unknown): value is AbilityRoll {
  return isRecord(value) && isDie(value.die) && targetOn(value.target, value.die) && (value.rollMode === undefined || isMode(value.rollMode)) && (value.when === undefined || isWhen(value.when));
}

/** An ability's `roll` as the app reads it, or null when there is none or it can't be read (never a guess). */
export function abilityRollOf(value: unknown): AbilityRoll | null {
  if (!isAbilityRoll(value)) return null;
  return { die: value.die, target: value.target, ...(value.rollMode ? { rollMode: value.rollMode } : {}), ...(value.when ? { when: plainTrimmed(value.when) } : {}) };
}

/** A roll's chance of success as whole faces of whole sides (skillChance.ts): "5+ on 1d6" is 2 of 6. */
export function abilityRollChance(roll: AbilityRoll): SkillChance {
  const sides = facesOf(roll.die);
  return { hits: roll.rollMode === 'equal-or-over' ? sides - roll.target + 1 : roll.target, sides };
}
