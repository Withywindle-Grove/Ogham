// Format checks for three fields the app now reads (ruled 2026-11-12 and 2026-11-13):
// - a place's rule's `id` (letters and digits joined by single dashes or underscores: the GM's eye is kept under it)
//   and its `gmOnly` (pf-12d; `locations[].rules[]`, the rule shape of pf-12): true or false, and a
//   warning when a rule kept for the GM also carries a `button`; and its `button` (pf-12e): words, or { icon, words? },
//   with a note for an icon the app's set doesn't have;
// - an encounter check's `name` (rp-6; `locations[].encounterCheck.name`): words when given; absent is fine (the app
//   says "Encounter check"); its `none` (G-27, dg-1): a warning when it isn't true, or when a chance, tableId,
//   tableRef, every or byTrack stands beside it;
// - a creature's `count` on a place's `contents` line that a fight can't keep (#2074): a note;
// - a coin's `unitName` and `pluralName` (pf-17; `rulesSets[].currency[]`): words when given, a warning when one comes
//   without the other (the app uses them only together), an error for a key listed twice in one list, and a warning for
//   a `metal` the app doesn't know (PKT3, #1868);
// - an item category's `singular` and an item's `looks` (K22, ⚑ 4 and ⚑ 5, 2026-11-22): words when given, else a warning;
// - an item that starts unidentified or cursed: its neutral id, and the scan of every field a player's device gets for
//   words of its truth and leak words (2026-11-22, widened by A-D13 and A-D14, #366; scripts/pack-hidden-scan.mjs): warnings;
// - an item's `charges.unit` and `charges.units` (G-233, dg-5, dg-18): words when given, and a unit that doesn't end in
//   "s" (a plural, or an uncountable word, given as the unit), else a warning;
// - a person's `holds` (G-228, dg-10, dg-15): an item it can't find, a qty that isn't whole and 1 or more, an item held by
//   two people, a line's magic item as a treasure row's (F1's rest, #308) (warnings), and a person with holds whom no
//   place names (a note);
// - a hazard's `row` that is no row of its place, or that two hazards of one place share (PF10, #1653;
//   scripts/pack-pf10-hazard-row.mjs): errors;
// - a map's numbered places with no pin (#2389; scripts/pack-map-pins.mjs): notes;
// - a hidden way's `rows`, the lines of the book that describe it (BT7, #2437; scripts/pack-way-rows.mjs): notes;
// - a picture in a place's text and a level's two pictures (#2046; scripts/pack-level-pictures.mjs): errors, a warning, notes;
// - a patron's `spread` with words of its `cult` (an error), a `spread` that differs from the fields beside it (a note), a
//   class's `restrictions` that isn't a list of lines (a warning) (#1830; scripts/pack-printed-entry.mjs);
// - the advanced spell-book rule's table and columns (#2094; scripts/pack-spell-books.mjs): errors, a note.
// - a limit on the gender of a class or a kindred (Francis, 2026-12-30; scripts/pack-gender-limits.mjs): errors, warnings.
// Each finding has a level, error, warning or note; the checker prints them among its format notes, each starting "Error:",
// "Warning:" or "Note:". An error makes the command exit 1 (check-pack.mjs; the lead's ruling, 2026-11-13); a warning alone
// doesn't. A pack that uses none of the three gets nothing from here.

import { keptCount } from '../src/modules/expedition/encounterPlay.ts';
import { SET_ICON_NAMES } from '../src/ui/iconSet.ts';
import { COIN_METALS } from '../src/modules/inventory/coinWords.ts';
import { startsUnidentified } from '../src/modules/characters/play.ts';
import { packReferences } from '../src/modules/library/packReferences.ts';
import { magicItemNotes } from './pack-additions.mjs';
import { genderFindings } from './pack-gender-limits.mjs';
import { hiddenScanFindings } from './pack-hidden-scan.mjs';
import { pictureFindings } from './pack-level-pictures.mjs';
import { magicRowFindings } from './pack-magic-rows.mjs';
import { hazardRowFindings } from './pack-pf10-hazard-row.mjs';
import { printedEntryFindings } from './pack-printed-entry.mjs';
import { mapPinFindings } from './pack-map-pins.mjs';
import { spellBookFindings } from './pack-spell-books.mjs';
import { wayRowFindings } from './pack-way-rows.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file?.[part]) ? file[part].filter(isObject) : []);
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');

