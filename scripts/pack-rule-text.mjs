// The pack checker's rules for rule text set out like the book (docs/design/rulings/dec-rule-text-blocks-2026-11-13.md,
// pf-18 and pf-18a): one shared function, `ruleTextCheck`, validates a value wherever a pack may carry rule text — a
// place rule's `text`, an area's `gm.text`, a GM section's `text` (pf-18b), a procedure step's `text` (on a place, a
// rules set, a mode or its camp), and a class's or a kindred's trait note, `abilities[].note` (tfb-5, 2026-11-19; also
// a kindred's `optionalAbilities.abilities[].note`), and a common player action's rule, `exploration.playerActions[].text`
// (d5-16, 2026-11-20), and a class's or a kindred's `spread` and `afterLevel[].text` (FX2-10, #751),
// and a patron's and a trait-list entry's `spread` (#1830), and a light type's `rule.text` (#2463), and a spell's words (#2094: warnings only). A trait note's and an action's links stay with the town check, which reads every string in a
// pack, so their links are not said twice; everything else is checked here by the one rule.
// It reads the value the way the app does (src/modules/library/ruleText.ts):
//   errors    whatever the reader leaves out (a value that is neither words nor { blocks }, a block with no known
//             marker or two, a block missing what it requires, a box inside a box, a list item that isn't words …); and
//             `sub` (the small arrow) or `asPrinted` (a lead with no mark at its end) where the app reads neither (#2415)
//   warnings  no blocks at all ({ blocks: [] }: the app shows nothing); a source block that isn't the last; an empty title (a table's or a box's); a tableRef naming no table in
//             this pack, and a link naming nothing in this pack (either may live in another attached pack); a link of
//             a kind no link may name
// And the book's bold, italic and underlined words (`[[mark:b|words]]`, #2365), in every text of the pack (styleMarkErrors):
// a mark the app can't read, or one where none may stand, is an error.
// A plain string is always valid; only its links and its marks are checked. Links elsewhere in a pack stay with the town check
// (scripts/pack-town.mjs), which leaves these four fields to this one (RULE_TEXT_PATH), so nothing is said twice.
//
// Used by scripts/pack-format.mjs (warnings) and scripts/check-pack.mjs (errors, exit 1); tested in
// scripts/pack-rule-text.test.mjs with invented packs.
import { startsUnidentified } from '../src/modules/characters/play.ts';
import { LINK_KINDS, STYLE_KIND, STYLES, linksIn, markNodes, nodeWords, plainLinks } from '../src/modules/library/linkMarks.ts';
import { isRuleTextBlocks, readRuleText } from '../src/modules/library/ruleText.ts';
import { lightRuleFields } from './pack-light-rules.mjs';
import { entriesWithSpread, takesAfterLevel } from './pack-spread.mjs';
import { PART_OF } from './pack-town.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const list = (value) => (Array.isArray(value) ? value : []);

/** What a pack carries that a link or a tableRef may name: its own id, and its ids by link kind. */
export function ruleTextContext(file) {
  const ids = {};
  for (const [kind, part] of Object.entries(PART_OF)) ids[kind] = new Set(list(file?.[part]).filter((e) => isObject(e) && isText(e.id)).map((e) => e.id.trim()));
  return { own: isObject(file?.meta) && isText(file.meta.id) ? file.meta.id.trim() : '', ids };
}

/** Every string inside a value with its path ("locations[0].gm.text.blocks[2].p"). */
function stringsIn(value, path, out = []) {
  if (typeof value === 'string') out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => stringsIn(v, `${path}[${i}]`, out));
  else if (isObject(value)) for (const [k, v] of Object.entries(value)) stringsIn(v, `${path}.${k}`, out);
  return out;
}

/** The link notes for one text: a kind no link may name, or a link to this pack naming nothing in it. */
function linkWarnings(path, value, ctx) {
  const warnings = [];
  for (const [at, text] of stringsIn(value, path)) {
    if (!text.includes('[[')) continue;
    for (const link of linksIn(text)) {
      if (!LINK_KINDS.includes(link.kind)) warnings.push(`${at}: the link [[${link.kind}:${link.id}|${link.label}]] names "${link.kind}", which isn't a kind a link may name (${LINK_KINDS.join(', ')}).`);
      else if (link.kind !== 'rule' && (!link.packId || link.packId === ctx.own) && !ctx.ids[link.kind]?.has(link.id)) {
        warnings.push(`${at}: the link to ${link.kind} "${link.id}" names nothing in this pack (fine if another attached pack has it); the app shows "${link.label}" as plain text.`);
      }
    }
  }
  return warnings;
}

