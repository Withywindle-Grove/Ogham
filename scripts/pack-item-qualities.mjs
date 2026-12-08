// The pack checker's item qualities (FX2-8, #749; fx2-7, B18, B22; spec fixes-loop-2): a rules set's `itemQualities`,
// `[{ "name": "Blunt", "text": "Strikes without an edge." }]`, gives each quality its words, which the item's pop-up
// writes out in full. The app matches a name without regard to case, and a quality whose first word is followed by
// figures ("Missile (40/80/160)") by that word; a quality no rules set names shows its name alone. So:
// - a note for an `itemQualities` that isn't a list, or an entry of it that isn't `{ name, text }` in words;
// - a note, once a quality, for an item's quality (its `qualities`, its weapon's and its armour's, its `weaponTags`, and
//   "Two-handed" for `hands: 2`, as the app reads them) that no `itemQualities` entry in the file names, with the items
//   that carry it.
// Notes only; nothing blocks an import. Used by scripts/pack-format.mjs; tested in scripts/pack-item-qualities.test.mjs.
// Every name in the tests is made up.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const words = (value) => (Array.isArray(value) ? value.filter(isText).map((v) => v.trim()) : []);

/** The name a quality is matched by: its first word when figures follow it ("Missile (40/80/160)" → "missile"), else all of it. */
export function qualityKey(quality) {
  const found = /^(\S+)\s+\(?\s*[−+-]?\d/.exec(quality);
  return (found ? found[1] : quality).toLowerCase();
}

/** An item's qualities as the app reads them (src/modules/library/itemFields.ts, qualitiesOf): "Two-handed" for `hands: 2`. */
function qualitiesOf(item) {
  const weapon = isObject(item.weapon) ? item.weapon : {};
  const armour = isObject(item.armour) ? item.armour : {};
  return [...words(item.qualities), ...words(weapon.qualities), ...words(armour.qualities), ...words(item.weaponTags), ...(item.hands === 2 ? ['Two-handed'] : [])];
}

/** The item qualities' words on each rules set, and the items' qualities no rules set names (FX2-8). */
export function itemQualityNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  const named = new Set();
  for (const rules of entriesOf(file, 'rulesSets')) {
    const list = rules.itemQualities;
    if (list === undefined) continue;
    const where = `rulesSets: "${label(rules)}" itemQualities`;
    if (!Array.isArray(list)) {
      notes.push(`${where} should be a list of { "name", "text" }; the app reads none of it.`);
      continue;
    }
    list.forEach((entry, n) => {
      if (isObject(entry) && isText(entry.name) && isText(entry.text)) named.add(entry.name.trim().toLowerCase());
      else notes.push(`${where}[${n}] should be { "name", "text" }, each in words; the app reads none of that entry.`);
    });
  }
  const unnamed = new Map();
  for (const item of entriesOf(file, 'items')) {
    for (const quality of new Set(qualitiesOf(item))) {
      if (named.has(quality.toLowerCase()) || named.has(qualityKey(quality))) continue;
      const key = qualityKey(quality);
      const seen = unnamed.get(key) ?? { quality, items: [] };
      if (!seen.items.includes(label(item))) seen.items.push(label(item));
      unnamed.set(key, seen);
    }
  }
  for (const { quality, items } of unnamed.values()) {
    const on = items.length === 1 ? `on "${items[0]}"` : `on "${items[0]}" and ${items.length - 1} more`;
    notes.push(`Item quality "${quality}" (${on}) has no words in any rules set's itemQualities; the item's pop-up shows its name alone.`);
  }
  return notes;
}
