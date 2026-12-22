// The pack checker's notes on ways on by mode, stacks and a person's gear (PF3 and PF4 of spec
// pack-format-for-the-scene, #1560; G-308, G-309, G-310; 07 §3 `routes`, §2 `treasure` and `hoards`, §5 `holds`):
// - a way's `mode` (the exploration mode its time is for) outside the three words, two ways of one route with the
//   same mode, and a list where some ways have a mode and some do not. The app's reader is `travelFor`
//   (src/modules/library/routes.ts), which reads a mode it doesn't know as none and the first of two ways for a mode;
// - a place's treasure line with no `qty` whose words start with a count ("Four swords"), and one whose words join two
//   counted things ("4 swords and 4 daggers"): a hoard is one line per kind, each with its `qty`;
// - a person with a box in a place's book text (`tap.npc`) who holds nothing, while the person's stat block names gear
//   (a `fields` label among GEAR_LABELS): a note to look, never an error.
// Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-ways-stacks-gear.test.mjs
// with the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json.
import { readTap } from '../src/modules/expedition/bookRows.ts';
import { WAY_MODES } from '../src/modules/library/routes.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');

/** A count in words or figures: a figure, or a number word from two up ("one" is a single thing, not a stack). */
const COUNT_WORDS = 'two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|dozen|a dozen';
const COUNT = `(?:\\d+|${COUNT_WORDS})`;
const STARTS_WITH_COUNT = new RegExp(`^\\s*(${COUNT})\\b`, 'i');
const TWO_COUNTS = new RegExp(`(?:^|[^\\w])${COUNT}\\s+[^,;&]*?(?:,|;|&|\\band\\b)\\s*${COUNT}\\s+\\S`, 'i');

/** The `fields` labels of a stat block that name what the creature carries (G-310), any case. */
export const GEAR_LABELS = ['gear', 'equipment', 'carries', 'possessions'];

const MODES = WAY_MODES.join(', ');

/** PF3: the notes on one route's ways by mode. */
function wayModeNotes(route) {
  if (!Array.isArray(route.travel)) return [];
  const where = `routes: "${label(route)}": travel`;
  const notes = [];
  const firstOf = new Map();
  const ways = route.travel.filter(isObject);
  route.travel.forEach((way, j) => {
    if (!isObject(way) || !('mode' in way)) return;
    if (!WAY_MODES.includes(way.mode)) {
      notes.push(`${where}, way ${j + 1}: mode ${JSON.stringify(way.mode)} isn't one of ${MODES}; the app reads the way as for no mode in particular.`);
      return;
    }
    if (firstOf.has(way.mode)) notes.push(`${where}, way ${j + 1}: mode "${way.mode}" is also way ${firstOf.get(way.mode)}'s; the app reads the first for that mode.`);
    else firstOf.set(way.mode, j + 1);
  });
  const moded = ways.filter((way) => 'mode' in way).length;
  if (moded > 0 && moded < ways.length)
    notes.push(`${where}: some ways have a mode and some don't; in a mode no way names, the app reads the first way with none.`);
  return notes;
}

/** PF4: the notes on one place's treasure lines (a stack per kind). Coin lines are left alone: coin is counted in `coins`. */
function stackNotes(place) {
  const where = `locations: "${label(place)}": treasure`;
  const notes = [];
  listOf(place.treasure).forEach((line, i) => {
    if (!isObject(line) || !isText(line.text) || line.coins !== undefined) return;
    const text = line.text.trim();
    const at = `${where} line ${i + 1} ("${text}")`;
    const count = STARTS_WITH_COUNT.exec(text)?.[1];
    const many = count !== undefined && (!/^\d+$/.test(count) || Number(count) > 1);
    if (line.qty === undefined && line.units === undefined && many)
      notes.push(`${at} starts with a count and has no qty, so the hoard hands out 1; give it "qty" (one line per kind).`);
    if (TWO_COUNTS.test(text)) notes.push(`${at} joins two counted things; write one line per kind, each with its qty.`);
  });
  return notes;
}

/** PF4: a person with a box in a place's book text who holds nothing, while the person's stat block names gear. */
function gearNotes(file) {
  const boxed = new Set();
  for (const place of listOf(file.locations).filter(isObject)) {
    const blocks = isObject(place.gm) && isObject(place.gm.text) ? listOf(place.gm.text.blocks) : [];
    for (const block of blocks) {
      if (!isObject(block) || !('tap' in block)) continue;
      const tap = readTap(block.tap);
      if (tap.ok && tap.kind === 'npc' && isText(tap.value)) boxed.add(tap.value.trim());
    }
  }
  const blocks = new Map(listOf(file.statBlocks).filter((b) => isObject(b) && isText(b.id)).map((b) => [b.id.trim(), b]));
  const notes = [];
  for (const person of listOf(file.npcs).filter(isObject)) {
    if (!isText(person.id) || !boxed.has(person.id.trim()) || listOf(person.holds).length > 0) continue;
    const block = isText(person.statBlockId) ? blocks.get(person.statBlockId.trim()) : undefined;
    const labels = isObject(block?.fields) ? Object.keys(block.fields).filter((l) => GEAR_LABELS.includes(l.trim().toLowerCase())) : [];
    if (labels.length > 0)
      notes.push(`npcs: "${label(person)}" has a box in a place's book text and holds nothing, but the stat block "${block.id.trim()}" names gear (${labels.join(', ')}); look whether that gear belongs in "holds", one line per kind.`);
  }
  return notes;
}

/** One file's notes on ways on by mode, stacks and a person's gear (PF3, PF4). */
export function waysStacksGearNotes(file) {
  if (!isObject(file)) return [];
  return [
    ...listOf(file.routes).filter(isObject).flatMap(wayModeNotes),
    ...listOf(file.locations).filter(isObject).flatMap(stackNotes),
    ...gearNotes(file),
  ];
}
