// What a player's device gets of a hidden thing, scanned for its truth (spec setting-format A-D13 and A-D14; ticket
// #366; C-T3, lb-10). The Pack Creator scanned hidden items by hand; the checker now carries it:
// - the neutral id (A-D13): an item that starts unidentified or cursed whose id isn't its category's `<category>-<nn>`
//   (or, ZS-S5, `<meta.code>-<category>-<nn>`, the pack's code first) is a warning, naming the pattern;
// - the scan (A-D14, the 22 Nov id warning widened): for each such item, every field a player's device may get before a
//   reveal (its id, `appearsAs`, `noticed`, `looks`, `blurb` or `summary`, `tags`, `weaponTags`, `charges.note`,
//   `availability.note`, each `fields` label and value it doesn't keep from players; #409) and each
//   held line's `magicItem.noticed` naming it (found with the one walk, packReferences), and for each other magic item's
//   truth (a place's or a table row's treasure, a held line naming no hidden item) its `noticed`, are read for (a) a word
//   of three letters or more shared with its truth and (b) the leak words; a word its face shows anyway is passed over.
//   One function, `scanHidden`, called once per thing; a hit is a warning naming the field.
// Warnings never change the exit code. Used by scripts/pack-ruled-fields.mjs; tested in scripts/pack-hidden-scan.test.mjs.
import { factFields, hiddenFacts, hiddenLabels } from '../src/modules/inventory/hiddenFacts.ts';
import { packReferences } from '../src/modules/library/packReferences.ts';
import { startsUnidentified } from '../src/modules/characters/play.ts';
import { magicPropertiesOf, magicWordsOf } from '../src/modules/library/magicRows.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const entriesOf = (file, part) => (Array.isArray(file?.[part]) ? file[part].filter(isObject) : []);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const label = (entry) => (isText(entry.id) ? entry.id : isText(entry.name) ? entry.name : '(no id)');
const quoted = (words) => `"${words.join('", "')}"`;

/** Common words that hint at nothing, whatever the item. */
const COMMON_WORDS = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'onto', 'its', 'his', 'her', 'their', 'that', 'this', 'not']);

/**
 * The words of an id or a name, lower case: three letters or more, common words aside. Each word is taken both split at
 * its apostrophes (’ or ') and hyphens and with them folded away (#176), so "Warden’s" gives "warden" and "wardens",
 * and "Bog-warden’s" also "bogwardens": an id spelling either way is caught.
 */