// A rule's `button` (pf-12e): words (which may name an icon of the app's set), or `{ icon, words? }` with an icon name
// and, when given, words. Absent or null is no button. An icon the app's set doesn't have is a note: the button then
// shows the generic mark with its words.
function buttonFindings(button, at) {
  if (button === undefined || button === null) return [];
  if (typeof button === 'string') return isText(button) ? [] : [{ level: 'error', text: `${at}: button should be words, or { "icon", "words" } (leave it out for no button).` }];
  if (!isObject(button) || !isText(button.icon)) return [{ level: 'error', text: `${at}: button should be words, or { "icon", "words" } with an icon name from the app's set.` }];
  const found = [];
  if (button.words !== undefined && !isText(button.words)) found.push({ level: 'error', text: `${at}: button.words should be words (leave it out and the rule's name is the button's label).` });
  if (!SET_ICON_NAMES.includes(button.icon)) found.push({ level: 'note', text: `${at}: button.icon "${button.icon}" isn't in the app's icon set (${SET_ICON_NAMES.join(', ')}); the button shows the generic mark with its words.` });
  return found;
}

/** What a check that comes due gives, so a "none" beside it contradicts itself (dg-1). */
const NONE_CONTRADICTS = ['chance', 'tableId', 'tableRef', 'every', 'byTrack'];

function placeFindings(file) {
  const found = [];
  for (const place of entriesOf(file, 'locations')) {
    const where = `locations: "${label(place)}"`;
    for (const rule of Array.isArray(place.rules) ? place.rules.filter(isObject) : []) {
      const at = `${where}, rule "${label(rule)}"`;
      // The GM's eye on a rule is kept under the rule's id, letters and digits joined by single dashes or underscores
      // (place_rule_switches.rule_id, dec-7 piece 3; review of #726): any other id could never be closed to players.
      if (rule.id !== undefined && !(typeof rule.id === 'string' && /^[A-Za-z0-9]+([-_][A-Za-z0-9]+)*$/.test(rule.id) && rule.id.length <= 120)) found.push({ level: 'error', text: `${at}: a rule's id is letters and digits joined by single dashes or underscores, at most 120 long (the GM couldn't close any other to players).` });
      if (rule.gmOnly !== undefined && typeof rule.gmOnly !== 'boolean') found.push({ level: 'error', text: `${at}: gmOnly is true or false (true keeps the rule from the players).` });
      if (rule.gmOnly === true && rule.button != null) found.push({ level: 'warning', text: `${at} is gmOnly but has a button: players would see a button for a rule they may never read.` });
      found.push(...buttonFindings(rule.button, at));
    }
    // A creature's count that a fight can't keep (#2074): its card then says none.
    for (const [i, line] of (Array.isArray(place.contents) ? place.contents : []).entries()) {
      if (!isObject(line) || line.count === undefined || keptCount(String(line.count).trim()) !== undefined) continue;
      found.push({ level: 'note', text: `${where}: contents line ${i + 1}: a fight can't keep the count "${line.count}"; write a whole number from 1 to 999 or dice ("1d4", "2d6+1", "1d4 × 10"; multiplied dice may roll 999 at most).` });
    }
    const check = place.encounterCheck;
    if (isObject(check) && check.name !== undefined && !isText(check.name)) found.push({ level: 'error', text: `${where}: encounterCheck.name should be words; leave it out and the app says "Encounter check".` });
    // A place with no encounters (G-27, dg-1): `"none": true`, with only a `note` and a `name` beside it.
    if (isObject(check) && check.none !== undefined) {
      if (check.none !== true) found.push({ level: 'warning', text: `${where}: encounterCheck.none should be true (leave it out for a check that comes due); the app reads this check as no check at all.` });
      const beside = NONE_CONTRADICTS.filter((key) => check[key] !== undefined && check[key] !== null);
      if (check.none === true && beside.length > 0) found.push({ level: 'warning', text: `${where}: encounterCheck says "none" but also gives ${beside.join(', ')}; a "none" check never comes due, so leave them out (or drop "none").` });
    }
  }
  return found;
}

