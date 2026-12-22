// The pack checker on an entry's whole printed text (PLT6 of spec player-tab, #1830), beside the fields the app reads.
// Players read a `spread`; the database keeps from them only an entry's `gmOnly` fields and a patron's `cult` and
// `statBlockId` (hard rule 5), so the GM's words must stand in those fields alone:
// - an error for a `spread` that holds words of a field the entry keeps for the GM, or, on a patron, that names or quotes
//   its stat block or has a `statLine`; an `afterLevel` on a patron counts with it, as players' devices get it too;
// - a warning for such words in another field of a patron that players read;
// and, on the entry itself:
// - a note for a `spread` that lacks the words of a field beside it (FIELDS): one of the two differs from the book;
// - a note for an `afterLevel` on a patron or a trait-list entry, which the app does not read there;
// - a warning for a class's `restrictions` that isn't a list of the book's lines (#554).
// One entry at a time: GM words copied into another entry, or set by a patch, are not found; docs/pack-checker.md says what else isn't.
// The shape of a `spread` is scripts/pack-rule-text.mjs's, its after-level text scripts/pack-spread.mjs's.
// Used by scripts/pack-ruled-fields.mjs (findings with a level); every name in the tests is made up (hard rule 2).
import { linksIn, plainLinks } from '../src/modules/library/linkMarks.ts';
import { readRuleText, ruleTextWords } from '../src/modules/library/ruleText.ts';
import { entriesWithSpread, takesAfterLevel } from './pack-spread.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const list = (value) => (Array.isArray(value) ? value : []);

/** A sentence longer than this is looked for in pieces of this many words, so a part of it is found too. */
const RUN = 8;
/** A sentence shorter than this is looked for only when it is all the field says, and never one word alone. */
const SHORT = 4;
/** A stat block's sentence shorter than this is a figure or a label, which any text may share. */
const BLOCK_SHORT = 5;
/** Words that make a page reference with its numbers, which is no secret. */
const PAGE_WORDS = new Set(['see', 'p', 'pp', 'page', 'pages', 'to', 'and']);

/** Every object in a value, itself included. */
const objectsIn = (value) => (typeof value !== 'object' || value === null ? [] : [...(isObject(value) ? [value] : []), ...Object.values(value).flatMap(objectsIn)]);
/** Every string in a value, whatever its shape, a table's cells included; what stands under a key of `leave` is left out. */
const stringsIn = (value, leave = []) =>
  typeof value === 'string' ? [value] : typeof value === 'object' && value !== null ? Object.entries(value).flatMap(([key, v]) => (leave.includes(key) ? [] : stringsIn(v, leave))) : [];

/** A text's words alone, single-spaced between two spaces, so that a search finds whole words whatever the punctuation; a link is its label. */
const bare = (words) => ` ${plainLinks(words).toLowerCase().normalize('NFKC').replace(/['’\p{Cf}]/gu, '').match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? ''} `;
/** All the words of a value: as the app reads them in order, then each string by itself (a table's cells, what the reader leaves out). */
const allWords = (value) => bare([ruleTextWords(readRuleText(value).value), ...stringsIn(value)].join('\n'));

/** The runs of words to look for in what the GM keeps: its sentences of `short` words or more, or its only one. */
function runsOf(secret, short, leave = ['source']) {
  const sentences = stringsIn(secret, leave)
    .flatMap((s) => plainLinks(s).split(/[.!?\n]+/))
    .map((s) => bare(s).trim().split(' ').filter(Boolean))
    .filter((s) => s.some((word) => !PAGE_WORDS.has(word) && !/^\p{N}+$/u.test(word)));
  return sentences
    .filter((s) => s.length >= short || (short === SHORT && sentences.length === 1 && s.length > 1))
    .flatMap((s) => (s.length <= RUN ? [s] : s.slice(RUN - 1).map((_, i) => s.slice(i, i + RUN))))
    .map((s) => ` ${s.join(' ')} `);
}

