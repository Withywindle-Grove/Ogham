// What a night's rest in a town heals (#2273; docs/specs/town.md, TWN11; sf-2; 07 Settlements): the setting's rule alone, no
// number of the app's own. The most specific one that is given counts, and nothing below it is read:
//   1. `onGoodRest` of the character's way of living (lifestyles.ts);
//   2. `settlement.overnight.onGoodRest`, from the top rules set that gives it;
//   3. the sleep step of the settlement's way of exploring.
// An empty list is given, and heals nothing. What a full day adds is `readBetweenAdventures().fullDayRest`. The database reads
// the same at each dawn (private.town_night_heal, private.town_rest_heals): src/testing/townNightCases.ts holds the two to one
// table. Pure.
import { optionGate, type Choices } from '../library/optionGate.ts';
import { readExploration } from './modes.ts';
import { goodRestHeal, sleepStepOf } from './nightRules.ts';
import { startModeOf } from './startWhere.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Hit points as a whole number, or dice as written; null: none. `way`: the character's way of living, null for none. */
export function townNightHeal(rulesSets: readonly Record<string, unknown>[], choices: Choices, way: { onGoodRest: unknown[] | null } | null = null): number | string | null {
  if (way?.onGoodRest) return goodRestHeal(way.onGoodRest);
  for (const { settlement } of [...rulesSets].reverse()) {
    if (!isRecord(settlement) || !isRecord(settlement.overnight)) continue;
    const { inPlay, data } = optionGate({ kind: 'townEntry', data: settlement.overnight }, choices);
    if (inPlay && Array.isArray(data.onGoodRest)) return goodRestHeal(data.onGoodRest);
  }
  const { modes } = readExploration(rulesSets);
  const step = sleepStepOf(startModeOf(modes, { way: 'wilderness', settlement: true }), modes, choices);
  return step ? goodRestHeal(step.onGoodRest) : null;
}