function coinFindings(file) {
  const found = [];
  for (const rules of entriesOf(file, 'rulesSets')) {
    if (!Array.isArray(rules.currency)) continue;
    const where = `rulesSets: "${label(rules)}"`;
    const seen = new Set();
    const twice = new Set();
    for (const coin of rules.currency.filter(isObject)) {
      const name = isText(coin.key) ? coin.key : label(coin);
      const at = `${where}: currency "${name}"`;
      if (isText(coin.key)) {
        if (seen.has(coin.key)) twice.add(coin.key);
        seen.add(coin.key);
      }
      const shown = isText(coin.label) ? coin.label : name;
      const unit = coin.unitName !== undefined;
      const plural = coin.pluralName !== undefined;
      if (unit && !isText(coin.unitName)) found.push({ level: 'error', text: `${at}: unitName should be words (the name for one of "${shown}").` });
      if (plural && !isText(coin.pluralName)) found.push({ level: 'error', text: `${at}: pluralName should be words (the name for more than one of "${shown}").` });
      if (unit !== plural) {
        const [has, lacks] = unit ? ['a unitName', 'pluralName'] : ['a pluralName', 'unitName'];
        found.push({ level: 'warning', text: `${at} has ${has} and no ${lacks}; the app uses them only together, so it prints the label "${shown}" for every amount.` });
      }
      if (coin.metal !== undefined && !COIN_METALS.includes(coin.metal)) found.push({ level: 'warning', text: `${at}: metal ${JSON.stringify(coin.metal)} isn't one of ${COIN_METALS.join(', ')}; the coin's icon has no colour of its own.` });
    }
    for (const key of twice) found.push({ level: 'error', text: `${where}: currency lists the key "${key}" more than once; a purse keeps one amount per key.` });
  }
  return found;
}

// K22 (Francis, 2026-11-22, ⚑ 4 and ⚑ 5 of docs/plans/k22-reveal.md): an item category's `singular` (what an
// unidentified item of it reads as when it has no appearsAs) and an item's `looks` (the look line players see), each
// words when given. Absent is fine: the category's name as given, and no look line.
function unidentifiedFindings(file) {
  const found = [];
  for (const rules of entriesOf(file, 'rulesSets')) {
    for (const category of Array.isArray(rules.itemCategories) ? rules.itemCategories.filter(isObject) : []) {
      if (category.singular !== undefined && !isText(category.singular)) {
        found.push({ level: 'warning', text: `rulesSets: "${label(rules)}": itemCategories "${label(category)}": singular should be words (one of the category, "Ring"); without it an unidentified item reads as the category's name.` });
      }
    }
  }
  for (const item of entriesOf(file, 'items')) {
    if (item.looks !== undefined && !isText(item.looks)) {
      found.push({ level: 'warning', text: `items: "${label(item)}": looks should be words (what players see of it, "A plain band of old bronze."); it is left out.` });
    }
  }
  // A hidden or cursed item's neutral id and the scan of every field a player's device gets (A-D13, A-D14, #366).
  found.push(...hiddenScanFindings(file));
  return found;
}

