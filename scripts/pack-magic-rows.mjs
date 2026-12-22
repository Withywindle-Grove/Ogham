// The pack checker on a magic item as rows (PF5 of spec pack-format-for-the-scene, G-311; 07 "A treasure entry's magic
// item, as a piece"): `magicItem.properties`, `[{ id, text, lead? }]`, one row each, read by magicRowsOf
// (src/modules/library/magicRows.ts), wherever a magic item sits (a place's treasure line, a table row's treasure, a
// person's held line).
// - Notes (the exit code stays): `properties` that isn't a list; a property with no text; a property id missing or
//   repeated in its item. The reader skips each such property (the first of a repeated id stays).
// - An error (exit 1; hard rule 5): a magic item in a table opened to players (`"gmOnly": false`): its rows would reach
//   them. The importer leaves that row's whole treasure out (#308 ruled A), so the item is never kept.
//
// Used by scripts/pack-scene-format.mjs (the notes) and scripts/pack-ruled-fields.mjs (the error); tested in
// scripts/pack-magic-rows.test.mjs with the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json.

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');

/** Every line with a magic item, as { at, line, table }: places' treasure, tables' rows' treasure, people's holds. */
function magicLines(file) {
  const out = [];
  for (const place of listOf(file?.locations).filter(isObject))
    listOf(place.treasure).forEach((line, t) => out.push({ at: `locations: "${label(place)}": treasure ${t + 1}`, line, table: null }));
  for (const table of listOf(file?.tables).filter(isObject))
    listOf(table.rows).forEach((row, r) =>
      listOf(isObject(row) ? row.treasure : null).forEach((line, t) => out.push({ at: `tables: "${label(table)}", row ${r + 1}: treasure ${t + 1}`, line, table })),
    );
  for (const person of listOf(file?.npcs).filter(isObject))
    listOf(person.holds).forEach((line, h) => out.push({ at: `npcs: "${label(person)}": holds line ${h + 1}`, line, table: null }));
  return out.filter(({ line }) => isObject(line) && line.magicItem !== undefined);
}

/** The notes on each magic item's `properties` (PF5): its shape, each property's text and id. */
export function magicRowNotes(file) {
  const notes = [];
  for (const { at, line } of magicLines(file)) {
    const magic = line.magicItem;
    if (!isObject(magic) || magic.properties === undefined) continue;
    if (!Array.isArray(magic.properties)) {
      notes.push(`${at}: magicItem's properties should be a list of { id, text, lead? }, one row each; the item has no rows.`);
      continue;
    }
    const seen = new Set();
    magic.properties.forEach((property, p) => {
      const where = `${at}: magicItem's property ${p + 1}`;
      const id = isObject(property) && isText(property.id) ? property.id.trim() : '';
      if (!isObject(property) || !isText(property.text)) notes.push(`${where} has no text, so it is not a row.`);
      if (!id) notes.push(`${where} has no id, so it is not a row (an id the GM's shown row keeps across versions).`);
      else if (seen.has(id)) notes.push(`${where}: id "${id}" is also an earlier property's in this item, so it is not a row.`);
      if (id) seen.add(id);
    });
  }
  return notes;
}

/** The errors (hard rule 5): a magic item in a table opened to players. */
export function magicRowFindings(file) {
  return magicLines(file)
    .filter(({ table }) => table?.gmOnly === false)
    .map(({ at }) => ({
      level: 'error',
      text: `${at}: a magic item in a table open to players ("gmOnly": false) would show them its rows, so the app won't import it. Take "gmOnly": false off: the table is then the GM's.`,
    }));
}
