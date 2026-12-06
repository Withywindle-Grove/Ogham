// The pack checker's notes on a class ability's `cap` (pp-17, ticket #631; docs/specs/player-pack-loop.md; 07 a class
// ability's `cap`, ZS-F13): `cap: { count | byLevel: [{ level, count }], conditions: [condition ids] }`, how many of those
// conditions a caster may have running at once. Noted: a `cap` that isn't an object, one with neither `count` nor
// `byLevel`, a count below 1 (or not a whole number, in `count` or a `byLevel` row), one naming no condition, and a
// condition no checked pack has. Checked alone, a file is only noted for a missing condition when it has conditions of
// its own (an overlay's may come from its base); checked together (`together`), across every file given.
// Warnings only. Used by scripts/pack-format.mjs and scripts/check-pack.mjs; tested in scripts/pack-ability-caps.test.mjs.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const entriesOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => text(entry.id) || text(entry.name) || '(no id)';
const countOk = (value) => Number.isInteger(value) && value >= 1;

/** Each class ability with a `cap`, with where it sits. */
function capsIn(file) {
  return entriesOf(file, 'classes').flatMap((klass) =>
    (Array.isArray(klass.abilities) ? klass.abilities : []).flatMap((ability, i) =>
      isObject(ability) && 'cap' in ability ? [{ at: `classes: "${label(klass)}": abilities[${i}] "${text(ability.name) || '(no name)'}": cap`, cap: ability.cap }] : [],
    ),
  );
}

/** The shape notes of one `cap`: what the app can't count. */
function shapeNotes(at, cap) {
  if (!isObject(cap)) return [`${at} should be { count | byLevel: [{ level, count }], conditions: [condition ids] } (pp-17).`];
  const notes = [];
  const hasCount = cap.count !== undefined;
  const hasRows = Array.isArray(cap.byLevel);
  if (!hasCount && !hasRows) notes.push(`${at} has neither count nor byLevel, so it caps nothing (pp-17).`);
  if (hasCount && !countOk(cap.count)) notes.push(`${at}.count should be a whole number of 1 or more (pp-17).`);
  if (hasRows) {
    cap.byLevel.forEach((row, i) => {
      if (!isObject(row) || !countOk(row.count)) notes.push(`${at}.byLevel[${i}].count should be a whole number of 1 or more (pp-17).`);
    });
  }
  const conditions = Array.isArray(cap.conditions) ? cap.conditions.map(text).filter(Boolean) : [];
  if (conditions.length === 0) notes.push(`${at} names no condition (conditions: [condition ids]), so it counts nothing (pp-17).`);
  return notes;
}

/** Notes on class abilities' caps. files: one file alone, or every file checked together. */
export function abilityCapNotes(files, together = false) {
  const conditions = new Set(files.flatMap((f) => entriesOf(f, 'conditions')).map(label));
  const notes = [];
  for (const file of files) {
    for (const { at, cap } of capsIn(file)) {
      notes.push(...shapeNotes(at, cap));
      if (!isObject(cap) || !Array.isArray(cap.conditions)) continue;
      if (!together && conditions.size === 0) continue;
      for (const id of cap.conditions.map(text).filter(Boolean)) {
        if (!conditions.has(id)) notes.push(`${at} names the condition "${id}", which isn't in ${together ? 'any of these packs' : 'this pack'} (pp-17).`);
      }
    }
  }
  return notes;
}