/** The warnings a list of raw blocks gets: a source not last (top level only), an empty title, a tableRef naming nothing. */
function blockWarnings(path, blocks, ctx, top) {
  const warnings = [];
  blocks.forEach((block, i) => {
    if (!isObject(block)) return;
    const at = `${path}[${i}]`;
    if (top && 'source' in block && blocks.slice(i + 1).some(isObject)) warnings.push(`${at}: a source block should be the last block; the app shows the source last.`);
    if (isObject(block.table) && typeof block.table.title === 'string' && !block.table.title.trim()) warnings.push(`${at}: the table's title is empty.`);
    if (Array.isArray(block.box)) {
      if (typeof block.title === 'string' && !block.title.trim()) warnings.push(`${at}: the box's title is empty; leave it out for a box with no title.`);
      warnings.push(...blockWarnings(`${at}.box`, block.box, ctx, false));
    }
    if (isText(block.tableRef) && !ctx.ids.table.has(block.tableRef.trim())) warnings.push(`${at}: tableRef "${block.tableRef.trim()}" names no table in this pack (fine if another attached pack has it).`);
  });
  return warnings;
}

/** The one field where the small arrow is drawn: a place's book text. */
const BOOK_TEXT = /^locations\[\d+\]\.gm\.text\.blocks/;

/** The errors of the small arrow and of a lead as printed (#2415) where the app reads neither; a wrong value is the reader's to name. */
function printedMarkErrors(path, blocks) {
  return blocks.flatMap((block, i) => {
    if (!isObject(block)) return [];
    const at = `${path}[${i}]`;
    const errors = [];
    if ('asPrinted' in block && !('lead' in block)) errors.push(`${at}: asPrinted is read on a lead only; leave it out here.`);
    if ('sub' in block && !('h' in block)) {
      if (!('lead' in block) && !('p' in block)) errors.push(`${at}: sub (the small arrow) is read on a lead or a p only; leave it out here.`);
      else if (!BOOK_TEXT.test(path)) errors.push(`${at}: sub (the small arrow) is read in a place's book text (gm.text) only; leave it out here.`);
      else if (block.aloud === true) errors.push(`${at}: read-aloud words have no arrow; leave out sub, or aloud.`);
    }
    return [...errors, ...(Array.isArray(block.box) ? printedMarkErrors(`${at}.box`, block.box) : [])];
  });
}

/**
 * The shared check for one rule text at `path` (as the town check writes paths: "locations[0].gm.text"): `{ errors,
 * warnings }`. `ctx` is ruleTextContext(file). Never throws on odd input.
 */
export function ruleTextCheck(value, path, ctx, { links = true } = {}) {
  // No text: absent, or null (as before this reader).
  if (value === undefined || value === null) return { errors: [], warnings: [] };
  const { leftOut } = readRuleText(value);
  const errors = leftOut.map((line) => `${path}: ${line}`);
  const warnings = [];
  // The one test of rule text in blocks, the screens' too (isRuleTextBlocks): anything else was an error above.
  if (isRuleTextBlocks(value)) {
    if (value.blocks.length === 0) warnings.push(`${path}: has no blocks; the app shows nothing. Leave the text out, or give it blocks.`);
    warnings.push(...blockWarnings(`${path}.blocks`, value.blocks, ctx, true));
    errors.push(...printedMarkErrors(`${path}.blocks`, value.blocks));
  }
  if (links && (typeof value === 'string' || isRuleTextBlocks(value))) warnings.push(...linkWarnings(path, value, ctx));
  return { errors, warnings };
}

/**
 * Every ability of a class and of a kindred, as { path, ability }: its `abilities`, a kindred's
 * `optionalAbilities.abilities`, and the abilities a `byOption` choice gives either.
 */
