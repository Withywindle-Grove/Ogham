// The optional rule for gear the class does not allow (07 `disallowedGear` on a rules set, #2643): while its option is on,
// a character may use a weapon or armour that the class or the kindred forbids, at a penalty to hit and to armour class.
// The equip check opens the limits (equipWarnings.ts), `weaponPenalty` counts the one and `workOutAc` the other. Pure.
import { optionSpecOn, specText } from '../library/optionGate.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const penaltyOf = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value < 0 ? value : 0);

/** The rule's two numbers, each 0 or less: worse by so much, whichever way the setting counts armour class. */
export interface DisallowedGear {
  attack: number;
  armourClass: number;
}

/** The rule in play: the top rules set that has one decides; null without one, or while its option is off. */
export function disallowedGearOf(rulesSets: readonly Record<string, unknown>[], choices: Readonly<Record<string, string>>): DisallowedGear | null {
  const rule = [...rulesSets].reverse().map((r) => r.disallowedGear).find(isRecord);
  if (!rule || specText(rule.option) === '' || !optionSpecOn(rule.option, choices)) return null;
  return { attack: penaltyOf(rule.attack), armourClass: penaltyOf(rule.armourClass) };
}
