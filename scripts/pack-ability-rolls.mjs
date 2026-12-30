// The pack checker's rules for an ability's `roll` (ruled 2026-11-29, plf-5 to plf-7,
// docs/design/rulings/player-feedback-2026-11-29.md; G-236): `roll: { die, target, rollMode?, when? }` on the abilities of
// classes, races and trait-list entries, read as the app reads it (src/modules/library/abilityRoll.ts).
//   errors    a `roll` that isn't that shape: a die other than "d6" or "%", a target that isn't a whole number from 1
//             to the die's faces (100 for "%"), an unknown rollMode, a `when` with no words (#2555; each names the entry and the ability)
//   notes     (1) an ability whose `note` or `blurb` names a chance ("N-in-6", "N %", "N+ on dN") and has no `roll`:
//             the audit (plf-6); (2) one whose words name a chance its `roll` doesn't give (plf-7); (3) a class skill an
//             everyone's skill names in `fill.best` whose value can't be compared, so both rows show (plf-2)
// "Roll", "chance" or "save" alone raise no note, nor does a bonus written as a percentage ("+10 %"). A note never
// fails a pack. Optional and additive: an ability without `roll` is fine.
//
// Used by scripts/check-pack.mjs (errors) and scripts/pack-format.mjs (notes); tested in
// scripts/pack-ability-rolls.test.mjs.
import { abilityRollChance, abilityRollOf, abilityRollProblems, facesOf } from '../src/modules/library/abilityRoll.ts';
import { traitNoteWords } from '../src/modules/library/ruleText.ts';
import { classSkillScale, compareChance, onScale, successChance } from '../src/modules/library/skillChance.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry, i) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : `#${i + 1}`);
const listOf = (file, key) => (isObject(file) && Array.isArray(file[key]) ? file[key].filter(isObject) : []);
const joined = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Every ability the format lets carry a roll: a class's, a race's and a trait-list entry's, each with where it sits. */
function abilitiesOf(file) {
  const out = [];
  const add = (where, abilities) => {
    (Array.isArray(abilities) ? abilities : []).forEach((a, i) => {
      if (isObject(a)) out.push({ where: `${where}: abilities ${isText(a.name) ? `"${a.name.trim()}"` : `#${i + 1}`}`, ability: a });
    });
  };
  listOf(file, 'classes').forEach((c, i) => add(`classes: "${label(c, i)}"`, c.abilities));
  listOf(file, 'races').forEach((r, i) => add(`races: "${label(r, i)}"`, r.abilities));
  listOf(file, 'traitLists').forEach((list, i) => {
    (Array.isArray(list.entries) ? list.entries.filter(isObject) : []).forEach((entry, j) => add(`traitLists: "${label(list, i)}", "${label(entry, j)}"`, entry.abilities));
  });
  return out;
}

/**
 * The chances an ability's words name, in reading order, each with the words as written: "2-in-6" (or "2 in 6"),
 * "35 %" (not after a sign: "+10 %" is a bonus), "5+ on d6" (or "on a d6"). Only these: "roll", "chance" or "save" alone
 * name none.
 */
function chancesNamed(words) {
  const text = words.replace(/[‐‑–—]/g, '-').replace(/ /g, ' ');
  const found = [];
  for (const m of text.matchAll(/(?<![\d.])(\d+)(?:\s*-\s*|\s+)in(?:\s*-\s*|\s+)(\d+)(?!\.?\d)/gi)) {
    const [hits, sides] = [Number(m[1]), Number(m[2])];
    if (sides >= 2 && hits >= 1 && hits <= sides) found.push({ at: m.index, said: m[0], chance: { hits, sides } });
  }
  for (const m of text.matchAll(/(?<![\d.+\-−±]\s?)(?<![\d.])(\d+)\s?%/g)) {
    const hits = Number(m[1]);
    if (hits >= 1 && hits <= 100) found.push({ at: m.index, said: m[0], chance: { hits, sides: 100 } });
  }
  for (const m of text.matchAll(/(?<![\d.])(\d+)\+\s?on\s(?:an?\s)?d(\d+)(?!\d)/gi)) {
    const [target, sides] = [Number(m[1]), Number(m[2])];
    if (sides >= 2 && target >= 1 && target <= sides) found.push({ at: m.index, said: m[0], chance: { hits: sides - target + 1, sides } });
  }
  return found.sort((a, b) => a.at - b.at);
}

/** A roll as the checker says it: "2-in-6", "35 %", "5+ on d6". */
const rollWords = (roll) => {
  if (roll.rollMode === 'equal-or-over') return `${roll.target}+ on d${facesOf(roll.die)}`;
  return facesOf(roll.die) === 100 ? `${roll.target} %` : `${roll.target}-in-6`;
};

/** An ability's words: its `note` (plain or in blocks), `notes` and `blurb`. */
const wordsOf = (a) => [traitNoteWords(a.note), isText(a.notes) ? a.notes : '', isText(a.blurb) ? a.blurb : ''].filter(Boolean).join(' ');

/**
 * Note (3): each class skill an everyone's skill names in `fill.best` (ga-4) whose value at some level can't be read
 * as a chance on that skill's scale (bestFill, fills.ts), one note per class and skill, naming the levels.
 */
function uncomparedClassSkillNotes(file) {
  const notes = [];
  const classes = listOf(file, 'classes');
  listOf(file, 'rulesSets').forEach((rules, r) => {
    for (const skill of (Array.isArray(rules.skills) ? rules.skills : []).filter(isObject)) {
      const best = isObject(skill.fill) && Array.isArray(skill.fill.best) ? skill.fill.best : [];
      const codes = best.flatMap((b) => (isObject(b) && isText(b.classSkill) ? [b.classSkill.trim()] : []));
      const scale = { die: skill.die, rollMode: skill.rollMode };
      const skillName = isText(skill.name) ? skill.name.trim() : label(skill, 0);
      for (const code of codes) {
        classes.forEach((klass, c) => {
          const own = isObject(klass.skills) ? klass.skills : {};
          // The skill's own die where the class gives it one (`skills.dice`, F11), as the app reads it.
          const classScale = classSkillScale(own, code);
          const rows = (Array.isArray(own.byLevel) ? own.byLevel : []).filter((row) => isObject(row) && row[code] !== undefined && row[code] !== null);
          const odd = rows.filter((row) => {
            const chance = successChance(row[code], classScale);
            return !chance || onScale(chance, scale) === null;
          });
          if (odd.length === 0) return;
          const name = isObject(own.names) && isText(own.names[code]) ? ` (${own.names[code].trim()})` : '';
          const levels = odd.map((row) => String(row.level));
          notes.push(
            `classes: "${label(klass, c)}": skills "${code}"${name}, which rulesSets "${label(rules, r)}" skill "${label(skill, 0)}" (${skillName}) takes through fill.best: its value at ${levels.length === 1 ? 'level' : 'levels'} ${joined(levels)} (${odd.map((row) => JSON.stringify(row[code])).join(', ')}) can't be compared with ${skillName}'s chance, so both rows show there (plf-2).`,
          );
        });
      }
    }
  });
  return notes;
}

/** Every ability's roll checked, and the notes: `{ errors, notes }`. Never throws on odd input. */
function abilityRollCheck(file) {
  const errors = [];
  const notes = [];
  for (const { where, ability } of abilitiesOf(file)) {
    const named = chancesNamed(wordsOf(ability));
    if (ability.roll === undefined) {
      if (named.length > 0) notes.push(`${where}: its words name a chance ("${named[0].said}") and it has no roll, so its row shows none (07, classes' abilities: roll; a chance that grows by level stays in the words).`);
      continue;
    }
    const problems = abilityRollProblems(ability.roll);
    errors.push(...problems.map((p) => `${where}: roll: ${p}.`));
    const roll = abilityRollOf(ability.roll);
    if (!roll) continue;
    const other = named.find((n) => compareChance(n.chance, abilityRollChance(roll)) !== 0);
    if (other) notes.push(`${where}: its words name "${other.said}" and its roll gives ${rollWords(roll)}; make them agree (or leave a chance that grows by level in the words alone).`);
  }
  notes.push(...uncomparedClassSkillNotes(file));
  return { errors, notes };
}

/** The errors alone, for scripts/check-pack.mjs. */
export const abilityRollErrors = (file) => abilityRollCheck(file).errors;

/** The notes alone, for scripts/pack-format.mjs. */
export const abilityRollNotes = (file) => abilityRollCheck(file).notes;
