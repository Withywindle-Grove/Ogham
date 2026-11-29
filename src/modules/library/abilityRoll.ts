// The pack's roll on an ability (ruled 2026-11-29, plf-5, `docs/design/rulings/player-feedback-2026-11-29.md`; G-236):
// an ability of a class, a kindred or a trait-list entry may carry `roll: { die, target, rollMode? }`, one fixed chance
// in a skill's shape (07, classes' `abilities`): a die of "d6" or "%", a whole-number target on it, and the skill's two
// roll modes. A roll the app can't read is passed over, never guessed; the pack checker names it
// (scripts/pack-ability-rolls.mjs). Pure.
import type { SkillChance } from './skillChance.ts';

export const ABILITY_ROLL_DICE = ['d6', '%'] as const;
export const ABILITY_ROLL_MODES = ['x-in-6', 'equal-or-over'] as const;

/** One fixed chance an ability offers, as the pack gives it: "2-in-6" is { die: 'd6', target: 2 }. */
export interface AbilityRoll {
  die: (typeof ABILITY_ROLL_DICE)[number];
  target: number;
  /** As a skill's (CS-5a): "x-in-6" (the default) or "equal-or-over" ("5+ on d6"). Absent when the pack leaves it out. */
  rollMode?: (typeof ABILITY_ROLL_MODES)[number];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const facesOf = (die: AbilityRoll['die']) => (die === '%' ? 100 : 6);
const isDie = (die: unknown): die is AbilityRoll['die'] => (ABILITY_ROLL_DICE as readonly unknown[]).includes(die);
const isMode = (mode: unknown): mode is NonNullable<AbilityRoll['rollMode']> => (ABILITY_ROLL_MODES as readonly unknown[]).includes(mode);

/**
 * What's wrong with a `roll`, one line each, for the pack checker (plf-6): not a roll at all; a die other than the two;
 * a target that isn't a whole number from 1 to the die's faces (100 for "%"); an unknown roll mode. Empty when good.
 */
export function abilityRollProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['should be { "die": "d6" | "%", "target": <a whole number>, "rollMode"?: "x-in-6" | "equal-or-over" }'];
  const problems: string[] = [];
  if (!isDie(value.die)) problems.push(`die ${JSON.stringify(value.die) ?? '(none)'} should be "d6" or "%"`);
  else if (!(Number.isInteger(value.target) && (value.target as number) >= 1 && (value.target as number) <= facesOf(value.die))) {
    problems.push(`target ${JSON.stringify(value.target) ?? '(none)'} should be a whole number from 1 to ${facesOf(value.die)}`);
  }
  if (value.rollMode !== undefined && !isMode(value.rollMode)) problems.push(`rollMode ${JSON.stringify(value.rollMode)} should be "x-in-6" or "equal-or-over"`);
  return problems;
}

/** An ability's `roll` as the app reads it, or null when there is none or it can't be read (never a guess). */
export function abilityRollOf(value: unknown): AbilityRoll | null {
  if (!isRecord(value) || abilityRollProblems(value).length > 0) return null;
  const die = value.die as AbilityRoll['die'];
  const rollMode = value.rollMode as AbilityRoll['rollMode'];
  return { die, target: value.target as number, ...(rollMode ? { rollMode } : {}) };
}

/** A roll's chance of success as whole faces of whole sides (skillChance.ts): "5+ on d6" is 2 of 6. */
export function abilityRollChance(roll: AbilityRoll): SkillChance {
  const sides = facesOf(roll.die);
  return { hits: roll.rollMode === 'equal-or-over' ? sides - roll.target + 1 : roll.target, sides };
}
