// A line's own words for an item that starts unidentified (#2285; 07, Hidden and unidentified items): players read them as
// its look when the GM hands it over, unless they tell its secret; then the app uses its general name in their place. So
// `pack:check` warns on such a line (a place's treasure, a table row's treasure, a person's `holds`), across the files
// given together, with what tells. The rule is the app's own (tellingWords, src/modules/inventory/foundLook.ts); the
// database's twin is private.look_tells. Warnings: the exit code stays.
import { startsUnidentified } from '../src/modules/characters/play.ts';
import { tellingWords } from '../src/modules/inventory/foundLook.ts';
import { isMagicItem } from '../src/modules/inventory/hiddenFacts.ts';
import { faceCategory } from '../src/modules/inventory/playerFace.ts';
import { plainLinks } from '../src/modules/library/linkMarks.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const words = (value) => (typeof value === 'string' ? plainLinks(value).trim() : '');
const label = (entry) => words(entry.id) || words(entry.name) || '(no id)';
const metaId = (file) => words(file?.meta?.id);

/** Every line of things in a pack file, with where it is. */
function thingLines(file) {
  const of = (part) => list(file?.[part]).filter(isObject);
  const lines = (things, at) => list(things).flatMap((line, i) => (isObject(line) ? [{ line, at: `${at} ${i + 1}` }] : []));
  return [
    ...of('locations').flatMap((place) => lines(place.treasure, `locations: "${label(place)}": treasure`)),
    ...of('tables').flatMap((table) => list(table.rows).flatMap((row, r) => (isObject(row) ? lines(row.treasure, `tables: "${label(table)}", row ${r + 1}: treasure`) : []))),
    ...of('npcs').flatMap((person) => lines(person.holds, `npcs: "${label(person)}": holds line`)),
  ];
}

/**
 * Every line that names an item that starts unidentified, `{ pack, at, text, noteOnly, telling }`: its words ('' for none),
 * whether only its `note` has some, and what of its words tells the secret. The item is one of the line's own pack, or by
 * `itemRef` of another pack given.
 */
export function foundLooks(packs) {
  const files = packs.map((p) => p.file).filter(isObject);
  const rulesSets = files.flatMap((file) => list(file.rulesSets).filter(isObject));
  const categories = rulesSets.flatMap((set) => list(set.itemCategories).filter(isObject));
  const itemIn = (file, id) => list(file?.items).find((item) => isObject(item) && words(item.id) === id);
  const out = [];
  for (const pack of packs) {
    for (const { line, at } of isObject(pack.file) ? thingLines(pack.file) : []) {
      const ref = words(line.itemRef);
      const cut = ref.indexOf(':');
      const other = words(line.itemId) || cut < 0 ? null : ref.slice(0, cut).trim();
      const from = other === null || other === metaId(pack.file) ? pack.file : files.find((file) => metaId(file) === other);
      const item = itemIn(from, words(line.itemId) || ref.slice(cut + 1).trim());
      if (!item || !startsUnidentified(item, rulesSets)) continue;
      const text = words(line.text);
      const own = words(item.category);
      const category = isMagicItem(item, own) ? faceCategory(own) : own;
      const known = categories.filter((c) => words(c.id) === category).map((c) => words(c.singular) || words(c.name)).find(Boolean) ?? '';
      const truths = [item.name, item.unitName, item.pluralName, line.magicItem?.name].map(words).filter(Boolean);
      const face = [words(item.appearsAs) || known, category, known];
      out.push({ pack: pack.name, at, text, noteOnly: !text && words(line.note) !== '', telling: text ? tellingWords(text, truths, face) : [] });
    }
  }
  return out;
}

/** One warning for each line whose words tell what its item is. */
export const foundLookNotes = (packs) =>
  foundLooks(packs)
    .filter((l) => l.telling.length > 0)
    .map((l) => `${packs.length > 1 ? `${l.pack}, ` : ''}${l.at}: its item starts unidentified, and its text says "${l.telling.join('", "')}", which tells players what it is, so the app hands it over under its general name; write what the thing looks like (07, Hidden and unidentified items).`);
