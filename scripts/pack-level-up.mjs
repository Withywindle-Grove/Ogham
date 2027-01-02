// The pack checker's notes for the level-up loop's shapes (spec level-up-loop, LU1; rulings lu-5 to lu-7, lu-12,
// lu-14 to lu-19, lu-21, lu-23; 07, "Characters, XP and spells"): `xp.sources`, `xp.treasure.magical`, `xp.shares`,
// `xp.excess`, `xp.maxOneLevelPerSession`, `levelUp.gates` (and the older `levelUp.when`, mapped), a person's
// `mentor`, the roll a class makes at each level (`spellcasting.runeRoll`) and its languages (`languagesAtLevels`;
// #2569), an ability's own `byLevel`, a trait list's `atLevels` without classes
// or with no field to ask or keep it (pack-trait-asks.mjs, #2610), and a progression row's `hpGain` and `challenge`.
// Every field is optional: these are notes, never refusals. The shapes are read with the app's own reader
// (src/modules/library/levelUpRules.ts), so the checker and the app agree on what is read.
//
// Used by scripts/pack-format.mjs; tested in scripts/pack-level-up.test.mjs with invented packs.
import { CORE_XP_SOURCES, GATE_KINDS, XP_EXCESS, abilityLevelsOf, challengeAt, hpGainOf, languageLevelsOf, mentorOf, readGate } from '../src/modules/library/levelUpRules.ts';
import { traitAskNotes } from './pack-trait-asks.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isFraction = (value) => typeof value === 'number' && value >= 0 && value <= 1;
const entriesOf = (file, part) => (Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const list = (values) => values.join(', ');

/** The gap row for a pack's own XP source the app can't feed yet (lu-5; 11). */
export const OWN_SOURCE_GAP = 'G-299';

/** `xp.sources`: each a { id, name, note? }; a source not one of the core three is a gap, fed only by the GM. */
function sourceNotes(where, sources) {
  if (sources === undefined) return [];
  if (!Array.isArray(sources)) return [`${where}: xp.sources should be a list like [{ "id": "exploration", "name": "Exploration", "note": "…" }].`];
  const notes = [];
  const seen = new Set();
  for (const [i, raw] of sources.entries()) {
    if (!isObject(raw) || !isText(raw.id)) {
      notes.push(`${where}: xp.sources, entry ${i + 1} has no id; it isn't read.`);
      continue;
    }
    const at = `${where}, XP source "${raw.id}"`;
    if (seen.has(raw.id)) notes.push(`${at} appears twice.`);
    seen.add(raw.id);
    if (!isText(raw.name) && !CORE_XP_SOURCES.includes(raw.id)) notes.push(`${at} has no name; party XP would show its id.`);
    if (raw.note !== undefined && !isText(raw.note)) notes.push(`${at}: note should be words.`);
    if (!CORE_XP_SOURCES.includes(raw.id)) notes.push(`${at} is the pack's own: the app can't feed it yet, so only the GM puts XP in its bucket (11 ${OWN_SOURCE_GAP}).`);
  }
  return notes;
}

/** `xp.treasure.magical`, `xp.shares`, `xp.excess` and `xp.maxOneLevelPerSession`. */
function xpNotes(where, xp) {
  if (!isObject(xp)) return [];
  const notes = [...sourceNotes(where, xp.sources)];
  const magical = isObject(xp.treasure) ? xp.treasure.magical : undefined;
  if (magical !== undefined && magical !== true && magical !== false && !(isObject(magical) && (isText(magical.option) || (Array.isArray(magical.option) && magical.option.some(isText))))) {
    notes.push(`${where}: xp.treasure.magical should be true, false or { "option": "<option id>" }; it is read as false (magical treasure gives no XP).`);
  }
  if (xp.shares !== undefined) {
    if (!isObject(xp.shares)) notes.push(`${where}: xp.shares should be { "hireling": 0 } (a fraction from 0 to 1).`);
    else {
      if (xp.shares.hireling !== undefined && !isFraction(xp.shares.hireling)) notes.push(`${where}: xp.shares.hireling should be a fraction from 0 to 1; it is read as 0 (no share).`);
      for (const key of Object.keys(xp.shares).filter((k) => k !== 'hireling')) {
        notes.push(`${where}: xp.shares.${key} isn't read${key === 'retainer' ? '; a retainer\'s share is xp.retainerShare' : ''} (hireling is the one key).`);
      }
    }
  }
  if (xp.excess !== undefined && !XP_EXCESS.includes(xp.excess)) notes.push(`${where}: xp.excess "${xp.excess}" isn't one of ${list(XP_EXCESS)}; it is read as lost.`);
  if (xp.maxOneLevelPerSession !== undefined && typeof xp.maxOneLevelPerSession !== 'boolean') notes.push(`${where}: xp.maxOneLevelPerSession should be true or false.`);
  if (xp.excess !== undefined && xp.maxOneLevelPerSession !== true) notes.push(`${where}: xp.excess is read only with xp.maxOneLevelPerSession: true.`);
  return notes;
}

/** A requirement gate's own fields (training, G-32). */
function requirementNotes(at, raw, gate) {
  const notes = [];
  if (!isText(raw.id)) notes.push(`${at} has no id.`);
  if (!isText(raw.name)) notes.push(`${at} has no name; the notice's row would have no words.`);
  if (raw.weeks !== undefined && gate.weeks === null) notes.push(`${at}: weeks should be { "roll": "1d4" } or { "set": 2 } (a whole number of 1 or more); it isn't read.`);
  if (raw.cost !== undefined && gate.cost === null) notes.push(`${at}: cost should be { "coin": <whole number>, "perWeek": true, "timesLevel"?: true }; it isn't read.`);
  if (isObject(raw.cost)) {
    for (const key of ['perWeek', 'timesLevel']) if (raw.cost[key] !== undefined && typeof raw.cost[key] !== 'boolean') notes.push(`${at}: cost.${key} should be true or false.`);
  }
  if (raw.by !== undefined) {
    if (!isObject(raw.by)) notes.push(`${at}: by should be { "sameClass"?: true, "levelAbove"?: true }.`);
    else for (const key of ['sameClass', 'levelAbove']) if (raw.by[key] !== undefined && typeof raw.by[key] !== 'boolean') notes.push(`${at}: by.${key} should be true or false.`);
  }
  if (raw.alone !== undefined) {
    const positive = (v) => typeof v === 'number' && v > 0;
    if (!isObject(raw.alone) || !positive(raw.alone.weeksTimes) || !positive(raw.alone.costTimes)) notes.push(`${at}: alone should be { "weeksTimes": <number>, "costTimes": <number> }, both above 0; a missing one is read as 1.`);
  }
  if (raw.xpWhile !== undefined && !['lost', 'kept'].includes(raw.xpWhile)) notes.push(`${at}: xpWhile "${raw.xpWhile}" isn't one of lost, kept; it is read as kept.`);
  if (raw.inDowntime !== undefined && typeof raw.inDowntime !== 'boolean') notes.push(`${at}: inDowntime should be true or false.`);
  return notes;
}

/** `levelUp.gates`, and the older `levelUp.when` mapped to them (lu-14). */
function gateNotes(where, levelUp) {
  if (!isObject(levelUp)) return [];
  const notes = [];
  const { gates, when } = levelUp;
  if (when !== undefined) {
    if (gates !== undefined) notes.push(`${where}: levelUp.when isn't read beside levelUp.gates; it can go.`);
    else if (when === 'downtime') notes.push(`${where}: levelUp.when "downtime" is read as one time gate; write levelUp.gates: [{ "kind": "time" }].`);
    else if (when === 'anyTime') notes.push(`${where}: levelUp.when "anyTime" is read as no gate; it can go.`);
  }
  if (gates === undefined) return notes;
  if (!Array.isArray(gates)) return [...notes, `${where}: levelUp.gates should be a list like [{ "kind": "place" }, { "kind": "time" }]; no gate is read.`];
  for (const [i, raw] of gates.entries()) {
    const at = `${where}, level gate ${i + 1}`;
    const gate = readGate(raw);
    if (!gate) {
      notes.push(`${at}: kind ${isObject(raw) && raw.kind !== undefined ? `"${raw.kind}"` : '(none)'} isn't one of ${list(GATE_KINDS)}; it isn't read.`);
      continue;
    }
    if (raw.option !== undefined && gate.option === null) notes.push(`${at}: option should be an option id ("training" or "training=on"), or a list of them.`);
    for (const key of ['note', 'source']) if (raw[key] !== undefined && !isText(raw[key])) notes.push(`${at}: ${key} should be words.`);
    if (gate.kind === 'requirement') notes.push(...requirementNotes(`${at} (requirement)`, raw, gate));
  }
  return notes;
}

/** A person's `mentor` (lu-16, lu-19): { classes: [class ids] | "any", level, trainsTo?, placeId? }. */
function mentorNotes(file) {
  const notes = [];
  const classIds = new Set(entriesOf(file, 'classes').map((c) => c.id).filter(isText));
  const placeIds = new Set(entriesOf(file, 'locations').map((p) => p.id).filter(isText));
  for (const person of entriesOf(file, 'npcs')) {
    if (person.mentor === undefined) continue;
    const at = `npcs: "${label(person)}": mentor`;
    const mentor = mentorOf(person);
    if (!mentor) {
      notes.push(`${at} should be { "classes": [class ids] | "any", "level": <whole number>, "trainsTo"?: <level>, "placeId"?: <place id> }; the person isn't listed as a mentor.`);
      continue;
    }
    const raw = person.mentor;
    if (raw.trainsTo !== undefined && mentor.trainsTo === null) notes.push(`${at}: trainsTo should be a level, a whole number of 1 or more; it isn't read.`);
    if (mentor.placeId === null) notes.push(`${at} has no placeId and the person no locationId: the GM's list shows no place to go.`);
    else if (placeIds.size > 0 && !placeIds.has(mentor.placeId)) notes.push(`${at}: place "${mentor.placeId}" isn't a place in this pack (fine if another attached pack has it).`);
    if (mentor.classes !== 'any' && classIds.size > 0) {
      for (const id of mentor.classes.filter((c) => !classIds.has(c))) notes.push(`${at} names class "${id}", which isn't a class in this pack (fine if another attached pack has it).`);
    }
  }
  return notes;
}

/** An ability's own `byLevel` table, and a power's (a spell's, #2641): each row a whole level, so the preview can say Changed. */
function abilityByLevelNotes(file) {
  const notes = [];
  for (const part of ['classes', 'races', 'spells']) {
    for (const entry of entriesOf(file, part)) {
      for (const ability of part === 'spells' ? [entry] : (Array.isArray(entry.abilities) ? entry.abilities : []).filter(isObject)) {
        if (ability.byLevel === undefined) continue;
        const at = part === 'spells' ? `spells: "${label(entry)}"` : `${part}: "${label(entry)}", ability "${ability.name ?? ability.id ?? '?'}"`;
        const rows = Array.isArray(ability.byLevel) ? ability.byLevel : null;
        if (!rows || rows.length === 0 || rows.some((row) => !isObject(row) || !Number.isInteger(row.level) || row.level < 1)) {
          notes.push(`${at}: byLevel should be a list of rows, each with a whole level of 1 or more ([{ "level": 1, … }, { "level": 5, … }]); a row without one isn't read at level-up.`);
        } else if (abilityLevelsOf(ability).changesAt.length === 0 && rows.length > 1) {
          notes.push(`${at}: byLevel's rows all share one level; level-up shows no change.`);
        }
        for (const row of (rows ?? []).filter((r) => isObject(r) && r.note !== undefined && !isText(r.note))) notes.push(`${at}: byLevel, level ${row.level ?? '?'}: note should be the new words of that level; it isn't shown.`);
      }
    }
  }
  return notes;
}

/** A class's roll at each level after the first (`spellcasting.runeRoll`, #2569): its table, and each table a row opens. */
function runeRollNotes(file) {
  const notes = [];
  const tables = new Map(entriesOf(file, 'tables').map((t) => [t.id, t]));
  for (const klass of entriesOf(file, 'classes')) {
    const roll = isObject(klass.spellcasting) ? klass.spellcasting.runeRoll : undefined;
    if (roll === undefined) continue;
    const at = `classes: "${label(klass)}": spellcasting.runeRoll`;
    if (!isText(roll)) {
      notes.push(`${at} should be one table id; no roll is offered at a level.`);
      continue;
    }
    const seen = new Set();
    let gives = false;
    const read = (id) => {
      if (seen.has(id)) return;
      seen.add(id);
      const table = tables.get(id);
      if (!table) return void notes.push(`${at}: "${id}" isn't a table in this pack (fine if another attached pack has it, marked "gmOnly": false).`);
      if (table.gmOnly !== false) notes.push(`${at}: "${id}" is a table players can't read; write "gmOnly": false on the table so the level-up page can show it.`);
      const rows = (Array.isArray(table.rows) ? table.rows : []).filter(isObject);
      if (rows.length === 0) notes.push(`${at}: "${id}" has no rows; the roll can't be made.`);
      for (const row of rows) {
        if (Array.isArray(row.spells) && row.spells.some(isText)) gives = true;
        else if (isText(row.tableId)) read(row.tableId);
      }
    };
    read(roll);
    if (!gives && [...seen].every((id) => tables.has(id))) notes.push(`${at}: no row of its tables has "spells"; every roll would give nothing.`);
  }
  return notes;
}

/** A class's languages at set levels (`languagesAtLevels`, #2569): whole levels, and ids the setting's list has. */
function languageLevelNotes(file) {
  const notes = [];
  const listed = entriesOf(file, 'rulesSets').flatMap((r) => (isObject(r.languages) && Array.isArray(r.languages.list) ? r.languages.list.filter(isObject).map((l) => l.id) : []));
  for (const klass of entriesOf(file, 'classes')) {
    const raw = klass.languagesAtLevels;
    if (raw === undefined) continue;
    const at = `classes: "${label(klass)}": languagesAtLevels`;
    const read = languageLevelsOf(klass);
    if (!read) {
      notes.push(`${at} should be { "levels": [whole levels], "from"?: [language ids], "also"?: [language ids] }; no language is offered at a level.`);
      continue;
    }
    for (const key of ['from', 'also']) {
      if (raw[key] !== undefined && !(Array.isArray(raw[key]) && raw[key].length > 0 && raw[key].every(isText))) notes.push(`${at}: ${key} should be a list of language ids.`);
      for (const id of read[key].filter((l) => listed.length > 0 && !listed.includes(l))) notes.push(`${at}: ${key} "${id}" isn't in this pack's languages.list (fine if another attached pack has it).`);
    }
  }
  return notes;
}

/** A trait list with `atLevels` and no `forClasses` (G-263): every class picks from it (#2621: `forTaker` in traitLists.ts, `choicesOf` in levelUpPreview.ts). */
function traitLevelNotes(file) {
  return entriesOf(file, 'traitLists')
    .filter((t) => Array.isArray(t.atLevels) && t.forClasses === undefined)
    .map((t) => `traitLists: "${label(t)}": atLevels with no forClasses; every class picks from it at those levels (if only some classes do, write forClasses: [class ids]).`);
}

/**
 * A progression row's `hpGain` (E44, G-250) with no `addCon`: read as false. The shape itself is checked with the other
 * class fields (pack-format.mjs, classFieldNotes).
 */
function hpGainNotes(file) {
  const notes = [];
  for (const klass of entriesOf(file, 'classes')) {
    const rows = (Array.isArray(klass.progression) ? klass.progression : []).filter((r) => isObject(r) && hpGainOf(r) !== null && r.hpGain.addCon === undefined);
    if (rows.length > 0) notes.push(`classes: "${label(klass)}": hpGain on ${rows.length} progression row${rows.length === 1 ? '' : 's'} has no addCon; it is read as false (the CON modifier isn't added).`);
  }
  return notes;
}

/** The challenge a progression row asks for (`challenge`, #2641): words, on a row with a whole level. */
function challengeNotes(file) {
  return entriesOf(file, 'classes').flatMap((klass) =>
    (Array.isArray(klass.progression) ? klass.progression : [])
      .filter((row) => isObject(row) && row.challenge !== undefined && (!isText(row.challenge) || challengeAt(klass, row.level) === null))
      .map((row) => `classes: "${label(klass)}": level ${row.level ?? '?'} challenge should be the book's words on what must be won for that level; none is shown.`),
  );
}

/** Every level-up note of one pack file. */
export function levelUpNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  for (const rules of entriesOf(file, 'rulesSets')) {
    const where = `rulesSets: "${label(rules)}"`;
    notes.push(...xpNotes(where, rules.xp), ...gateNotes(where, rules.levelUp));
  }
  return [...notes, ...mentorNotes(file), ...abilityByLevelNotes(file), ...runeRollNotes(file), ...languageLevelNotes(file), ...traitLevelNotes(file), ...traitAskNotes(file), ...hpGainNotes(file), ...challengeNotes(file)];
}
