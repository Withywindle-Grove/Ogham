// The pack checker's notes on two shapes ruled at sitting A of the player-pack loop (2026-12-05,
// docs/design/rulings/player-pack-loop-a-2026-12-05.md):
// - a weapon rule's `bars: { classCategories?, classes?, races? }` (pp-11, ⚑ 1): a bars that isn't that shape, and a
//   class category no class carries (as weaponProficiencyCategory), a class id or a kindred id no checked pack has: the
//   bar would keep nobody from the weapon;
// - an `armourAllowed` under a class's `byOption`, or a patch on classes (pp-12, ⚑ 2), that drops a type or the shields
//   the class's own armourAllowed had: byOption and a set replace the list whole, so a typo narrows it.
// Name checks read every file given (`files`): checked alone, a file checks against itself, and only for a kind it has;
// with several, check-pack.mjs prints them once, among the Library notes (as exceptClassNotes). Notes only.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const BAR_LISTS = [
  ['classCategories', 'class categories'],
  ['classes', 'class ids'],
  ['races', 'kindred ids'],
];

/** Each rules set's weapon rule with a `bars`, where it is. */
function barsIn(file) {
  return entriesOf(file, 'rulesSets').flatMap((rules) =>
    (Array.isArray(rules.weaponRules) ? rules.weaponRules : []).flatMap((rule, i) =>
      isObject(rule) && rule.bars !== undefined ? [{ at: `rulesSets: "${label(rules)}", weaponRules ${i + 1}${isText(rule.category) ? ` ("${rule.category}")` : ''}`, bars: rule.bars }] : [],
    ),
  );
}

/** A `bars` the app can't read: not `{ classCategories?, classes?, races? }`, or a part not a list of words. One file. */
export function weaponBarShapeNotes(file) {
  const notes = [];
  for (const { at, bars } of barsIn(file)) {
    if (!isObject(bars)) {
      notes.push(`${at}: bars should be { classCategories, classes, races }, each a list; the app bars no one.`);
      continue;
    }
    for (const [key, words] of BAR_LISTS) {
      if (bars[key] !== undefined && (!Array.isArray(bars[key]) || !bars[key].every(isText))) notes.push(`${at}: bars.${key} should be a list of ${words}; the app reads only its words.`);
    }
  }
  return notes;
}

/**
 * A bar naming a class category no class of `files` carries, a class or a kindred none of `files` has. A kind none of
 * `files` holds isn't checked (an overlay checked alone names its base's).
 */
export function weaponBarNameNotes(files) {
  const classes = files.flatMap((f) => entriesOf(f, 'classes'));
  const races = files.flatMap((f) => entriesOf(f, 'races'));
  const known = {
    classCategories: new Set(classes.filter((c) => isText(c.weaponProficiencyCategory)).map((c) => c.weaponProficiencyCategory.trim())),
    classes: new Set(classes.filter((c) => isText(c.id)).map((c) => c.id.trim())),
    races: new Set(races.filter((r) => isText(r.id)).map((r) => r.id.trim())),
  };
  const what = { classCategories: 'a class category no class here carries as weaponProficiencyCategory', classes: "a class that isn't here", races: "a kindred that isn't here" };
  const notes = [];
  for (const file of files) {
    for (const { at, bars } of barsIn(file)) {
      if (!isObject(bars)) continue;
      for (const [key] of BAR_LISTS) {
        if ((key === 'races' ? races : classes).length === 0 || !Array.isArray(bars[key])) continue;
        for (const name of bars[key].filter(isText)) {
          if (!known[key].has(name.trim())) notes.push(`${at}: bars.${key} names "${name}", ${what[key]}; it bars no one.`);
        }
      }
    }
  }
  return notes;
}

const typesOf = (allowed) => (allowed.types === 'any' ? 'any' : Array.isArray(allowed.types) ? allowed.types.filter(isText) : []);
/** How far shields reach: true (any), a material ("wood", "metal"), or none. */
const shieldsOf = (allowed) => (allowed.shields === true ? 'any' : allowed.shields === 'wood' || allowed.shields === 'metal' ? allowed.shields : null);