export function abilitiesIn(file) {
  if (!isObject(file)) return [];
  const found = [];
  const add = (path, abilities) => list(abilities).forEach((ability, j) => isObject(ability) && found.push({ path: `${path}.abilities[${j}]`, ability }));
  for (const part of ['classes', 'races']) {
    list(file[part]).forEach((entry, i) => {
      if (!isObject(entry)) return;
      add(`${part}[${i}]`, entry.abilities);
      if (part === 'races' && isObject(entry.optionalAbilities)) add(`${part}[${i}].optionalAbilities`, entry.optionalAbilities.abilities);
      // A choice's abilities (`byOption`, cs-5 and of-3): read by the app as any other trait once that choice is made.
      if (isObject(entry.byOption)) for (const [key, change] of Object.entries(entry.byOption)) if (isObject(change)) add(`${part}[${i}].byOption["${key}"]`, change.abilities);
    });
  }
  return found;
}

/** Every trait note a pack carries, as [path, value] (tfb-5). A plain string is always valid; `{ blocks }` takes pf-18's shape. */
export const traitNoteFields = (file) => abilitiesIn(file).flatMap(({ path, ability }) => (ability.note === undefined ? [] : [[`${path}.note`, ability.note]]));

/**
 * What a skill does, where a pack writes it in blocks (#1838), as [path, value]: a rules set's `skills[].notes` and a
 * class's `skills.notes.<code>`. Plain words are always valid; a class's value that is neither is pack-additions.mjs's note.
 */
export function skillNoteFields(file) {
  if (!isObject(file)) return [];
  const fields = [];
  const add = (path, value) => typeof value === 'object' && value !== null && fields.push([path, value]);
  list(file.rulesSets).forEach((rules, i) => list(isObject(rules) ? rules.skills : null).forEach((skill, j) => isObject(skill) && add(`rulesSets[${i}].skills[${j}].notes`, skill.notes)));
  list(file.classes).forEach((entry, i) => {
    const notes = isObject(entry) && isObject(entry.skills) ? entry.skills.notes : null;
    if (isObject(notes)) for (const [code, value] of Object.entries(notes)) add(`classes[${i}].skills.notes.${code}`, value);
  });
  return fields;
}

/**
 * Every player action's rule a pack carries, as [path, value] (d5-16): a rules set's
 * `exploration.playerActions[].text`, and a place's own (`locations[].playerActions[].text`; SC4 of the scene loop,
 * #912), in the same shape. A plain string is always valid; `{ blocks }` takes pf-18's shape.
 */
export function playerActionTextFields(file) {
  if (!isObject(file)) return [];
  const fields = [];
  list(file.rulesSets).forEach((rules, i) => {
    const actions = isObject(rules) && isObject(rules.exploration) ? list(rules.exploration.playerActions) : [];
    actions.forEach((action, j) => isObject(action) && action.text !== undefined && fields.push([`rulesSets[${i}].exploration.playerActions[${j}].text`, action.text]));
  });
  list(file.locations).forEach((place, i) => {
    const actions = isObject(place) ? list(place.playerActions) : [];
    actions.forEach((action, j) => isObject(action) && action.text !== undefined && fields.push([`locations[${i}].playerActions[${j}].text`, action.text]));
  });
  return fields;
}

/** Every rule text a pack carries, as [path, value]: the four fields wherever 07 allows them (pf-18, pf-18b, pf-14). */
export function ruleTextFields(file) {
  if (!isObject(file)) return [];
  const fields = [];
  const steps = (path, procedure) => list(procedure).forEach((step, i) => isObject(step) && step.text !== undefined && fields.push([`${path}.procedure[${i}].text`, step.text]));
  list(file.locations).forEach((place, i) => {
    if (!isObject(place)) return;
    list(place.rules).forEach((rule, j) => isObject(rule) && rule.text !== undefined && fields.push([`locations[${i}].rules[${j}].text`, rule.text]));
    if (isObject(place.gm) && place.gm.text !== undefined) fields.push([`locations[${i}].gm.text`, place.gm.text]);
    if (isObject(place.gm)) list(place.gm.sections).forEach((section, j) => isObject(section) && section.text !== undefined && fields.push([`locations[${i}].gm.sections[${j}].text`, section.text]));
    steps(`locations[${i}]`, place.procedure);
  });
  list(file.rulesSets).forEach((rules, i) => {
    if (!isObject(rules)) return;
    steps(`rulesSets[${i}]`, rules.procedure);
    const modes = isObject(rules.exploration) ? list(rules.exploration.modes) : [];
    modes.forEach((mode, k) => {
      if (!isObject(mode)) return;
      steps(`rulesSets[${i}].exploration.modes[${k}]`, mode.procedure);
      if (isObject(mode.camp)) steps(`rulesSets[${i}].exploration.modes[${k}].camp`, mode.camp.procedure);
    });
  });
  return fields;
}

