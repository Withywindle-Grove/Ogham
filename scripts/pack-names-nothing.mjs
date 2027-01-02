// The pack checker's note on an id that names nothing (#2094, point 1; 07 §13, References between packs): a stat block, a
// table, an item, a spell or a person that an entry names by a plain id, a table named by `tableRef`, and a spell list
// that a spell's `lists` names, when the pack has no such entry (an old id in an entry's `replaces` counts as one). The
// app then opens nothing there, and says nothing.
//   nothingNamedNotes       one file alone. A pack that requires another says nothing here: the entry may be in that pack.
//   nothingNamedStackNotes  such a pack, against every pack of the stack; and a `<pack>:<id>` of another pack.
// A field that another check reads is left to it (SAID below, and every rule text: scripts/pack-rule-text.mjs), so
// nothing is said twice. Notes only: the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-names-nothing.test.mjs.
import { lightRuleFields } from './pack-light-rules.mjs';
import { playerActionTextFields, ruleTextFields, skillNoteFields, spellNoteFields, spreadTextFields, traitNoteFields } from './pack-rule-text.mjs';
import { requiredIds } from './pack-today-shapes.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (file, part) => (isObject(file) && Array.isArray(file[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
const metaId = (file) => (isText(file?.meta?.id) ? file.meta.id.trim() : '');

/** The fields read, wherever they sit in an entry: the part each names, and the words for one. */
const FIELDS = {
  statBlockId: ['statBlocks', 'a stat block'],
  statBlockIds: ['statBlocks', 'a stat block'],
  tableId: ['tables', 'a table'],
  tableRef: ['tables', 'a table'],
  itemId: ['items', 'an item'],
  spellId: ['spells', 'a spell'],
  npcId: ['npcs', 'a person'],
};

/** Where another check says it already, in one file and in a stack, by the path with its indexes left out. */
const SAID = [
  /^locations\.encounterCheck\.tableId$/, // pack-additions
  /^locations\.gm\.text\./, // pack-book-marks
  /^tables\.rows\.tableId$/, // pack-additions
  /^gmReference\.entries\.tableId$/, // pack-additions (a rules set's own panels: nobody, so here)
  /^rulesSets\.encounterSequence\.tableId$/, // pack-encounter-sequence
  /^rulesSets\.pursuit\.parts\.tableId$/, // pack-encounters
  /^npcs\.holds\.itemId$/, // pack-ruled-fields
  /^items\.weapon\.modes\.list\.draws\.itemId$/, // pack-weapon-modes
  /^startingKits\./, // pack-creation; the stack's walk of references
  /^traitLists\.entries\.(items|abilities)\./, // the same two
  /^shops\.stock\./, // pack-town; the stack's walk of references
];

/** Said already for a pack that requires no other; for one that does, only the stack's notes here say it. */
const SAID_ALONE = [
  /^rulesSets\.(byOption\..+\.)?startingEquipment\./, // pack-creation
  /^traitLists\.entries\.spells\./, // pack-additions
];

/** Never read here: `tableId` in an option's choice (pack-spell-books), and parts whose ids may be another pack's. */
const LEFT_OUT = /^(options|overlays|premades|patches)\./;

/** Where the app does not find an entry by its old id: a table's rows, a treasure line's item, a reference panel's table and a hit's (rowLinks.ts, hoard.ts, GmReference.tsx, SceneTime.tsx). */
const EXACT = /^tables\.rows\.|\.treasure\.itemId$|\.gmReference\.entries\.tableId$|\.onHit\.tableId$/;

/**
 * Every id in a file that a field of FIELDS names, less those another check reads: `{ at, part, kind, id, pack, exact,
 * alone, until }`. `alone`: said already for one file. `until`: another check says it once there are 'several' files, or
 * a 'stack'.
 */
