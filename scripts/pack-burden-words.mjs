// The pack checker's burden words (FX2-5, #746; fx2-15, fx2-17; spec fixes-loop-2): a rules set's `encumbrance`
// section may give `heading` (the setting's word for the burden, "Load") and `levelNames` (a list of words, lowest level
// first, for the levels of the mode in play). The app has no words of its own for a level (fx2-17), so:
// - a warning for a rules set whose burden levels (`coin.tiers`, `slot.tiers`, also under a `byOption`) are unnamed and
//   that gives no `levelNames` of its own. A level is unnamed when it has no `label`, or its label holds its own
//   limit's figure ("Up to 400 coins"); the app then borrows names from another pack in the campaign, or shows the
//   level as built;
// - a note for a `levelNames` that isn't a list of words, or isn't as long as any list of the pack's own levels (the
//   app borrows names by place, so only a list as long as the levels is read);
// - a note for a `heading` that isn't words.
// Warnings and notes only; nothing blocks an import. Used by scripts/pack-format.mjs; tested in
// scripts/pack-burden-words.test.mjs. Every name in the tests is made up.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');

/** A level's limit as a figure its label may hold: "400" or "1,600". */
const figures = (max) => [String(max), max.toLocaleString('en')];

/** A level the app counts as unnamed: no label, or a label that holds its own limit (the same rule as the app's `isUnnamed`). */
export function unnamedLevel(tier, maxKey) {
  if (!isObject(tier)) return false;
  const max = tier[maxKey];
  if (!isText(tier.label)) return true;
  return Number.isInteger(max) && figures(max).some((f) => new RegExp(`(^|[^0-9,])${f}([^0-9,]|$)`).test(tier.label));
}

/** Every list of levels a section gives, with where it sits: its own coin and slot tiers, and those under its `byOption`. */
function levelLists(section, top) {
  const lists = [];
  const read = (part, at) => {
    if (!isObject(part)) return;
    for (const [mode, maxKey] of [
      ['coin', 'max'],
      ['slot', 'maxSlots'],
    ]) {
      if (isObject(part[mode]) && Array.isArray(part[mode].tiers)) lists.push({ at: `${at}${mode}.tiers`, tiers: part[mode].tiers.filter(isObject), maxKey });
    }
  };
  read(section, '');
  if (isObject(section.byOption)) for (const [key, part] of Object.entries(section.byOption)) read(part, `byOption "${key}" `);
  if (isObject(top)) for (const [key, part] of Object.entries(top)) if (isObject(part) && isObject(part.encumbrance)) read(part.encumbrance, `byOption "${key}" `);
  return lists;
}

/** The burden's heading and level names on each rules set (FX2-5). */
export function burdenWordNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  for (const rules of entriesOf(file, 'rulesSets')) {
    const section = isObject(rules.encumbrance) ? rules.encumbrance : {};
    const where = `rulesSets: "${label(rules)}" encumbrance`;
    const lists = levelLists(section, rules.byOption);
    if (section.heading !== undefined && !isText(section.heading)) notes.push(`${where}.heading should be words (the setting's word for the burden, "Load"); the app shows "Encumbrance".`);
    const names = section.levelNames;
    if (names !== undefined) {
      if (!Array.isArray(names) || names.length === 0 || !names.every(isText)) notes.push(`${where}.levelNames should be a list of words, lowest level first; the app reads none of it.`);
      else if (lists.length > 0 && !lists.some((l) => l.tiers.length === names.length))
        notes.push(`${where}.levelNames has ${names.length} names, but the pack's levels number ${[...new Set(lists.map((l) => l.tiers.length))].join(' or ')}; the app uses names only where the list is as long as the levels.`);
    }
    if (names !== undefined) continue;
    for (const list of lists) {
      const unnamed = list.tiers.filter((t) => unnamedLevel(t, list.maxKey)).length;
      if (unnamed > 0)
        notes.push(
          `${where}: ${unnamed} of the ${list.tiers.length} levels in ${list.at} have no name (no label, or a label that only says its limit), and the rules set gives no levelNames; the app borrows names from another pack, else shows the level as built. Give each level a label, or add encumbrance.levelNames.`,
        );
    }
  }
  return notes;
}
