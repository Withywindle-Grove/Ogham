// pack:check on a condition's short word for a Save tile (pp-15, ⚑ 4 ruled A; docs/specs/player-pack-loop.md;
// design/rulings/player-pack-loop-a-2026-12-05.md): `short` beside `vs` on a `saveBonus` entry (a kindred's, a class's,
// a trait-list entry's), on a kindred's `saveBonusByCon` (one for its table: the part of a save its `saves` name in
// brackets) and on a rules set's `saveModifiers` entry (beside its `appliesWhen`). Only the tile's at-times line shows
// it ("10 vs rot"); it is heard, and every other place says it, in the whole words. Two notes:
//   - a `short` over 12 letters (spaces counted, as the tile draws them): it wraps again on an 80 px tile;
//   - two entries with one condition and different short words: the tile shows one line for the condition (ruling 6)
//     with the first short word, so the other is never seen.
// The condition is compared as the app's save working compares it: without a leading "vs", case ignored.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file?.[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
/** A condition without its leading "vs" ("Vs venom" → "venom"), as the save working reads it. */
const bare = (words) => words.replace(/^vs\.?\s+/i, '').trim();

/** The longest short word the tile keeps on one line (pp-15). */
export const SHORT_MAX_LETTERS = 12;

/** Every `short` in the file: where it is, the condition it stands for (null: none), and the word. */
function shortsOf(file) {
  const found = [];
  const fromSaveBonus = (where, field) => {
    for (const b of (Array.isArray(field) ? field : [field]).filter(isObject)) {
      if (!isText(b.short)) continue;
      const vs = [b.vs, b.against, b.when].find(isText);
      found.push({ where: `${where}: saveBonus`, condition: vs ? bare(vs) : null, short: b.short.trim() });
    }
  };
  for (const race of entriesOf(file, 'races')) {
    const where = `races: "${label(race)}"`;
    fromSaveBonus(where, race.saveBonus);
    const byCon = race.saveBonusByCon;
    if (isObject(byCon) && isText(byCon.short)) {
      const parts = (Array.isArray(byCon.saves) ? byCon.saves.filter(isText) : []).map((s) => /\(\s*([^()]*?)\s*\)\s*$/.exec(s)?.[1]).filter(isText);
      if (parts.length === 0) found.push({ where: `${where}: saveBonusByCon`, condition: null, short: byCon.short.trim() });
      for (const part of parts) found.push({ where: `${where}: saveBonusByCon`, condition: bare(part), short: byCon.short.trim() });
    }
  }
  for (const klass of entriesOf(file, 'classes')) fromSaveBonus(`classes: "${label(klass)}"`, klass.saveBonus);
  for (const list of entriesOf(file, 'traitLists')) {
    for (const entry of (Array.isArray(list.entries) ? list.entries : []).filter(isObject)) fromSaveBonus(`traitLists: "${label(list)}", "${label(entry)}"`, entry.saveBonus);
  }
  for (const rules of entriesOf(file, 'rulesSets')) {
    for (const m of (Array.isArray(rules.saveModifiers) ? rules.saveModifiers : []).filter(isObject)) {
      if (!isText(m.short)) continue;
      found.push({ where: `rulesSets: "${label(rules)}": saveModifiers "${label(m)}"`, condition: isText(m.appliesWhen) ? bare(m.appliesWhen) : null, short: m.short.trim() });
    }
  }
  return found;
}

/** The notes for one file: a short word over 12 letters, and one condition given two short words. */
export function saveShortNotes(file) {
  const notes = [];
  const shorts = shortsOf(file);
  // One note a place and word: a by-Constitution table's short word is said once, not once a save it names.
  const said = new Set();
  for (const s of shorts) {
    const letters = Array.from(s.short).length;
    const key = `${s.where}\u0000${s.short}`;
    if (letters <= SHORT_MAX_LETTERS || said.has(key)) continue;
    said.add(key);
    notes.push(`${s.where}: short "${s.short}" is ${letters} letters; over ${SHORT_MAX_LETTERS} it wraps on a Save tile. Keep it to a word or two (pp-15).`);
  }
  const byCondition = new Map();
  for (const s of shorts.filter((x) => x.condition)) {
    const key = s.condition.toLowerCase();
    byCondition.set(key, [...(byCondition.get(key) ?? []), s]);
  }
  for (const group of byCondition.values()) {
    const words = [...new Set(group.map((s) => s.short))];
    if (words.length < 2) continue;
    const each = words.map((w) => `"${w}" (${group.filter((s) => s.short === w).map((s) => s.where).join('; ')})`);
    notes.push(`vs "${group[0].condition}" has ${words.length} short words, ${each.join(' and ')}; a Save tile shows one line for it with the first, so give them one (pp-15).`);
  }
  return notes;
}