// G-233 (dg-5, dg-18, dgb-3): an item's `charges.unit` ("portion") and `units` ("portions") name what its count counts.
// Each must be words (letters, with spaces, hyphens or apostrophes between them), as the app reads them
// (src/core/chargeUnit.ts); a unit ending in "s" is warned on, since it is likely a plural or a word like "oil" that isn't
// counted. The checker can't know every uncountable word: 07 says the rest (a unit is a countable word).
const UNIT_WORDS = /^\p{L}+(?:[ '’-]\p{L}+)*$/u;
function chargeUnitFindings(file) {
  const found = [];
  for (const item of entriesOf(file, 'items')) {
    if (!isObject(item.charges)) continue;
    const { unit, units } = item.charges;
    const at = `items: "${label(item)}": charges`;
    const words = (value) => typeof value === 'string' && UNIT_WORDS.test(value.trim());
    if (unit !== undefined && !words(unit)) {
      found.push({ level: 'warning', text: `${at}: unit should be one countable word ("portion"); the app says "charges" instead.` });
    } else if (unit !== undefined && /s$/i.test(unit.trim())) {
      found.push({ level: 'warning', text: `${at}: unit "${unit.trim()}" ends in "s"; give the word for one ("portion", not "portions"), and a countable word ("flask", not "oil").` });
    }
    if (units !== undefined && !words(units)) {
      found.push({ level: 'warning', text: `${at}: units should be words ("portions"); the app says the unit plus "s" instead.` });
    }
    if (units !== undefined && unit === undefined) {
      found.push({ level: 'warning', text: `${at}: units comes without a unit; the app reads units only with a unit, so it says "charges".` });
    }
  }
  return found;
}

// G-228 (dg-10, dg-15; #192): what a person carries, `npcs[].holds`, each line one item (`itemId` in this pack, or
// `itemRef` "<pack>:<item id>"), `qty` a whole number of 1 or more (1 if left out) and the book's `note`. Warnings: an
// item this pack doesn't have (an itemRef to another pack is checked only with that pack given too, `holdsRefNotes`), a
// line naming no item and written as no treasure entry (AS-T4: `text`, `value`, `coins`), a qty that isn't whole and 1
// or more, holds that isn't a list, an item with a hidden truth held by two people (a held thing has one home; AS-T3: a
// common thing several people hold is not). A note: a person with holds whom no place's `playerView.people` names (the app shows her nowhere).
const MISSING_SEEN = 'the GM sees "One thing she carries isn’t in your packs."';
/**
 * Each held line's item, read with the one walk (packReferences, A-D10): `Map<"<person index>:<line index>", { pack, id, ref }>`
 * (pack null: this pack's itemId). A line naming no item has no entry. The indexes are the lists' own, so a line that isn't
 * an object still counts.
 */
function heldItems(file) {
  const held = new Map();
  for (const r of packReferences(file)) {
    const [part, person, field, line] = r.path;
    if (part !== 'npcs' || field !== 'holds') continue;
    held.set(`${person}:${line}`, { pack: r.pack ?? null, id: r.id, ref: String(r.path.reduce((at, key) => at?.[key], file)).trim() });
  }
  return held;
}
const itemIdsOf = (file) => new Set(entriesOf(file, 'items').flatMap((item) => (isText(item.id) ? [item.id.trim()] : [])));
const metaIdOf = (file) => (isText(file?.meta?.id) ? file.meta.id.trim() : null);
/** A held line written as a treasure entry (AS-T4): words, a value or coins, and no item. */
const isTreasureLine = (line) => isObject(line) && (isText(line.text) || line.value !== undefined || line.coins !== undefined);

/**
 * The held lines that give one thing a second home (dg-15), as `Map<"<person index>:<line index>", first holder>`. Only a
 * thing with a hidden truth has one home (AS-T3): its item starts unidentified or cursed (read with `rulesSets`), or a
 * line naming it carries a `magicItem`; a common thing several people hold is said nothing about. `findItem(pack, id)`
 * gives the item when it can be seen (pack null: this pack's own), else undefined.
 */
function secondHomes(file, findItem, rulesSets) {
  const own = metaIdOf(file);
  const lines = new Map();
  for (const [key, item] of heldItems(file)) {
    const [n, i] = key.split(':').map(Number);
    const ours = item.pack === null || item.pack === own;
    const thing = `${ours ? '' : item.pack}:${item.id}`;
    const line = { key, person: label(file.npcs[n]), magic: file.npcs[n].holds[i].magicItem !== undefined, item: findItem(ours ? null : item.pack, item.id) };
    lines.set(thing, [...(lines.get(thing) ?? []), line]);
  }
  const homes = new Map();
  for (const held of lines.values()) {
    const truth = held.some((l) => l.magic) || (held[0].item !== undefined && startsUnidentified(held[0].item, rulesSets));
    if (!truth) continue;
    for (const l of held.slice(1)) if (l.person !== held[0].person) homes.set(l.key, held[0].person);
  }
  return homes;
}
const ownItemFinder = (file) => {
  const items = new Map(entriesOf(file, 'items').filter((item) => isText(item.id)).map((item) => [item.id.trim(), item]));
  return (pack, id) => (pack === null ? items.get(id) : undefined);
};
const twoHomesText = (at, ref, first) => `${at}: holds "${ref}", which "${first}" holds too; a held thing has one home, so list it on one person.`;

function holdsFindings(file) {
  const found = [];
  const own = isText(file.meta?.id) ? file.meta.id.trim() : null;
  const items = itemIdsOf(file);
  const named = new Set(entriesOf(file, 'locations').flatMap((place) => (isObject(place.playerView) && Array.isArray(place.playerView.people) ? place.playerView.people.filter(isObject).map((p) => p.npcId) : [])).filter(isText).map((id) => id.trim()));
  const held = heldItems(file);
  const homes = secondHomes(file, ownItemFinder(file), entriesOf(file, 'rulesSets'));
  for (const [n, person] of (Array.isArray(file.npcs) ? file.npcs : []).entries()) {
    if (!isObject(person) || person.holds === undefined) continue;
    const at = `npcs: "${label(person)}"`;
    if (!Array.isArray(person.holds)) {
      found.push({ level: 'warning', text: `${at}: holds should be a list of lines ({ "itemId": … }); the app reads none.` });
      continue;
    }
    person.holds.forEach((line, i) => {
      const item = held.get(`${n}:${i}`);
      // A held line may be a treasure entry instead (AS-T4): coin or a thing in words, no item named.
      if (!item && !isTreasureLine(line)) return found.push({ level: 'warning', text: `${at}: holds line ${i + 1} names no item; give its itemId (this pack) or itemRef ("<pack>:<item id>"), or write it as a treasure entry (text, value, coins).` });
      const ours = !item || item.pack === null || item.pack === own;
      if (item && ours && !items.has(item.id)) found.push({ level: 'warning', text: `${at}: holds line ${i + 1} names "${item.ref}", which isn’t an item in this pack; ${MISSING_SEEN}` });
      if (line.qty !== undefined && !(Number.isInteger(line.qty) && line.qty >= 1)) found.push({ level: 'warning', text: `${at}: holds line ${i + 1}: qty should be a whole number of 1 or more; the app reads 1.` });
      // F1's rest (#308): a held line may carry a treasure row's hidden part, a magic item's truth, checked as one.
      if (line.magicItem !== undefined) for (const text of magicItemNotes(`${at}: holds line ${i + 1}`, line.magicItem, 'so the held thing keeps no truth')) found.push({ level: 'warning', text });
      const first = homes.get(`${n}:${i}`);
      if (first !== undefined) found.push({ level: 'warning', text: twoHomesText(at, item.ref, first) });
    });
    if (person.holds.length > 0 && !(isText(person.id) && named.has(person.id.trim()))) {
      found.push({ level: 'note', text: `${at} holds things, but no place’s playerView.people names this person, so the app shows them nowhere yet; the GM can use Add item.` });
    }
  }
  return found;
}

/**
 * Across the files given together (`[{ name, file }]`): each `holds` itemRef naming another of them by its meta id, checked
 * against that pack's items. An itemRef to a pack not given is left alone (checked alone, it can't be seen).
 */
export function holdsRefNotes(packs) {
  const byId = new Map(packs.flatMap((p) => (isText(p.file?.meta?.id) ? [[p.file.meta.id.trim(), p]] : [])));
  const notes = [];
  for (const p of packs) {
    const own = isText(p.file?.meta?.id) ? p.file.meta.id.trim() : null;
    for (const [key, item] of heldItems(p.file)) {
      const [n, i] = key.split(':').map(Number);
      const other = item.pack !== null && item.pack !== own ? byId.get(item.pack) : undefined;
      if (other && !itemIdsOf(other.file).has(item.id)) notes.push(`${p.name}, npcs: "${label(p.file.npcs[n])}": holds line ${i + 1} names "${item.ref}", which isn’t an item in ${other.name}; ${MISSING_SEEN}`);
    }
  }
  // A thing with two homes whose hidden truth only the packs together show (AS-T3): its category is marked unidentified
  // in another pack's rules set, or it is another pack's hidden item. What checking alone said isn't said again.
  const rulesSets = packs.flatMap((p) => entriesOf(p.file, 'rulesSets'));
  for (const p of packs) {
    const own = metaIdOf(p.file);
    const mine = ownItemFinder(p.file);
    const findItem = (pack, id) => (pack === null ? mine(null, id) : byId.has(pack) && pack !== own ? ownItemFinder(byId.get(pack).file)(null, id) : undefined);
    const alone = secondHomes(p.file, mine, entriesOf(p.file, 'rulesSets'));
    const held = heldItems(p.file);
    for (const [key, first] of secondHomes(p.file, findItem, rulesSets)) {
      if (alone.has(key)) continue;
      const n = Number(key.split(':')[0]);
      notes.push(`${p.name}, ${twoHomesText(`npcs: "${label(p.file.npcs[n])}"`, held.get(key).ref, first)}`);
    }
  }
  return notes;
}

/** Every finding on the ruled fields, `{ level: 'error' | 'warning' | 'note', text }`, in file order. Never throws. */
export function ruledFieldFindings(file) {
  if (!isObject(file)) return [];
  return [...placeFindings(file), ...coinFindings(file), ...unidentifiedFindings(file), ...chargeUnitFindings(file), ...holdsFindings(file), ...magicRowFindings(file), ...hazardRowFindings(file), ...wayRowFindings(file), ...mapPinFindings(file), ...pictureFindings(file), ...printedEntryFindings(file), ...spellBookFindings(file), ...genderFindings(file)];
}

/** The findings as the checker's format notes, each starting with its level ("Error: …", "Warning: …"). */
export function ruledFieldNotes(file) {
  return ruledFieldFindings(file).map((f) => `${f.level === 'error' ? 'Error' : f.level === 'note' ? 'Note' : 'Warning'}: ${f.text}`);
}