export function hintWords(text) {
  const lower = text.toLowerCase();
  const split = lower.split(/[^\p{L}\p{N}]+/u);
  const folded = lower.replace(/[’'-]+/gu, '').split(/[^\p{L}\p{N}]+/u);
  return new Set([...split, ...folded].filter((word) => word.length >= 3 && !COMMON_WORDS.has(word)));
}

/** Conclusions a player's words must not draw (07 `noticed`: the senses only, never magic, cursed, enchanted, sentient or +N). */
const LEAKS = /\b(magic(?:al)?|cursed|enchanted|sentient)\b|\+\s*\d+/giu;

/** The leak words in some words, lower case, each once; one the face shows anyway is passed over ("magical" where it says "magic"). */
function leakWords(text, face) {
  const found = new Set();
  for (const [match] of text.matchAll(LEAKS)) {
    const word = match.replace(/\s+/g, '').toLowerCase();
    if (!face.has(word) && !face.has(word.replace(/al$/, ''))) found.add(word);
  }
  return [...found];
}


/** An item's truth in words: the details of the facts the app keeps hidden on it (hiddenFacts: true name, bonus, powers, hidden fields). */
function itemTruth(item) {
  const line = { identified: false, revealedFields: [], details: {}, chargesHidden: false, category: isText(item.category) ? item.category : '' };
  return hintWords(hiddenFacts(line, item, isText(item.name) ? item.name : '').map((fact) => fact.detail).join(' '));
}

/**
 * What a player's device may get of an item before a reveal, `[{ field, text }]`: its id, appearsAs, noticed, looks,
 * blurb or summary, tags, weaponTags, the notes on its charges and availability (#409), and each custom field (label and value) it doesn't keep from players. A field labelled for a fact (Bonus, Curse…) is
 * off the face until its fact is told (07 item categories, K22a), so it is passed over too.
 */
function shownFields(item, code = '') {
  const gmOnly = new Set(Array.isArray(item.gmOnly) ? item.gmOnly.filter(isText) : []);
  const out = [{ field: 'id', text: code && item.id.startsWith(`${code}-`) ? item.id.slice(code.length + 1) : item.id }];
  for (const key of ['appearsAs', 'noticed', 'looks', 'blurb', 'summary']) if (!gmOnly.has(key) && isText(item[key])) out.push({ field: key, text: item[key] });
  // The face's other words (#409): its tags, and the notes on its charges and availability. `replaces` is not here: the
  // database keeps it off a player's copy while the item is hidden (lb-28).
  for (const key of ['tags', 'weaponTags']) {
    const words = !gmOnly.has(key) && Array.isArray(item[key]) ? item[key].filter(isText) : [];
    if (words.length > 0) out.push({ field: key, text: words.join(' ') });
  }
  for (const key of ['charges', 'availability']) if (!gmOnly.has(key) && isObject(item[key]) && isText(item[key].note)) out.push({ field: `${key}.note`, text: item[key].note });
  if (isObject(item.fields) && !gmOnly.has('fields')) {
    const kept = new Set([...hiddenLabels(item), ...factFields(item).map((f) => f.label)]);
    for (const [name, value] of Object.entries(item.fields)) {
      if (kept.has(name)) continue;
      out.push({ field: `field "${name}"`, text: `${name} ${typeof value === 'string' || typeof value === 'number' ? value : ''}` });
    }
  }
  return out;
}

/** The magic item on a line, when it has a noticed to read. */
const noticedOf = (line) => (isObject(line) && isObject(line.magicItem) && isText(line.magicItem.noticed) ? line.magicItem : null);
// Its words are its `text`, or its properties' joined when `text` is left out (PF5).
const magicTruth = (magic) => hintWords([isText(magic.name) ? magic.name : '', magicWordsOf(magic)].filter(isText).join(' '));

/**
 * The one scan (A-D14): each field of a thing, `{ at?, field, text, leakFace?, advice }`, read for words it shares with the
 * thing's truth and for the leak words, its face's words passed over. One warning per field with a hit, naming it.
 */
function scanHidden({ lead, truth, face, fields }) {
  const found = [];
  for (const { at, field, text, leakFace = face, advice } of fields) {
    const leaks = leakWords(text, leakFace);
    const shared = [...hintWords(text)].filter((word) => truth.has(word) && !face.has(word) && !leaks.includes(word));
    if (shared.length === 0 && leaks.length === 0) continue;
    const said = [shared.length > 0 ? `shares ${quoted(shared)} with its truth` : '', leaks.length > 0 ? `says ${quoted(leaks)}, a conclusion` : ''].filter(Boolean).join(', and ');
    found.push({ level: 'warning', text: `${at ?? lead}${field} ${said}; ${advice}` });
  }
  return found;
}

const SENSES = "players read it before a reveal, so say only what the senses tell (07 noticed).";

/**
 * Whether a face has the thing's whole true name in it, where that name says what the thing is ("Lantern of drowning";
 * #2094). A name that only says what one sees ("Black iron key") may stand on the face, so it isn't asked about; a
 * "+1" on the face is the scan's own, a "-1" is said here.
 */
const nameTells = (face, name) => isText(face) && isText(name) && /\sof\s|[−-]\d/i.test(name) && face.toLowerCase().replace(/\s+/g, ' ').includes(name.trim().toLowerCase().replace(/\s+/g, ' '));

/** Every warning on hidden things' words: the neutral id (A-D13), then the scan (A-D14), per item, then per other magic item. */
export function hiddenScanFindings(file) {
  if (!isObject(file)) return [];
  const categories = entriesOf(file, 'rulesSets').flatMap((rules) => (Array.isArray(rules.itemCategories) ? rules.itemCategories.filter(isObject) : []));
  // The 22 Nov test, as the app reads it (startsUnidentified, src/modules/characters/play.ts): cursed or a negative magic
  // bonus; else the item's own `startsUnidentified` (true or false, #375) over its category's `unidentified`.
  const rulesSets = entriesOf(file, 'rulesSets');
  const faceOf = (item, withAppearsAs = true) =>
    hintWords([item.category, withAppearsAs ? item.appearsAs : '', ...categories.filter((c) => c.id === item.category).flatMap((c) => [c.name, c.singular])].filter(isText).join(' '));
  const hidden = new Map(entriesOf(file, 'items').filter((item) => isText(item.id) && startsUnidentified(item, rulesSets)).map((item) => [item.id.trim(), item]));
  const named = new Map(entriesOf(file, 'items').filter((item) => isText(item.id)).map((item) => [item.id.trim(), item]));

  // A held line's magic item goes with its item's scan when the item is a hidden one of this pack (the one walk finds it).
  const own = isText(file.meta?.id) ? file.meta.id.trim() : null;
  const code = isText(file.meta?.code) ? file.meta.code.trim() : '';
  const heldBy = new Map();
  const heldAlone = [];
  for (const ref of packReferences(file)) {
    if (ref.path[0] !== 'npcs' || ref.path[2] !== 'holds') continue;
    const magic = noticedOf(file.npcs[ref.path[1]]?.holds?.[ref.path[3]]);
    if (!magic) continue;
    const at = `${ref.at}: `;
    const ours = !ref.pack || ref.pack === own;
    if (ours && hidden.has(ref.id)) heldBy.set(ref.id, [...(heldBy.get(ref.id) ?? []), { at, magic }]);
    else heldAlone.push({ at, magic, face: ours && named.has(ref.id) && isText(named.get(ref.id).name) ? hintWords(named.get(ref.id).name) : new Set() });
  }

  const found = [];
  for (const [id, item] of hidden) {
    const lead = `items: "${id}" starts unidentified or cursed, and its `;
    const category = isText(item.category) ? item.category.trim() : '';
    // The pack's code may come first (ZS-S5): "<code>-<category>-<nn>", so no item replaces another pack's.
    if (category && !new RegExp(`^${code ? `(${escape(code)}-)?` : ''}${escape(category)}-\\d+$`).test(id)) {
      found.push({ level: 'warning', text: `items: "${id}": an item that starts unidentified or cursed takes its category's neutral id, "${category}-<nn>" ("${category}-07")${code ? `, or with the pack's code first, "${code}-${category}-<nn>"` : ''}, so the id players' devices get hints at nothing (lb-10).` });
    }
    // An item with no name keeps its scan, its truth read from its id (review finding 6); its id is then its truth, so
    // only the neutral-id warning above reads it.
    const unnamed = !isText(item.name);
    // The code is the pack's, not the item's truth: an id's words are read without it (ZS-S5).
    const fields = shownFields(item, code).filter(({ field }) => !(unnamed && field === 'id')).map(({ field, text }) => ({
      field,
      text,
      // appearsAs is the face itself, so its leak words are read against the category alone (else they would pass over themselves).
      ...(field === 'appearsAs' ? { leakFace: faceOf(item, false) } : {}),
      advice: field === 'id' ? `players' devices get the id, so give it one that hints at nothing ("${category || 'ring'}-07").` : SENSES,
    }));
    for (const { at, magic } of heldBy.get(id) ?? []) fields.push({ at, field: "magicItem's noticed", text: magic.noticed, advice: SENSES });
    if (nameTells(item.appearsAs, item.name)) found.push({ level: 'warning', text: `${lead}appearsAs has its true name, "${item.name.trim()}"; ${SENSES}` });
    const truth = itemTruth(item);
    if (unnamed) for (const word of hintWords(id)) truth.add(word);
    for (const { magic } of heldBy.get(id) ?? []) for (const word of magicTruth(magic)) truth.add(word);
    found.push(...scanHidden({ lead, truth, face: faceOf(item), fields }));
  }

  // Every other magic item's truth with a noticed: a place's treasure, a table row's, a held line naming no hidden item.
  const alone = [...heldAlone];
  for (const place of entriesOf(file, 'locations'))
    (Array.isArray(place.treasure) ? place.treasure : []).forEach((entry, t) => {
      const magic = noticedOf(entry);
      if (magic) alone.push({ at: `locations: "${label(place)}": treasure ${t + 1}: `, magic, face: hintWords(isText(entry.text) ? entry.text : '') });
    });
  for (const table of entriesOf(file, 'tables'))
    (Array.isArray(table.rows) ? table.rows : []).forEach((row, r) =>
      (isObject(row) && Array.isArray(row.treasure) ? row.treasure : []).forEach((entry, t) => {
        const magic = noticedOf(entry);
        if (magic) alone.push({ at: `tables: "${label(table)}", row ${r + 1}: treasure ${t + 1}: `, magic, face: hintWords(isText(entry.text) ? entry.text : '') });
      }),
    );
  for (const { at, magic, face } of alone) found.push(...scanHidden({ lead: at, truth: magicTruth(magic), face, fields: [{ field: "magicItem's noticed", text: magic.noticed, advice: SENSES }] }));
  found.push(...propertyNameFindings(file));
  return found;
}

/**
 * Each magic item property's `lead` and `id` (PF5, G-311), read for words that name the item: a property row may be shown
 * before the name row, so neither may give the name away. The pack's own code before the id is passed over. A word of the name the thing's face shows anyway (the line's
 * `text`) is passed over. Leak words are not read: a shown property says what the item does.
 */
function propertyNameFindings(file) {
  const lines = [];
  for (const place of entriesOf(file, 'locations'))
    (Array.isArray(place.treasure) ? place.treasure : []).forEach((line, t) => lines.push({ at: `locations: "${label(place)}": treasure ${t + 1}: `, line }));
  for (const table of entriesOf(file, 'tables'))
    (Array.isArray(table.rows) ? table.rows : []).forEach((row, r) =>
      (isObject(row) && Array.isArray(row.treasure) ? row.treasure : []).forEach((line, t) => lines.push({ at: `tables: "${label(table)}", row ${r + 1}: treasure ${t + 1}: `, line })),
    );
  for (const person of entriesOf(file, 'npcs'))
    (Array.isArray(person.holds) ? person.holds : []).forEach((line, h) => lines.push({ at: `npcs: "${label(person)}": holds line ${h + 1}: `, line }));
  const code = isObject(file.meta) && isText(file.meta.code) ? file.meta.code.trim() : '';
  const found = [];
  for (const { at, line } of lines) {
    const magic = isObject(line) && isObject(line.magicItem) && isText(line.magicItem.name) ? line.magicItem : null;
    if (!magic) continue;
    const name = hintWords(magic.name);
    const face = hintWords(isText(line.text) ? line.text : '');
    for (const { id, lead } of magicPropertiesOf(magic)) {
      const ownId = code && id.startsWith(`${code}-`) ? id.slice(code.length + 1) : id;
      for (const [field, words] of [['lead', lead], ['id', ownId]]) {
        const shared = [...hintWords(words)].filter((word) => name.has(word) && !face.has(word));
        if (shared.length > 0) found.push({ level: 'warning', text: `${at}magicItem's property "${id}" ${field} shares ${quoted(shared)} with its name; the GM may show a property before the name, so the ${field} names only the property.` });
      }
    }
  }
  return found;
}
