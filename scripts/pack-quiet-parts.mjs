// The pack checker's notes on small faults that passed with nothing said (#2094, points 3, 5 and 6; #1289):
// - two rows of a rolled table whose ranges overlap: the app opens the first, so the other is never found there;
// - a common player action with no text (a place's own: pack-place-notes.mjs);
// - a part of an entry that nothing reads (`appendProperties`), counted once for each kind of entry;
// - a die in the words of a treasure line or in a hoard's name, which players read with the find;
// - an item's name and its power's name too long together to pin: the app keeps the pin as "<item>: <power>".
// Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-quiet-parts.test.mjs.
import { limited } from '../src/modules/characters/limitedUses.ts';
import { PIN_KEY_LIMIT, pinKeyFits } from '../src/modules/characters/playState.ts';
import { readTable, rowLabel } from '../src/modules/expedition/tables.ts';
import { plainLinks } from '../src/modules/library/linkMarks.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');

/** Each row of a table with a die whose range an earlier row's covers in part. A table nobody rolls on is a list to read. */
function rangeNotes(file) {
  return listOf(file.tables).flatMap((entry) => {
    const table = readTable(label(entry), '', entry);
    if (!table?.die || table.composite) return [];
    const ranged = table.rows.filter((row) => row.min !== null && row.max !== null);
    return ranged.flatMap((row, i) => {
      const first = ranged.slice(0, i).find((r) => r.min <= row.max && row.min <= r.max);
      return first ? [`tables: "${table.id}": rows ${rowLabel(first)} and ${rowLabel(row)} overlap; a roll in both opens the first (07, tables: Row ranges).`] : [];
    });
  });
}

function actionNotes(file) {
  return listOf(file.rulesSets).flatMap((rules) =>
    listOf(isObject(rules.exploration) ? rules.exploration.playerActions : null)
      .filter((action) => action.text === undefined || action.text === null || (typeof action.text === 'string' && !action.text.trim()))
      .map((action) => `rulesSets: "${label(rules)}": player action "${label(action)}" has no text, so the app has no rule to show for it (07, Common player actions).`),
  );
}

function unreadNotes(file) {
  return Object.keys(file).flatMap((part) => {
    const holding = listOf(file[part]).filter((entry) => entry.appendProperties !== undefined);
    return holding.length > 0 ? [`${part}: ${holding.length} with appendProperties (first "${label(holding[0])}"), which nothing reads; put its words in a field of 07.`] : [];
  });
}

/** Dice in words, as books write them: "2d6", "d20". */
const DIE = /(?<![\p{L}\p{N}])\d*d\d+(?!-?\p{L})/iu;

function dieNotes(file) {
  const notes = [];
  const line = (at, words) => {
    const die = isText(words) ? DIE.exec(plainLinks(words)) : null;
    if (die) notes.push(`${at} has the die "${die[0]}" in its words, which players read; write what was found, and keep the roll in the GM's words.`);
  };
  for (const place of listOf(file.locations)) {
    const at = `locations: "${label(place)}"`;
    listOf(place.treasure).forEach((entry, i) => line(`${at}: treasure ${i + 1}`, entry.text));
    // A hoard's name stands in its own entry and on each line of it: said once. Its `text` is the GM's (07, The old pieces).
    const names = [...listOf(place.hoards).map((hoard) => hoard.name), ...listOf(place.treasure).map((entry) => entry.hoard)].filter(isText);
    for (const name of new Set(names.map((n) => n.trim()))) line(`${at}: hoard "${name}"`, name);
  }
  for (const table of listOf(file.tables)) {
    (Array.isArray(table.rows) ? table.rows : []).forEach((row, r) => listOf(isObject(row) ? row.treasure : null).forEach((entry, i) => line(`tables: "${label(table)}", row ${r + 1}: treasure ${i + 1}`, entry.text)));
  }
  return notes;
}

/** Only a power with counted uses can be pinned (limitedUses.ts). */
function pinNotes(file) {
  return listOf(file.items).flatMap((item) =>
    listOf(item.abilities)
      .filter((power) => isText(item.name) && isText(power.name) && limited([power], Infinity, 'item').length > 0 && !pinKeyFits(`${item.name.trim()}: ${power.name.trim()}`))
      .map((power) => `items: "${label(item)}", ability "${power.name.trim()}": the item's name and this name are too long together to pin (over ${PIN_KEY_LIMIT} bytes as "<item>: <power>"; a plain letter is one byte); shorten one.`),
  );
}

/** One file's notes. */
export function quietPartNotes(file) {
  if (!isObject(file)) return [];
  return [...rangeNotes(file), ...actionNotes(file), ...unreadNotes(file), ...dieNotes(file), ...pinNotes(file)];
}
