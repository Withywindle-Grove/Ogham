// BT7 (#2437; 07 §3 `rows`): the pack checker's notes on the lines of the book that describe a hidden way. A route's
// `rows` names a row of its `from` place's text and one of its `to` place's; the eye of such a row shows the way with it.
// Notes: a `rows` that is no pair of row ids; an id that is no row of that end's text; one of a row that players never
// see whole (a danger box, a source, a stat line, a table, whose rows show one at a time); and a hidden way that the GM
// can show from nowhere: no `rows`, no `door` and no `onlyAfter`. What is a row, and what is a hidden way, the app's own
// readers say.
//
// Used by scripts/pack-ruled-fields.mjs; tested in scripts/pack-way-rows.test.mjs.
import { bookRowsOf, showsWhole } from '../src/modules/expedition/bookRows.ts';
import { idNow, packHidesWay } from '../src/modules/expedition/packWays.ts';
import { readRoute } from '../src/modules/library/routes.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const isGiven = (value) => value !== undefined && value !== null;

/** What is wrong with a row id as a line of this place, in words; null when its eye shows it whole. */
function whyNoLine(place, id) {
  const row = bookRowsOf(place, []).find((r) => r.id === id);
  if (row) return showsWhole(row.block) ? null : 'is a table, whose rows show one at a time, so its eyes show no way; name a lead-in, a paragraph, a list or a box';
  const written = listOf(place.gm?.text?.blocks).some((block) => isText(block.id) && block.id.trim() === id);
  return written ? 'is a row that players never see (a danger box, a source, a stat line, or an id used twice), so no eye shows the way' : "isn't a row of that place's book text (the id of a gm.text block)";
}

/** The notes on one file's ways, as { level, text }; empty when all is as 07 says. Never throws. */
export function wayRowFindings(file) {
  if (!isObject(file)) return [];
  const places = listOf(file.locations).filter((p) => isText(p.id));
  const byId = new Map(places.map((p) => [p.id.trim(), p]));
  const now = idNow(places.map((p) => ({ packEntryId: p.id.trim(), data: p })));
  const notes = [];
  for (const written of listOf(file.routes)) {
    const route = readRoute(isText(written.id) ? written.id.trim() : '', written);
    if (!route) continue;
    const where = `routes: "${route.id}"`;
    if (isGiven(written.rows)) {
      const odd = !isObject(written.rows) || Object.entries(written.rows).some(([end, id]) => !['from', 'to'].includes(end) || (isGiven(id) && !isText(id)));
      if (odd) notes.push(`${where}: rows should be { "from": "<row id>", "to": "<row id>" }, each a row of that end's text and each optional; anything else in it is left out.`);
    }
    for (const end of ['from', 'to']) {
      const id = route.rows?.[end];
      const placeId = now(route[end]);
      // An end that is no place of the pack has a note of its own.
      const place = id && byId.get(placeId);
      const why = place && whyNoLine(place, id);
      if (why) notes.push(`${where}: rows.${end} "${id}" (of "${placeId}") ${why}.`);
    }
    if (packHidesWay(written) && !route.rows && !isGiven(written.door) && !route.onlyAfter)
      notes.push(`${where}: a hidden way with neither rows nor a door: the GM can't show it to the players from the app. Name the row of the book's text that describes it: "rows": { "from": "<row id>" }.`);
  }
  return notes.map((text) => ({ level: 'note', text }));
}