/** What an armourAllowed drops that the base had: its types, then "the shields". */
function dropped(base, now) {
  const out = [];
  const was = typesOf(base);
  const is = typesOf(now);
  if (is !== 'any') {
    if (was === 'any') out.push('"any" type');
    else out.push(...was.filter((t) => !is.includes(t)).map((t) => `"${t}"`));
  }
  const wasShields = shieldsOf(base);
  const isShields = shieldsOf(now);
  if (wasShields && isShields !== 'any' && isShields !== wasShields) out.push('the shields');
  return out;
}

const dropWords = (drops) => (drops.length === 1 ? drops[0] : `${drops.slice(0, -1).join(', ')} and ${drops.at(-1)}`);

/** The classes a patch's match finds among `classes`: by its ids, else by its category, else every class. */
function matched(patch, classes) {
  const match = isObject(patch.match) ? patch.match : {};
  if (match.kind !== 'class') return [];
  if (Array.isArray(match.ids)) return classes.filter((c) => match.ids.includes(c.id));
  if (isText(match.category)) return classes.filter((c) => c.category === match.category);
  return classes;
}

/**
 * An `armourAllowed` under a class's `byOption`, or a patch on classes, that drops a type or the shields the class's
 * own armourAllowed had (pp-12): a whole armourAllowed set, a set of its `types` or `shields`, or a remove from its types.
 */
export function armourNarrowNotes(files) {
  const classes = files.flatMap((f) => entriesOf(f, 'classes'));
  const notes = [];
  const say = (at, drops, how) => {
    if (drops.length > 0) notes.push(`${at}: armourAllowed drops ${dropWords(drops)}, which the class's own allows; ${how}.`);
  };
  for (const cls of classes) {
    if (!isObject(cls.armourAllowed) || !isObject(cls.byOption)) continue;
    for (const [key, over] of Object.entries(cls.byOption)) {
      if (isObject(over) && isObject(over.armourAllowed)) say(`classes: "${label(cls)}", byOption "${key}"`, dropped(cls.armourAllowed, over.armourAllowed), "byOption replaces it whole, so write the class's own too");
    }
  }
  for (const file of files) {
    entriesOf(file, 'patches').forEach((patch, i) => {
      if (!isObject(patch.change)) return;
      for (const cls of matched(patch, classes).filter((c) => isObject(c.armourAllowed))) {
        const at = `patches ${i + 1} (${label(patch)}) on classes: "${label(cls)}"`;
        const base = cls.armourAllowed;
        for (const [path, value] of Object.entries(patch.change)) {
          if (path === 'armourAllowed' && isObject(value)) say(at, dropped(base, value), "a set replaces it whole, so write the class's own too");
          else if (path === 'armourAllowed.types' && isObject(value) && 'remove' in value) say(at, dropped(base, { ...base, types: typesOf(base) === 'any' ? [] : typesOf(base).filter((t) => ![value.remove].flat().includes(t)) }), 'check the patch means to take it away');
          else if (path === 'armourAllowed.types' && !(isObject(value) && 'append' in value)) say(at, dropped(base, { ...base, types: value }), "a set replaces it whole, so write the class's own too");
          else if (path === 'armourAllowed.shields') say(at, dropped(base, { ...base, shields: value }), "a set replaces it whole, so write the class's own too");
        }
      }
    });
  }
  return notes;
}

/** This file's own notes: the shapes, and the names and narrowings against itself alone. */
export function weaponBarAndArmourNotes(file) {
  return [...weaponBarShapeNotes(file), ...weaponBarNameNotes([file]), ...armourNarrowNotes([file])];
}

/** The notes only several files together answer, printed among the Library notes (check-pack.mjs). */
export function weaponBarAndArmourLibraryNotes(files) {
  return [...weaponBarNameNotes(files), ...armourNarrowNotes(files)];
}
