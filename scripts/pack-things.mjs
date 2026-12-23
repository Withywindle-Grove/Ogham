// The pack checker's fields of the Pack tab (PKT3 of docs/specs/pack-tab.md, #1868; docs/07 "Encumbrance", "conditions",
// "Damaged items" and "Materials"). Warnings only: a pack with one still imports, and the app leaves the bad part out.
// - `encumbrance`, also under a `byOption`: `coin.unit` and `slot.unit` that aren't { one, many } in words, a
//   `slot.coinsPerSlot` that isn't a whole number of 1 or more, a `scoreLimit` of another shape or with two rows of one `min`;
// - a condition for things (`appliesTo: "item"`): `endsWith`, `effects` or `stopsWorking` of another shape; and any of
//   these fields, or `next`, on a condition that is not for things, where nothing reads them;
// - `materials` on a rules set (G-51), which a condition for things replaces, and `encumbrance.mode: "items"` (G-67), which is not built;
// - `thingReferenceNotes`: a `scoreLimit` with an ability no rules set names, a supplement's `table` when no pack given with
//   it names an ability for one, and a `next` that names no condition for
//   things. With several files it looks in all of them (check-pack.mjs prints those among the Library notes).
// A coin's `metal` is checked with the coin's names (scripts/pack-ruled-fields.mjs).
import { isForThings } from '../src/modules/inventory/thingConditions.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isWhole = (value) => Number.isInteger(value);
const entriesOf = (file, part) => (Array.isArray(file?.[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');

const requiresPack = (file) => Array.isArray(file?.meta?.requires) && file.meta.requires.length > 0;

const THING_FIELDS = ['endsWith', 'next', 'effects', 'stopsWorking'];
const NUMBER_EFFECTS = ['attack', 'damage', 'ac'];
const EFFECTS = [...NUMBER_EFFECTS, 'halfDamage', 'minDamage'];

/**
 * Every `encumbrance` a file's rules sets give, with where it stands. `whole` is false for one that may give a few keys only:
 * a byOption's part, and a pack's that sits on one it requires.
 */
function encumbrancesOf(file) {
  return entriesOf(file, 'rulesSets').flatMap((rules) => {
    const where = `rulesSets: "${label(rules)}": encumbrance`;
    const own = isObject(rules.encumbrance) ? rules.encumbrance : {};
    const parts = (byOption, pick) => (isObject(byOption) ? Object.entries(byOption).map(([key, part]) => ({ at: `${where}, byOption "${key}"`, section: pick(part), whole: false })) : []);
    return [{ at: where, section: own, whole: !requiresPack(file) }, ...parts(own.byOption, (part) => part), ...parts(rules.byOption, (part) => (isObject(part) ? part.encumbrance : null))].filter((e) => isObject(e.section));
  });
}

function scoreLimitNotes(at, limit, whole) {
  if (limit === undefined) return [];
  if (!isObject(limit)) return [`${at}: scoreLimit should be { "ability", "table": [{ "min": 16, "add": 50 }] }; the app reads none. To switch the rule off, write "table": [].`];
  const notes = [];
  // An empty table is the way to switch the rule off (07), and needs no ability.
  const off = Array.isArray(limit.table) && limit.table.length === 0;
  if ((limit.ability !== undefined || (whole && !off)) && !isText(limit.ability)) notes.push(`${at}: scoreLimit.ability should be the key of an ability; the app reads no scoreLimit.`);
  if (!whole && limit.table === undefined) return notes;
  const rows = Array.isArray(limit.table) ? limit.table : [];
  if (!Array.isArray(limit.table) || !rows.every((r) => isObject(r) && isWhole(r.min) && isWhole(r.add))) notes.push(`${at}: scoreLimit.table should be a list like [{ "min": 16, "add": 50 }], in whole numbers (add may be below 0); the app leaves any other row out.`);
  const mins = rows.filter(isObject).map((r) => r.min).filter(isWhole);
  for (const min of new Set(mins.filter((m, i) => mins.indexOf(m) !== i))) notes.push(`${at}: scoreLimit.table has two rows with min ${min}; the app reads the first.`);
  return notes;
}

function encumbranceNotes(file) {
  return encumbrancesOf(file).flatMap(({ at, section, whole }) => {
    const notes = section.mode === 'items' ? [`${at}: mode "items" (things counted in place of weight) is not built; the app reads no mode from it. Write "none", "armour", "coin" or "slot".`] : [];
    for (const mode of ['coin', 'slot']) {
      const unit = isObject(section[mode]) ? section[mode].unit : undefined;
      if (unit !== undefined && !(isObject(unit) && isText(unit.one) && isText(unit.many))) notes.push(`${at}: ${mode}.unit should be { "one", "many" } in words; the app says "${mode}s".`);
    }
    const perSlot = isObject(section.slot) ? section.slot.coinsPerSlot : undefined;
    if (perSlot !== undefined && !(isWhole(perSlot) && perSlot >= 1)) notes.push(`${at}: slot.coinsPerSlot should be a whole number of 1 or more; without one coin takes no slot.`);
    return [...notes, ...scoreLimitNotes(at, section.scoreLimit, whole)];
  });
}

function effectsNotes(at, effects) {
  if (!isObject(effects)) return [`${at}: effects should be an object of ${EFFECTS.join(', ')}; the app reads none.`];
  const notes = Object.keys(effects).filter((key) => !EFFECTS.includes(key)).map((key) => `${at}: effects.${key} isn't one of ${EFFECTS.join(', ')}; nothing reads it.`);
  for (const key of NUMBER_EFFECTS.filter((k) => effects[k] !== undefined && !isWhole(effects[k]))) notes.push(`${at}: effects.${key} should be a whole number (1, -2); the app leaves it out.`);
  if (effects.halfDamage !== undefined && typeof effects.halfDamage !== 'boolean') notes.push(`${at}: effects.halfDamage should be true or false; the app reads only true.`);
  if (effects.minDamage !== undefined && !(isWhole(effects.minDamage) && effects.minDamage >= 0)) notes.push(`${at}: effects.minDamage should be a whole number from 0; the app leaves it out.`);
  return notes;
}

function conditionNotes(file) {
  return entriesOf(file, 'conditions').flatMap((condition) => {
    const at = `conditions: "${label(condition)}"`;
    const given = THING_FIELDS.filter((key) => condition[key] !== undefined);
    if (!isForThings(condition)) return given.length > 0 ? [`${at} has ${given.join(', ')} but is not for things; nothing reads that without "appliesTo": "item".`] : [];
    const notes = [];
    if (condition.endsWith !== undefined && !isText(condition.endsWith)) notes.push(`${at}: endsWith should be words (its button); the app says "Repaired".`);
    if (condition.stopsWorking !== undefined && typeof condition.stopsWorking !== 'boolean') notes.push(`${at}: stopsWorking should be true or false; the app reads only true.`);
    return condition.effects === undefined ? notes : [...notes, ...effectsNotes(at, condition.effects)];
  });
}

const materialNotes = (file) =>
  entriesOf(file, 'rulesSets')
    .filter((rules) => rules.materials !== undefined)
    .map((rules) => `rulesSets: "${label(rules)}": the app reads nothing from materials; a condition for things ("appliesTo": "item", with its effects and "endsWith": "Remove") replaces each one.`);

const warning = (text) => `Warning: ${text}`;

/** The shapes of one file. */
export function thingNotes(file) {
  if (!isObject(file)) return [];
  return [...encumbranceNotes(file), ...conditionNotes(file), ...materialNotes(file)].map(warning);
}

/** The names that lead nowhere. files: one file alone, or every file checked together. */
export function thingReferenceNotes(files, together = false) {
  const abilities = new Set(files.flatMap((f) => entriesOf(f, 'rulesSets')).flatMap((r) => (Array.isArray(r.abilities) ? r.abilities.map((a) => (isObject(a) ? a.key : a)).filter(isText) : [])));
  const limits = files.flatMap(encumbrancesOf).map(({ section }) => section.scoreLimit).filter(isObject);
  const noAbility = together && !limits.some((limit) => isText(limit.ability));
  const forThings = new Set(files.flatMap((f) => entriesOf(f, 'conditions')).filter(isForThings).map(label));
  return files.flatMap((file) => {
    const lenient = !together && requiresPack(file);
    const place = together ? 'any of these packs' : `this pack${lenient ? ' (fine if a pack it requires has it: check them together)' : ''}`;
    return [
      ...encumbrancesOf(file)
        .filter(({ section }) => isText(section.scoreLimit?.ability) && !abilities.has(section.scoreLimit.ability.trim()))
        .map(({ at, section }) => `${at}: scoreLimit names the ability "${section.scoreLimit.ability}", which isn't in the abilities of ${place}.`),
      // A pack that requires none is told by its own shape note (scoreLimitNotes).
      ...encumbrancesOf(file)
        .filter(({ section }) => noAbility && requiresPack(file) && Array.isArray(section.scoreLimit?.table) && section.scoreLimit.table.length > 0)
        .map(({ at }) => `${at}: scoreLimit has a table, but no scoreLimit in ${place} names an ability; the app reads none.`),
      ...entriesOf(file, 'conditions')
        .filter((c) => isForThings(c) && c.next !== undefined && !(isText(c.next) && forThings.has(c.next.trim())))
        .map((c) => `conditions: "${label(c)}": next ${JSON.stringify(c.next)} names no condition for things in ${place}.`),
    ].map(warning);
  });
}
