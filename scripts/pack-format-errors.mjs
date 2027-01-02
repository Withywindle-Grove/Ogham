// Every error of one pack's format, in the order the checker prints them. Used by scripts/check-pack.mjs.
import { abilityRollErrors } from './pack-ability-rolls.mjs';
import { explorationErrors, outdoorsErrors } from './pack-areas.mjs';
import { betweenAdventuresFindings } from './pack-between-adventures.mjs';
import { bodyAttackErrors } from './pack-body-attacks.mjs';
import { bonusErrors } from './pack-bonuses.mjs';
import { classMarkErrors } from './pack-class-marks.mjs';
import { entrySizeErrors } from './pack-entry-size.mjs';
import { rumourWeatherErrors } from './pack-format.mjs';
import { patchPathErrors } from './pack-option-gates.mjs';
import { gearRuleErrors } from './pack-gear-rules.mjs';
import { memberChangeErrors } from './pack-patch-lists.mjs';
import { procedureErrors } from './pack-procedure.mjs';
import { rollsErrors } from './pack-rolls.mjs';
import { ruleTextErrors } from './pack-rule-text.mjs';
import { tableRowErrors } from './pack-stack.mjs';
import { shopPlaceErrors } from './pack-town.mjs';
import { groupReplacesErrors, replacesErrors } from '../src/modules/library/replaces.ts';

// Shapes the app can't read: a procedure on a place or the rules set (pf-14) and rule text (pf-18). Errors, so the
// exit code is 1.
// A patch path that can never be followed (pf-19: a forbidden or empty step) is an error too.
// So is a rules set's `rolls` with a die the app can't draw or a pass it doesn't know (pf-20).
// A weather table that is a table of rumours (dec-12 E follow-up): a player rolling the weather would read rumours.
// An ability's `roll` that isn't a skill's shape (plf-6): the app passes it over, so its row would show no chance.
// A class's, a race's or a trait's `bonuses` the app would pass over, or a number said in the older form too (#2597).
// Their `attacks`, a class's or race's `handsAllowed` and a rules set's `disallowedGear`, in a shape the app passes over (#2601, #2651, #2643).
// A shop naming no location of its pack (tsn-5): the app can't find it, nor its map number.
// An entry's `replaces` that would make a rename ambiguous (F4, story 19): an old id still present, its own id, an id
// two entries claim. A group's `replaces` the same (07 groups[].replaces).
// A table whose rows the app can't all show (T9), by pack and table id; a place's unknown `exploration` (SB1) or `outdoors` (#2438).
export const packFormatErrors = (name, file, entries) => [
  ...procedureErrors(file),
  ...ruleTextErrors(file),
  ...patchPathErrors(file),
  ...memberChangeErrors(file),
  ...rollsErrors(file),
  ...rumourWeatherErrors(file),
  ...abilityRollErrors(file),
  ...bonusErrors(file),
  ...bodyAttackErrors(file),
  ...gearRuleErrors(file),
  ...shopPlaceErrors(file),
  ...betweenAdventuresFindings(file).errors,
  ...classMarkErrors(entries, file),
  ...replacesErrors(entries),
  ...groupReplacesErrors(file?.groups),
  ...tableRowErrors(name, file),
  ...explorationErrors(file),
  ...outdoorsErrors(file),
  ...entrySizeErrors(entries),
];
