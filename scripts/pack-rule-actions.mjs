// npm run pack:check on a rule's actions (G-315; #1744; docs/07 "A rule's actions"): notes only, never errors. The
// field's own shape is read by the app's reader (src/modules/library/ruleActions.ts), so what the app leaves out is
// named here in the same words. Beside it, what one file can tell:
//   - an `icon` the app draws nothing for;
//   - a `skill` that no rules set's skill and no class of the pack has. A pack that requires another may name that
//     one's skill, so nothing is said there;
//   - a `fill.ability` whose score or column is not in the pack's own ability modifier table, where it has one.
// Tested in scripts/pack-rule-actions.test.mjs with invented packs.
import { ICONS } from '../src/modules/expedition/modes.ts';
import { symbolNameOf } from '../src/modules/expedition/statusLook.ts';
import { abilityColumnOf, readRuleActions } from '../src/modules/library/ruleActions.ts';
import { isSetIconName } from '../src/ui/iconSet.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const draws = (icon) => ICONS.includes(icon) || isSetIconName(icon) || symbolNameOf(icon) !== null;
const named = (piece, i) => (isText(piece.title) ? `"${piece.title.trim()}"` : isText(piece.heading) ? `"${piece.heading.trim()}"` : isText(piece.id) ? `"${piece.id.trim()}"` : `#${i + 1}`);

/** Every skill a character can have from this pack: the rules sets' ids and the classes' codes. */
function skillsOfPack(file) {
  const ofClass = listOf(file.classes).flatMap(({ skills }) => (isObject(skills) ? [...Object.keys(isObject(skills.names) ? skills.names : {}), ...listOf(skills.byLevel).flatMap((row) => Object.keys(row).filter((key) => key !== 'level'))] : []));
  return new Set([...listOf(file.rulesSets).flatMap((rules) => listOf(rules.skills).map((skill) => skill.id)), ...ofClass]);
}

/** What the pack's own ability modifier tables lack of a `fill.ability`, or null (a pack with no table says nothing). */
function missingColumn(tables, ability) {
  if (!ability || tables.length === 0) return null;
  const rows = tables.flatMap((table) => listOf(table[ability.from]));
  if (rows.length === 0) return `fill.ability names the score "${ability.from}", which has no row in abilityModifiers`;
  return rows.some((row) => row[ability.column] !== undefined) ? null : `fill.ability names the column "${ability.column}", which no row of "${ability.from}" has`;
}

export function ruleActionNotes(file) {
  if (!isObject(file)) return [];
  const required = isObject(file.meta) && Array.isArray(file.meta.requires) && file.meta.requires.length > 0;
  const skills = skillsOfPack(file);
  const tables = listOf(file.rulesSets).flatMap((rules) => (isObject(rules.abilityModifiers) ? [rules.abilityModifiers] : []));
  const panels = [...listOf(file.rulesSets).flatMap((rules) => listOf(rules.gmReference)), ...listOf(file.gmReference)];
  return panels.flatMap((panel, p) => {
    const of = `gmReference, panel ${named(panel, p)}`;
    const pieces = [[of, panel], ...listOf(panel.entries).map((entry, e) => [`${of}, entry ${named(entry, e)}`, entry])];
    return pieces.flatMap(([where, piece]) => {
      const { actions, notes } = readRuleActions(piece.actions);
      const more = actions.flatMap(({ name, icon, skill, own }) => {
        const said = [
          icon !== null && !draws(icon) ? `has the icon "${icon}", which the app doesn't draw; it shows none` : null,
          skill !== null && !required && !skills.has(skill) ? `names the skill "${skill}", which no rules set and no class here has; nobody has a figure for it` : null,
          own && missingColumn(tables, abilityColumnOf(own)),
        ];
        return said.filter(Boolean).map((words) => `action "${name}" ${words}.`);
      });
      return [...notes, ...more].map((note) => `${where}: ${note}`);
    });
  });
}
