// The pack checker's notes on what a place's rule does to whoever it catches (`hits` on a rule; #1912, G-322; 07, "What
// a place's rule does"), read with the app's own reader (src/modules/expedition/ruleHitField.ts): a `hits` that is no
// object, each part the app can't read, a key it doesn't know, and a `condition` the packs do not have. Notes only:
// nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-rule-hits.test.mjs.
import { HIT_PARTS, readRuleHits, readsAsHitPart } from '../src/modules/expedition/ruleHitField.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');

/** What the app does without a part it can't read. */
const WITHOUT = {
  ask: 'should be words; the title is the rule’s name',
  done: 'should be words; the button says the condition, or that they are hit',
  condition: 'should be the id of a condition; none is put on',
  damage: 'should be true or false; no hit points are asked for',
};

/** Every rule of a place with a `hits`, as [where, hits]. */
const hitsIn = (file) =>
  listOf(file?.locations)
    .filter(isObject)
    .flatMap((place) => listOf(place.rules).flatMap((rule) => (isObject(rule) && rule.hits !== undefined && rule.hits !== null ? [[`locations: "${label(place)}": rule "${label(rule)}": hits`, rule.hits]] : [])));

/** The conditions a character can have, by their ids and the ids they had before. */
const conditionIds = (file) =>
  listOf(file?.conditions)
    .filter((c) => isObject(c) && isText(c.id) && c.appliesTo !== 'item')
    .flatMap((c) => [c.id.trim(), ...listOf(c.replaces).filter(isText).map((id) => id.trim())]);

const missing = (file, known, where, tail) =>
  hitsIn(file).flatMap(([at, hits]) => {
    const id = readRuleHits(hits)?.condition;
    return id && !known.has(id) ? [`${at}: condition names "${id}", which isn't a condition for characters in this ${where}${tail}; none is put on.`] : [];
  });

/** The notes on one file. `stacked`: a condition another pack may hold is the stack's check (ruleHitStackNotes). */
export function ruleHitNotes(file, { stacked = false } = {}) {
  const notes = hitsIn(file).flatMap(([at, hits]) => {
    if (!isObject(hits)) return [`${at} should be { ${HIT_PARTS.join('?, ')}? }; it is not read.`];
    const unread = HIT_PARTS.filter((part) => hits[part] !== undefined && hits[part] !== null && !readsAsHitPart(part, hits[part])).map((part) => `${at}: ${part} ${WITHOUT[part]}.`);
    const unknown = Object.keys(hits)
      .filter((key) => !HIT_PARTS.includes(key))
      .map((key) => `${at}: "${key}" isn't one of its parts (${HIT_PARTS.join(', ')}); it is not read.`);
    const read = readRuleHits(hits);
    if (!read) return unread.length + unknown.length > 0 ? [...unread, ...unknown] : [`${at} says nothing; leave it out.`];
    const idle = read.done && !read.condition && !read.damage ? [`${at}: done is not read without a condition or damage: the rule only logs who it caught, and the button says so.`] : [];
    return [...unread, ...unknown, ...idle];
  });
  const requires = listOf(file?.meta?.requires).length > 0;
  return stacked ? notes : [...notes, ...missing(file, new Set(conditionIds(file)), 'pack', requires ? ' (fine if a pack it requires has it)' : '')];
}

/** With `--stack`: each condition a rule names, against every pack of the stack. */
export function ruleHitStackNotes(files) {
  const known = new Set(files.flatMap(conditionIds));
  return files.flatMap((file) => missing(file, known, 'stack', '').map((note) => `${isText(file?.meta?.id) ? file.meta.id : '(no id)'}: ${note}`));
}