/**
 * The spread fields (fx2-19, fx2-23; FX2-10, #751; #1830), as [path, value]: the `spread` of each entry that takes one,
 * and each `afterLevel[].text` of a class and a kindred. Their links stay with the town check; their levels are scripts/pack-spread.mjs's.
 */
export function spreadTextFields(file) {
  return entriesWithSpread(file).flatMap(({ part, path, entry }) => [
    ...(entry.spread !== undefined ? [[`${path}.spread`, entry.spread]] : []),
    ...(takesAfterLevel(part) ? list(entry.afterLevel) : []).flatMap((after, j) => (isObject(after) && after.text !== undefined ? [[`${path}.afterLevel[${j}].text`, after.text]] : [])),
  ]);
}

/**
 * A spell's words, as [path, value] (#2094): its `notes` and its reversed form's `text`, each written once or for each
 * class (its `blurb`, one line of words: scripts/pack-format.mjs).
 * What the reader leaves out of them is a warning, not an error: such a pack was always imported.
 */
export function spellNoteFields(file) {
  if (!isObject(file)) return [];
  const byClass = (path, value) => (isObject(value) && !isRuleTextBlocks(value) ? Object.entries(value).map(([key, own]) => [`${path}.${key}`, own]) : value === undefined ? [] : [[path, value]]);
  return list(file.spells).flatMap((spell, i) => (isObject(spell) ? [...byClass(`spells[${i}].notes`, spell.notes), ...(isObject(spell.reversed) ? byClass(`spells[${i}].reversed.text`, spell.reversed.text) : [])] : []));
}

const STYLE_START = `[[${STYLE_KIND}`;
/** The fields that hold a name, a title, a heading, a lead, a label, a group, a source, a table's heads or die, or an id: words
 * with one look of their own, or words the app compares. The app sends players such words with no mark. */
const NO_STYLE = /^(?:name|names|title|label|lead|h|heading|group|source|columns|die|hoard|key|id|ids)$|[a-z](?:Name|Title|Id|Ids|Ref|Refs)$/;
/** The field a path ends in ("locations[0].gm.text.blocks[2].list[1]" gives "list"). */
const fieldOf = (path) => path.replace(/(?:\[\d+\])+$/, '').replace(/^.*\./, '');

/** The true names a pack keeps from players until the GM tells them: each magic item's, and each item's that starts unidentified. */
function trueNames(file) {
  const rulesSets = list(file.rulesSets).filter(isObject);
  const names = list(file.items).filter((item) => isObject(item) && startsUnidentified(item, rulesSets)).map((item) => item.name);
  const walk = (value) => {
    if (typeof value !== 'object' || value === null) return;
    if (isObject(value.magicItem)) names.push(value.magicItem.name);
    Object.values(value).forEach(walk);
  };
  walk(file);
  return [...new Set(names.filter(isText).map((name) => plainLinks(name).trim()).filter(Boolean))];
}

/** Finds a name in plain words as the app hides one: any case, any spaces, either apostrophe, never inside a longer word. */
const nameIn = (name) => new RegExp(`(?<![\\p{L}\\p{N}_])${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/['’]/g, "['’]").replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}_])`, 'giu');

