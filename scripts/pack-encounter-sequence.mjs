// The pack checker's notes for the encounter loop's fields (spec encounter-loop, EN1; rulings enc-13 to enc-16, SB-6;
// 07, Encounters and fights; es-1): a rules set's `encounterSequence`, a mode's `distanceUnit`, `distanceRoll` and
// `distanceRollSurprised`, and a stat block's or a person's `shortName`. Every field is optional: these are notes,
// never refusals. The rolls and the kinds are read with the app's own reader (src/modules/expedition/encounterSequence.ts).
//
// Used by scripts/pack-encounters.mjs; tested in scripts/pack-encounter-sequence.test.mjs with invented packs.
import { ENCOUNTER_KINDS, REACTION_USE, readDistanceRoll } from '../src/modules/expedition/encounterSequence.ts';

/** A short word: one word, at most this many letters (07, `distanceUnit` and `shortName`). */
const SHORT_WORD_MAX = 20;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const isShortWord = (value) => isText(value) && !/\s/.test(value.trim()) && value.trim().length <= SHORT_WORD_MAX;
const usesOf = (table) => {
  const uses = table.uses ?? table.use;
  return typeof uses === 'string' ? [uses] : Array.isArray(uses) ? uses.filter(isText) : [];
};

/** Every column the rules set's `abilityModifiers` rows carry (`range` aside). */
function modifierColumns(rules) {
  const columns = new Set();
  if (!isObject(rules.abilityModifiers)) return columns;
  for (const rows of Object.values(rules.abilityModifiers))
    for (const row of Array.isArray(rows) ? rows.filter(isObject) : []) for (const key of Object.keys(row)) if (key !== 'range') columns.add(key);
  return columns;
}

/** One rules set's `encounterSequence`, and the free-form sections with no sequence. */
function sequenceNotes(rules, tableIds) {
  const where = `rulesSets: "${label(rules)}"`;
  const steps = rules.encounterSequence;
  if (steps === undefined) {
    const freeForm = ['surprise', 'encounter'].filter((key) => rules[key] !== undefined);
    return freeForm.length > 0 && rules.extends === undefined
      ? [`${where} has the free-form ${freeForm.join(' and ')} section${freeForm.length > 1 ? 's' : ''} and no encounterSequence; the encounter sheets show plain headings and no rule words.`]
      : [];
  }
  if (!Array.isArray(steps)) return [`${where}: encounterSequence should be a list of steps, like [{ "id": "…", "kind": "surprise", "name": "…", "text": "…" }].`];
  const notes = [];
  for (const [i, step] of steps.entries()) {
    if (!isObject(step)) continue;
    const at = `${where}, encounter step ${isText(step.id) ? `"${step.id}"` : i + 1}`;
    if (!ENCOUNTER_KINDS.includes(step.kind)) notes.push(`${at}: kind "${step.kind ?? ''}" isn't one of ${ENCOUNTER_KINDS.join(', ')}; it shows as words with one Next.`);
    if (step.kind !== 'actions') continue;
    if (isText(step.tableId) && !tableIds.has(step.tableId.trim())) notes.push(`${at}: tableId "${step.tableId}" names no table in this pack (fine if another attached pack has it).`);
    const column = isObject(step.modifier) && isText(step.modifier.column) ? step.modifier.column.trim() : null;
    if (column !== null && !modifierColumns(rules).has(column)) notes.push(`${at}: modifier column "${column}" isn't a column of this rules set's abilityModifiers rows; no Modifier lines would show.`);
  }
  return notes;
}

/** A mode's `distanceUnit`, `distanceRoll` and `distanceRollSurprised`. */
function modeNotes(rules) {
  const exploration = isObject(rules.exploration) ? rules.exploration : {};
  return (Array.isArray(exploration.modes) ? exploration.modes.filter(isObject) : []).flatMap((mode) => {
    const at = `rulesSets: "${label(rules)}", mode "${label(mode)}"`;
    const notes = [];
    if (mode.distanceUnit !== undefined && !isShortWord(mode.distanceUnit)) notes.push(`${at}: distanceUnit should be a short word ("feet", "yards", "paces").`);
    if (mode.distanceRoll !== undefined && !readDistanceRoll(mode.distanceRoll))
      notes.push(`${at}: distanceRoll "${String(mode.distanceRoll)}" can't be read; write "<n>d<sides>" or "<n>d<sides> * <multiplier>" ("1d8 * 10"). The distance would open empty.`);
    // The surprised roll (es-1): read as distanceRoll is; one with no distanceRoll beside it leaves Neither's distance empty.
    if (mode.distanceRollSurprised !== undefined && !readDistanceRoll(mode.distanceRollSurprised))
      notes.push(`${at}: distanceRollSurprised "${String(mode.distanceRollSurprised)}" can't be read; write "<n>d<sides>" or "<n>d<sides> * <multiplier>" ("1d4 * 10"). The distance would open from distanceRoll when someone is surprised.`);
    else if (mode.distanceRollSurprised !== undefined && mode.distanceRoll === undefined)
      notes.push(`${at}: distanceRollSurprised has no distanceRoll beside it; when nobody is surprised the distance would open empty.`);
    return notes;
  });
}

/** A reaction row with `next`: a button like the others; its tap opens nothing (enc-14). */
function reactionNextNotes(file, reactionIds) {
  return entriesOf(file, 'tables')
    .filter((table) => usesOf(table).includes(REACTION_USE) || reactionIds.has(table.id))
    .flatMap((table) =>
      (Array.isArray(table.rows) ? table.rows.filter(isObject) : [])
        .filter((row) => row.next !== undefined)
        .map((row) => `tables: "${label(table)}", reaction row ${row.result ?? row.min ?? '?'}: has next; on the encounter's reaction sheet it is a button like the others and opens nothing.`),
    );
}

/** A stat block's or a person's `shortName`. */
function shortNameNotes(file) {
  return ['statBlocks', 'npcs'].flatMap((part) =>
    entriesOf(file, part)
      .filter((entry) => entry.shortName !== undefined && !isShortWord(entry.shortName))
      .map((entry) => `${part}: "${label(entry)}": shortName should be a short word ("Lurkers"); the app shows it as written.`),
  );
}

/** Everything this file checks, for a parsed pack. Never throws on odd input. */
export function encounterSequenceNotes(file) {
  if (!isObject(file)) return [];
  const rulesSets = entriesOf(file, 'rulesSets');
  const tableIds = new Set(entriesOf(file, 'tables').flatMap((t) => (isText(t.id) ? [t.id.trim()] : [])));
  const reactionIds = new Set(
    rulesSets.flatMap((r) => (Array.isArray(r.encounterSequence) ? r.encounterSequence.filter((s) => isObject(s) && s.kind === 'actions' && isText(s.tableId)).map((s) => s.tableId.trim()) : [])),
  );
  return [...rulesSets.flatMap((rules) => [...sequenceNotes(rules, tableIds), ...modeNotes(rules)]), ...reactionNextNotes(file, reactionIds), ...shortNameNotes(file)];
}
