// PF10 of spec pack-format-for-the-scene (#1653; docs/specs/scene-build.md, SB3, "The link"): the pack checker's errors
// (exit 1, since #1565: with two traps on one row, showing one gives the other away) on a hazard's `row`, the id of the
// row of the same place's book text that describes the hazard to the players. A
// `row` that is no row of its place, and a `row` two hazards of one place share. What counts as a row is the app's
// reader's to say (bookRowsOf), so an id it does not read (a danger box's, a repeated one) is none here too. `row` is
// compared as written, since the import keeps it so. A hazard with no `row` is a note (#2364): right for one that
// is no trap (the eye of its own line shows it), a gap for a trap.
//
// Used by scripts/pack-ruled-fields.mjs; tested in scripts/pack-pf10-hazard-row.test.mjs on the invented test pack.
import { bookRowsOf } from '../src/modules/expedition/bookRows.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');

/** The PF10 findings on one file, as { level, text }; empty when all is as 07 says. Never throws. */
export function hazardRowFindings(file) {
  if (!isObject(file) || !Array.isArray(file.locations)) return [];
  const errors = [];
  const notes = [];
  for (const place of file.locations.filter((p) => isObject(p) && Array.isArray(p.hazards))) {
    const where = `locations: "${label(place)}"`;
    const rows = new Set(bookRowsOf(place, []).flatMap((r) => r.id ?? []));
    const namedBy = new Map();
    place.hazards.forEach((hazard, i) => {
      if (!isObject(hazard)) return;
      const name = isText(hazard.name) ? `hazard ${i + 1} ("${hazard.name.trim()}")` : `hazard ${i + 1}`;
      if (hazard.row === undefined || hazard.row === null) {
        // One with no name, trigger or effect is no hazard to the app (readHazards).
        if (['name', 'trigger', 'effect'].some((field) => isText(hazard[field]))) notes.push(`${where}: ${name} has no row, so no line of the text is tied to it: right for one that is no trap; a trap takes the row that describes it.`);
        return;
      }
      if (!rows.has(hazard.row))
        errors.push(`${where}: ${name}: row ${JSON.stringify(hazard.row)} isn't a row of this place's book text (the id of a gm.text block the GM can show); the hazard is tied to no row.`);
      if (isText(hazard.row)) namedBy.set(hazard.row, [...(namedBy.get(hazard.row) ?? []), name]);
    });
    for (const [row, names] of namedBy)
      if (names.length > 1) errors.push(`${where}: ${names.join(' and ')} share row "${row}"; each hazard has a row of its own, or showing one shows the other.`);
  }
  return [...errors.map((text) => ({ level: 'error', text })), ...notes.map((text) => ({ level: 'note', text }))];
}
