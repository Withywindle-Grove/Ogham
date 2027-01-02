// The pack checker's rules for two gear rules the app reads by the user:
//   `handsAllowed` on a class or race (docs/07, ZS-T7; #2651), read by src/modules/inventory/handsByUser.ts
//   `disallowedGear` on a rules set (docs/07; #2643), read by src/modules/inventory/disallowedGear.ts
// Errors: a shape the app passes over. Notes: an id or tag no item of the pack has, an option the pack lacks, and a class
// or race that opens its own limit by the same option, for then nothing is disallowed and no penalty counts.
//
// Used by scripts/pack-format-errors.mjs and scripts/pack-format.mjs; tested in scripts/pack-gear-rules.test.mjs.
import { handsRuleOf } from '../src/modules/inventory/handsByUser.ts';
import { specOptions } from '../src/modules/library/optionGate.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (file, key) => (isObject(file) && Array.isArray(file[key]) ? file[key].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
const usersOf = (file) => ['races', 'classes'].flatMap((kind) => listOf(file, kind).map((entry) => ({ where: `${kind}: "${label(entry)}"`, entry })));
const isPenalty = (value) => value === undefined || (Number.isInteger(value) && value < 0);
const needsAnother = (file) => isObject(file) && isObject(file.meta) && Array.isArray(file.meta.requires) && file.meta.requires.length > 0;

/** Lines for the two rules in a shape the app passes over. */
export function gearRuleErrors(file) {
  return [
    ...usersOf(file).flatMap(({ where, entry }) => {
      if (entry.handsAllowed === undefined) return [];
      if (!Array.isArray(entry.handsAllowed)) return [`${where}: handsAllowed should be a list; the app doesn't read it.`];
      return entry.handsAllowed.flatMap((rule, i) => (handsRuleOf(rule) ? [] : [`${where}: handsAllowed #${i + 1} should be { "items": [item ids or weapon tags], "hands": a whole number, 1 or more }. The app passes it over.`]));
    }),
    ...listOf(file, 'rulesSets').flatMap((rules) => {
      const rule = rules.disallowedGear;
      if (rule === undefined) return [];
      const where = `rulesSets: "${label(rules)}": disallowedGear`;
      if (!isObject(rule) || specOptions(rule.option).length === 0) return [`${where} should be { "option", "attack": -n, "armourClass": -n }; without its option the app never reads it.`];
      return ['attack', 'armourClass'].filter((key) => !isPenalty(rule[key])).map((key) => `${where}: ${key} ${JSON.stringify(rule[key])} should be a whole number below 0. The app counts nothing for it.`);
    }),
  ];
}

/** Notes on names the pack has nowhere (none in a pack that needs another), and on a limit the same option opens twice. */
export function gearRuleNotes(file) {
  const known = new Set(listOf(file, 'items').flatMap((i) => [i.id, ...(Array.isArray(i.weaponTags) ? i.weaponTags : [])]).filter(isText).map((name) => name.trim().toLowerCase()));
  const options = listOf(file, 'options').map((o) => o.id);
  const ruled = [...new Set(listOf(file, 'rulesSets').flatMap((rules) => (isObject(rules.disallowedGear) ? specOptions(rules.disallowedGear.option) : [])))];
  const missingNames = usersOf(file).flatMap(({ where, entry }) =>
    (Array.isArray(entry.handsAllowed) ? entry.handsAllowed : []).flatMap((rule, i) => {
      const missing = (handsRuleOf(rule)?.items ?? []).filter((name) => !known.has(name.toLowerCase()));
      return missing.length > 0 ? [`${where}: handsAllowed #${i + 1} names ${missing.map((m) => `"${m}"`).join(', ')}, no item or weapon tag of the pack.`] : [];
    }),
  );
  const missingOptions = ruled.filter((id) => !options.includes(id)).map((id) => `rulesSets: disallowedGear names the option "${id}", which the pack doesn't have, so it is never on.`);
  const openedTwice = usersOf(file).flatMap(({ where, entry }) =>
    Object.entries(isObject(entry.byOption) ? entry.byOption : {})
      .filter(([key, change]) => isObject(change) && (change.weaponsAllowed !== undefined || change.armourAllowed !== undefined) && specOptions(key).some((id) => ruled.includes(id)))
      .map(([key]) => `${where}: byOption "${key}" changes the limits by the option of disallowedGear: what it opens is allowed, so it takes no penalty. Leave the limits as they are; the option opens them.`),
  );
  return [...(needsAnother(file) ? [] : [...missingNames, ...missingOptions]), ...openedTwice];
}