/** The keys the database keeps from players: the stored entry's `gmOnly` when it is a list (`true` hides nothing on these kinds). */
const gmKeys = (part, stored) => [...list(stored.gmOnly).filter(isText), ...(part === 'patrons' ? ['cult', 'statBlockId'] : [])];
/** The value of a hidden key: a field, or one labelled field, written `fields.<label>`. */
const hiddenValue = (stored, key) => (key.startsWith('fields.') && isObject(stored.fields) ? stored.fields[key.slice('fields.'.length)] : stored[key]);

/** What an entry keeps for the GM, as `[what, runs]`: its hidden fields, and the running words of a patron's stat block. */
function secretsOf({ part, entry, stored }, file) {
  // The entry's own name is no secret.
  const name = isText(entry.name) ? bare(entry.name) : '';
  const fields = gmKeys(part, stored)
    .filter((key) => !['source', 'statBlockId', 'entries'].includes(key))
    .map((key) => [`its ${key}`, runsOf(hiddenValue(stored, key), SHORT).filter((run) => !name.includes(run))]);
  if (part !== 'patrons' || !isText(entry.statBlockId)) return fields;
  const block = list(file.statBlocks).find((b) => isObject(b) && isText(b.id) && b.id.trim() === entry.statBlockId.trim());
  // Words the pack also gives players in the patron's own fields are the book's for both.
  const open = bare([...plain(entry, 'title', 'alignment'), ...FIELDS.patrons(entry)].filter(([key]) => !isHidden(key, gmKeys(part, stored))).flatMap(([, value]) => stringsIn(value)).join('\n'));
  return [...fields, ['its stat block', runsOf(block ?? null, BLOCK_SHORT, ['source', 'id', 'name']).filter((run) => !open.includes(run))]];
}

/** Whether a value names a stat block: in a link (read as the app reads one) or as a mark's id, alone or in a list. */
function namesBlock(value, id) {
  const linked = stringsIn(value).flatMap(linksIn).some((link) => link.kind.toLowerCase() === 'statblock' && link.id === id);
  return linked || stringsIn(objectsIn(value).map((o) => [o.statBlockId, o.statBlockIds, o.fight])).some((v) => v.trim() === id);
}

/** What a text players read holds of the GM's, each in words. */
function secretsIn(value, secrets, { part, entry }) {
  const words = allWords(value);
  const quoted = secrets.flatMap(([what, runs]) => {
    const run = runs.find((r) => words.includes(r));
    return run ? [`holds words of ${what} ("${run.trim()}")`] : [];
  });
  if (part !== 'patrons') return quoted;
  return [
    ...quoted,
    ...(isText(entry.statBlockId) && namesBlock(value, entry.statBlockId.trim()) ? ['names its statBlockId'] : []),
    ...(objectsIn(value).some((o) => 'statLine' in o) ? ['has a statLine'] : []),
  ];
}

/** The GM's words an entry gives to players: an error in its printed text, a warning in a patron's other fields. */
function secretFindings(row, file) {
  const { part, path, entry, stored } = row;
  const hidden = gmKeys(part, stored);
  const printed = hidden.includes('entries') && part === 'traitLists' ? [] : ['spread', 'afterLevel'].filter((key) => entry[key] !== undefined && !(entry === stored && hidden.includes(key)));
  const others = part === 'patrons' ? Object.keys(entry).filter((key) => !['id', 'name', 'gmOnly', 'spread', 'afterLevel', ...hidden].includes(key)) : [];
  if (printed.length + others.length === 0) return [];
  const secrets = secretsOf(row, file);
  const advice = `Players read it; ${part === 'patrons' ? 'cult and statBlockId stay apart, each in its own field' : "what is the GM's stays in its own field"}.`;
  const finding = (level) => (key) => {
    const found = secretsIn(entry[key], secrets, row);
    return found.length > 0 ? [{ level, text: `${path}.${key} ${found.join(' and ')}. ${advice}` }] : [];
  };
  return [...printed.flatMap(finding('error')), ...others.flatMap(finding('warning'))];
}