/** What is wrong with the style marks of one text, each in words; `names` the true names no mark may cut. */
function styleFaults(text, names) {
  const faults = [];
  const edges = [];
  let words = '';
  const walk = (node, inside) => {
    if (typeof node === 'string') {
      const broken = node.indexOf(STYLE_START);
      if (broken >= 0) faults.push(`"${node.slice(broken, broken + 40)}" isn't a whole mark; write [[mark:b|words]], with no ], no | and no [[ in the words but a whole link's.`);
      words += node;
      return;
    }
    if (node.kind !== STYLE_KIND) {
      const before = words;
      (node.holds ?? []).forEach((held) => walk(held, 'a link'));
      words = before + nodeWords(node);
      return;
    }
    const own = nodeWords(node);
    const shown = `the mark on "${own.trim()}"`;
    if (inside) faults.push(`${shown} stands inside ${inside}; a mark may hold a link, and neither holds a mark.`);
    if (!STYLES.test(node.target)) faults.push(`${shown} has the letters "${node.target}"; they are b (bold), i (italic) and u (underline), each once and in that order.`);
    if (!own.trim()) faults.push(`the mark [[mark:${node.target}|]] has no words.`);
    else if (own !== own.trim()) faults.push(`${shown} starts or ends with a space; write the space outside the mark.`);
    if ((node.holds ?? []).some((held) => typeof held === 'string' && held.includes('|'))) faults.push(`${shown} has a | in its words.`);
    edges.push(words.length);
    (node.holds ?? []).forEach((held) => walk(held, 'a mark'));
    edges.push(words.length);
  };
  markNodes(text).forEach((node) => walk(node, ''));
  for (const name of names) {
    for (const found of words.matchAll(nameIn(name))) {
      if (edges.some((at) => at > found.index && at < found.index + found[0].length)) faults.push(`a mark cuts the true name "${name}"; put the whole name inside one mark, or outside all.`);
    }
  }
  return [...new Set(faults)];
}

/** The errors of the book's bold, italic and underlined words (#2365), in every text of the pack. */
export function styleMarkErrors(file) {
  if (!isObject(file)) return [];
  const marked = Object.entries(file).flatMap(([part, value]) => stringsIn(value, part)).filter(([, text]) => text.includes(STYLE_START));
  if (marked.length === 0) return [];
  const names = trueNames(file);
  return marked.flatMap(([path, text]) => [
    ...(NO_STYLE.test(fieldOf(path)) ? [`${path}: a mark for bold, italic or underline has no place in a name, a title, a heading, a lead, a label, a group, a source, a table's heads or die, or an id; write the words alone.`] : []),
    ...styleFaults(text, names).map((fault) => `${path}: ${fault}`),
  ]);
}

const BROKEN_LINK = /\[\[(?!mark:)[A-Za-z]+:/;

/** The warnings for a link that is typed wrongly, in every text of the pack: what is left once the whole links are read.
 *  A broken mark for bold, italic or underline is styleMarkErrors'. */
export function brokenLinkNotes(file) {
  if (!isObject(file)) return [];
  return Object.entries(file).flatMap(([part, value]) => stringsIn(value, part)).flatMap(([path, text]) => {
    const left = plainLinks(text);
    const at = left.search(BROKEN_LINK);
    return at < 0 ? [] : [`${path}: "${left.slice(at, at + 40)}" isn't a whole link; write [[kind:id|words]]. Players could read a part of it.`];
  });
}

/** Every rule text in the file, and every style mark and broken link, checked: `{ errors, warnings }`. */
export function ruleTextFileCheck(file) {
  const ctx = ruleTextContext(file);
  const errors = styleMarkErrors(file);
  const warnings = brokenLinkNotes(file);
  for (const [path, value] of ruleTextFields(file)) {
    const found = ruleTextCheck(value, path, ctx);
    errors.push(...found.errors);
    warnings.push(...found.warnings);
  }
  for (const [path, value] of [...traitNoteFields(file), ...skillNoteFields(file), ...playerActionTextFields(file), ...spreadTextFields(file), ...lightRuleFields(file)]) {
    const found = ruleTextCheck(value, path, ctx, { links: false });
    errors.push(...found.errors);
    warnings.push(...found.warnings);
  }
  for (const [path, value] of spellNoteFields(file)) {
    const found = ruleTextCheck(value, path, ctx, { links: false });
    warnings.push(...found.errors.map((line) => `${line} (the spell's page leaves it out)`), ...found.warnings);
  }
  return { errors, warnings };
}

/** The warnings alone, for scripts/pack-format.mjs. */
export const ruleTextNotes = (file) => ruleTextFileCheck(file).warnings;

/** The errors alone, for scripts/check-pack.mjs. */
export const ruleTextErrors = (file) => ruleTextFileCheck(file).errors;
