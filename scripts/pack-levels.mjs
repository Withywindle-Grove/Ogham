// The pack checker's notes on the levels the GM's Region sheets read (PF2 of spec pack-format-for-the-scene, G-305
// to G-307; srp-9; 07 §2, "A place's `rules` and its own check"): a place's rule marked `encounter: true` is the book's
// encounter rule for that level, and the level's `encounterCheck` is its countable form. The app's reader is levelsAt
// (src/modules/expedition/placeLevels.ts). Notes: an encounter rule on a place with no check (words with nothing to
// count), two encounter rules on one place, an `encounter` that is not `true`, and a region or area with no
// `gm.sections` while the pack has some elsewhere (likely missed Knowledge). Notes only: the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-levels.test.mjs with the
// invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json.

import { placeTypeOf } from '../src/modules/expedition/placeTree.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
const ruleLabel = (rule, j) => (isText(rule.id) ? `"${rule.id.trim()}"` : `${j + 1}`);

/** The levels whose Knowledge the Region sheets list, in version 4's words (versions 1 to 3 write an area as `site`). */
const WIDE = ['region', 'area'];
/** The format version a file's place words are read by: as pack-additions.mjs reads it (E-D10), 1 when none or unknown. */
const placeVersion = (file) => ([1, 2, 3, 4].includes(file?.formatVersion) ? file.formatVersion : 1);
const hasSections = (place) => isObject(place.gm) && listOf(place.gm.sections).some(isObject);

/** One file's notes on the encounter mark and the levels' Knowledge (PF2). */
export function levelNotes(file) {
  const notes = [];
  const places = listOf(file?.locations).filter(isObject);
  for (const place of places) {
    const where = `locations: "${label(place)}"`;
    const rules = listOf(place.rules).filter(isObject);
    rules.forEach((rule, j) => {
      if ('encounter' in rule && rule.encounter !== true) notes.push(`${where}: rule ${ruleLabel(rule, j)}: encounter should be true (leave it out for any other rule); it is not read as the encounter rule.`);
    });
    const marked = rules.map((rule, j) => [rule, j]).filter(([rule]) => rule.encounter === true);
    if (marked.length > 1) notes.push(`${where}: ${marked.length} rules are marked encounter (${marked.map(([r, j]) => ruleLabel(r, j)).join(', ')}); a level has one encounter rule, and each shows as in force.`);
    if (marked.length > 0 && !isObject(place.encounterCheck)) notes.push(`${where}: a rule is marked encounter but the place has no encounterCheck; its words have nothing to count, and the wider levels' encounter rules show as superseded.`);
  }
  if (places.some(hasSections)) {
    const version = placeVersion(file);
    for (const place of places.filter((p) => !hasSections(p))) {
      const level = placeTypeOf(place.type, version);
      if (!WIDE.includes(level)) continue;
      notes.push(`locations: "${label(place)}": this ${level} has no gm.sections, while other places have some; its Knowledge (the book's words for it) may be missing.`);
    }
  }
  return notes;
}