const rows = (entry, key, field) => list(entry[key]).map((row, i) => [`${key}[${i}]${field ? `.${field}` : ''}`, field ? (isObject(row) ? row[field] : undefined) : row]);
const plain = (entry, ...keys) => keys.map((key) => [key, entry[key]]);

/** The fields compared with the spread, for each kind, as [name, value]: the book's running words. A `blurb` is the pack's own. */
const FIELDS = {
  classes: (e) => [...plain(e, 'description', 'notes'), ...rows(e, 'restrictions'), ...rows(e, 'abilities', 'note')],
  races: (e) => [...plain(e, 'description', 'notes'), ...rows(e, 'abilities', 'note')],
  patrons: (e) => [
    ...plain(e, 'description', 'depiction', 'realm', 'holySymbol', 'prayer', 'strictures'),
    ...rows(e, 'holyGarb', 'text'),
    ...rows(e, 'marks', 'text'),
    ['spells.note', isObject(e.spells) ? e.spells.note : undefined],
  ],
  traitLists: (e) => [...plain(e, 'notes'), ...rows(e, 'abilities', 'note')],
};

/** Whether a compared field, named as FIELDS names it, is one of the hidden keys or stands in one. */
const isHidden = (name, hidden) => hidden.includes(name.split(/[.[]/)[0]);
/** Keys that hold an id or a page, never words to compare. */
const NO_WORDS = ['source', 'tableRef', 'tap', 'id', 'statBlockId'];

/** The names of the fields players read whose words the printed text lacks, string by string and paragraph by paragraph. */
function fieldsThatDiffer({ part, entry, stored }) {
  const printed = `${allWords(entry.spread)}${takesAfterLevel(part) ? list(entry.afterLevel).map((after) => (isObject(after) ? allWords(after.text) : '')).join('') : ''}`;
  const hidden = entry === stored ? gmKeys(part, entry) : [];
  return FIELDS[part](entry)
    .filter(([name]) => !isHidden(name, hidden))
    .filter(([, value]) => stringsIn(value, NO_WORDS).flatMap((s) => s.split('\n')).some((paragraph) => !printed.includes(bare(paragraph)) && bare(paragraph).trim() !== ''))
    .map(([name]) => name);
}

function restrictionFindings(file) {
  return list(file.classes).flatMap((entry, i) => {
    if (!isObject(entry) || entry.restrictions === undefined) return [];
    if (Array.isArray(entry.restrictions) && entry.restrictions.every(isText)) return [];
    return [{ level: 'warning', text: `classes[${i}].restrictions should be a list of the book's lines, each in words: ["No shields. …", "…"].` }];
  });
}

/** Every finding on one file, as `{ level, text }`. Never throws. */
export function printedEntryFindings(file) {
  if (!isObject(file)) return [];
  const entries = entriesWithSpread(file);
  return [
    ...entries.flatMap((row) => secretFindings(row, file)),
    ...entries.flatMap((row) => {
      const names = allWords(row.entry.spread).trim() === '' ? [] : fieldsThatDiffer(row);
      return names.length > 0 ? [{ level: 'note', text: `${row.path}.spread doesn't hold the words of ${names.join(', ')}; compare both with the book.` }] : [];
    }),
    ...entries
      .filter(({ part, entry }) => !takesAfterLevel(part) && entry.afterLevel !== undefined)
      .map(({ path }) => ({ level: 'note', text: `${path}.afterLevel is read only on a class and a kindred; put its text in the spread.` })),
    ...entries
      .filter(({ entry, stored }) => entry !== stored && entry.gmOnly !== undefined)
      .map(({ path }) => ({ level: 'note', text: `${path}.gmOnly hides nothing: only the trait list's own gmOnly does.` })),
    ...restrictionFindings(file),
  ];
}