function namedIds(file) {
  const ruleTexts = new Set([...ruleTextFields(file), ...traitNoteFields(file), ...skillNoteFields(file), ...playerActionTextFields(file), ...spreadTextFields(file), ...spellNoteFields(file), ...lightRuleFields(file)].map(([path]) => path));
  const found = [];
  const add = (at, field, value, plain) => {
    const [part, kind] = FIELDS[field];
    // Another pack's (`<pack>:<id>`): a `tableRef`, and a treasure line's `itemId`, which the app finds by either form
    // (hoardSettingOf). "byseason" is the old way of a season's table (pack-exploration.mjs).
    const cross = field === 'tableRef' || (field === 'itemId' && /\.treasure\.itemId$/.test(plain)) ? /^([^:\s]+):(\S+)$/.exec(value.trim()) : null;
    if (value.trim().toLowerCase() !== 'byseason') {
      // A place's check: its shape, and its table once several files are given, are pack-today-shapes.mjs's.
      const check = plain === 'locations.encounterCheck.tableRef';
      if (check && !cross) return;
      const until = check || plain.startsWith('spells.conjures.') ? 'several' : '';
      found.push({ at, part, kind, id: cross ? cross[2] : value.trim(), pack: cross ? cross[1] : '', exact: EXACT.test(plain), alone: SAID_ALONE.some((said) => said.test(plain)), until });
    }
  };
  const walk = (value, path, plain, where) => {
    if (ruleTexts.has(path)) return;
    if (Array.isArray(value)) return value.forEach((v, i) => walk(v, `${path}[${i}]`, plain, where));
    if (!isObject(value)) return;
    for (const [key, inner] of Object.entries(value)) {
      const [at, field] = [`${path}.${key}`, `${plain}.${key}`];
      if ([LEFT_OUT, ...SAID].some((said) => said.test(`${field}${Object.hasOwn(FIELDS, key) ? '' : '.'}`))) continue;
      if (Object.hasOwn(FIELDS, key)) for (const id of (Array.isArray(inner) ? inner : [inner]).filter(isText)) add(`${where}: ${at.slice(at.indexOf('].') + 2)}`, key, id, field);
      walk(inner, at, field, where);
    }
  };
  for (const part of Object.keys(isObject(file) ? file : {}).filter((key) => key !== 'meta')) {
    if (Array.isArray(file[part])) file[part].forEach((entry, i) => isObject(entry) && walk(entry, `${part}[${i}]`, part, `${part}: "${label(entry)}"`));
  }
  for (const spell of listOf(file, 'spells')) {
    if (isObject(spell.lists)) for (const id of Object.keys(spell.lists)) found.push({ at: `spells: "${label(spell)}": lists`, part: 'spellLists', kind: 'a spell list or a class', id: id.trim(), pack: '' });
  }
  // With a stack, the one walk of references says these (packReferences).
  for (const list of listOf(file, 'spellLists')) {
    for (const level of listOf(list, 'levels')) for (const id of Array.isArray(level.spells) ? level.spells.filter(isText) : []) found.push({ at: `spellLists: "${label(list)}": level ${level.level ?? '?'}`, part: 'spells', kind: 'a spell', id: id.trim(), pack: '', until: 'stack' });
  }
  return found;
}

/** The spell lists a file's classes read. */
const listsRead = (file) => listOf(file, 'classes').flatMap(({ spellcasting: casting }) => (isObject(casting) ? [casting.listId, isObject(casting.known) ? casting.known.listId : null].flat() : [])).filter(isText).map((id) => id.trim());

/**
 * Whether a part of these files holds an entry of this id, as the app finds one: by an old id in `replaces` too, unless
 * the field is read as written (`exact`). A capital letter counts.
 */
function finder(files) {
  const known = new Map();
  const ids = (part, key) => files.flatMap((file) => listOf(file, part).flatMap((e) => e[key])).filter(isText).map((id) => id.trim());
  return (part, id, exact) => {
    if (!known.has(part)) {
      // A spell's `lists` may name a class (07, spells), or a list a class reads that has no entry of its own.
      const now = new Set([...ids(part, 'id'), ...(part === 'spellLists' ? [...ids('classes', 'id'), ...ids('classes', 'replaces'), ...files.flatMap(listsRead)] : [])]);
      const ever = new Set([...now, ...ids(part, 'replaces')]);
      known.set(part, { now, ever });
    }
    return known.get(part)[exact ? 'now' : 'ever'].has(id);
  };
}

/** One file's ids that name nothing in it; none for a pack that requires another (the stack says it). */
export function nothingNamedNotes(file, { several = false, stacked = false } = {}) {
  if (!isObject(file) || requiredIds(file).length > 0) return [];
  const has = finder([file]);
  const later = { several, stack: stacked };
  const said = ({ alone, until }) => alone || later[until] === true;
  return [...new Set(namedIds(file).filter((n) => !said(n) && (!n.pack || n.pack === metaId(file)) && !has(n.part, n.id, n.exact)).map(({ at, kind, id }) => `${at} names "${id}", which isn't ${kind} in this pack (fine if another attached pack has it).`))];
}

/**
 * What only the stack shows: the ids of a pack that requires another, and each one named in another pack. An old id of
 * another pack is left to the stack's check of renamed ids.
 */
export function nothingNamedStackNotes(files) {
  const anywhere = finder(files);
  const inPack = new Map(files.map((file) => [metaId(file), finder([file])]));
  return files.flatMap((file) => {
    const waits = requiredIds(file).length > 0;
    const others = finder(files.filter((other) => other !== file));
    return [...new Set(namedIds(file).flatMap(({ at, part, kind, id, pack, exact, until }) => {
      if (until) return [];
      const lead = `${metaId(file) || '(no id)'}: ${at}`;
      if (pack && pack !== metaId(file)) {
        if (!inPack.has(pack)) return [`${lead} names pack "${pack}", which isn't in this stack.`];
        return inPack.get(pack)(part, id) ? [] : [`${lead} names "${id}", which isn't ${kind} in pack "${pack}".`];
      }
      return !waits || anywhere(part, id, exact) || others(part, id) ? [] : [`${lead} names "${id}", which isn't ${kind} in any pack of this stack.`];
    }))];
  });
}
