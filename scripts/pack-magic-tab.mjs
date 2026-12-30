// The pack checker's notes on the Magic tab's fields (#1738; specs/magic-tab.md, MGT1; 07, "The Magic tab's fields"):
// an icon the app lacks, a patron's `kind` or a disfavour's `ruleId` that points to nothing, a wrong `onFailure`, `when`
// or `usage`, a wrong `reversed.text` (#1293), a `magic.sections` heading the chapter lacks or has
// more often than it is marked (#2287), a patron's picture with no artist, and an item's `spells` that is no list of ids or names a spell the pack lacks (#2139). Notes only: the app falls
// back, nothing blocks an import, and the exit code stays. The picture itself is checked by pack-pf6-pictures.mjs.
//
// Used by scripts/check-pack.mjs; tested in scripts/pack-magic-tab.test.mjs with invented packs.
import { isSetIconName } from '../src/ui/iconSet.ts';
import { SCROLL_COPY_FAILURES, SCROLL_COPY_TIMES } from '../src/modules/library/magicTabFields.ts';
import { isRuleTextBlocks, readRuleText } from '../src/modules/library/ruleText.ts';
import { plainLinks } from '../src/modules/library/linkMarks.ts';
import { USES_PER } from './pack-format.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value) => (typeof value === 'string' ? value.trim() : '');
const entries = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const label = (entry) => words(entry.id) || words(entry.name) || '(no id)';
const isCount = (value) => Number.isInteger(value) && value > 0;
/** Each of the words with how often it is there. */
const tally = (list) => list.reduce((found, word) => found.set(word, (found.get(word) ?? 0) + 1), new Map());
const isWords = (value) => Array.isArray(value) && value.every((v) => words(v) !== '');

/** The headings of a rules set's magic chapter, as the chapter cuts them (magicChapter.ts), each with how often it stands there. */
function headingsOf(magic) {
  const source = typeof magic === 'string' || isRuleTextBlocks(magic) ? magic : isObject(magic) ? magic.text : undefined;
  const { value } = readRuleText(source);
  return tally(isObject(value) ? value.blocks.filter((b) => b.kind === 'h').map((b) => plainLinks(b.text).trim()) : []);
}

/** The reference panels a `ruleId` may name, open to players and not: the file's own and its rules sets'. */
function panelsOf(file) {
  return [...entries(file.gmReference), ...entries(file.rulesSets).flatMap((set) => entries(set.gmReference))];
}

const isCounted = (usage) =>
  USES_PER.includes(usage.per) &&
  (usage.byLevel === undefined ? isCount(usage.times) : Array.isArray(usage.byLevel) && usage.byLevel.length > 0 && usage.byLevel.every((row) => isObject(row) && isCount(row.level) && isCount(row.times)));
/** A count, the book's words for the limit (`text`, #2520), or both. */
const isUsage = (usage) =>
  isObject(usage) &&
  (usage.text === undefined ? isCounted(usage) : words(usage.text) !== '' && (isCounted(usage) || ['per', 'times', 'byLevel'].every((key) => usage[key] === undefined)));

/** Words, or the blocks form of rule text. */
const isRuleWords = (value) => words(value) !== '' || isRuleTextBlocks(value);
/** A reversed form's own text (07, #1293): rule words, or rule words for each class id. */
const isReversedText = (value) => isRuleWords(value) || (isObject(value) && Object.keys(value).length > 0 && Object.values(value).every(isRuleWords));

/** The notes, a list of plain lines; empty when all is as 07 says. Never throws. */
export function magicTabNotes(file) {
  if (!isObject(file)) return [];
  const notes = [];
  // A pack that needs another may name that pack's kinds, items and panels (07 References §13).
  const lenient = isObject(file.meta) && Array.isArray(file.meta.requires) && file.meta.requires.length > 0;
  const icon = (where, value) => {
    if (value !== undefined && !isSetIconName(value)) notes.push(`${where}: "${String(value)}" isn't an icon the app has, so it shows its own.`);
  };

  const panels = panelsOf(file);
  const kinds = entries(file.rulesSets).flatMap((set) => entries(set.patronKinds));
  if (entries(file.rulesSets).some((set) => set.patronKinds !== undefined && !Array.isArray(set.patronKinds))) notes.push('rulesSets: patronKinds should be a list.');
  for (const kind of kinds) {
    const where = `patronKinds: "${label(kind)}"`;
    if (!words(kind.id)) notes.push(`${where}: has no id, so it is not read.`);
    for (const key of ['favoured', 'disfavoured']) icon(`${where}, icons.${key}`, isObject(kind.icons) ? kind.icons[key] : undefined);
    const ruleId = isObject(kind.disfavour) ? kind.disfavour.ruleId : undefined;
    if (ruleId === undefined) continue;
    const panel = panels.find((p) => words(p.id) === words(ruleId));
    if (!panel && !lenient) notes.push(`${where}: disfavour.ruleId "${String(ruleId)}" names no reference panel in this pack.`);
    if (panel && panel.gmOnly !== undefined && panel.gmOnly !== false) notes.push(`${where}: disfavour.ruleId "${String(ruleId)}" names a panel marked gmOnly, which players can't open.`);
  }

  const kindIds = new Set(kinds.map((kind) => words(kind.id)).filter(Boolean));
  for (const patron of entries(file.patrons)) {
    const where = `patrons: "${label(patron)}"`;
    if (patron.kind !== undefined && !kindIds.has(words(patron.kind)) && !(lenient && kindIds.size === 0)) {
      notes.push(`${where}: kind "${String(patron.kind)}" isn't one of the patronKinds, so the first kind is used.`);
    }
    if (words(patron.imageId) && !words(patron.imageCredit)) notes.push(`${where}: has a picture (imageId) and no imageCredit; name its artist.`);
  }

  for (const part of ['classes', 'races', 'items']) {
    for (const entry of entries(file[part])) {
      for (const ability of entries(entry.abilities)) icon(`${part}: "${label(entry)}", ability "${label(ability)}"`, ability.icon);
    }
  }
  const spellIds = new Set(entries(file.spells).map((spell) => words(spell.id)).filter(Boolean));
  for (const item of entries(file.items)) {
    if (item.spells === undefined) continue;
    const where = `items: "${label(item)}"`;
    if (!isWords(item.spells)) notes.push(`${where}: spells should be a list of spell ids.`);
    else if (!lenient) for (const id of item.spells) if (!spellIds.has(words(id))) notes.push(`${where}: spells names "${id}", which isn't a spell in this pack.`);
  }
  for (const spell of entries(file.spells)) {
    icon(`spells: "${label(spell)}"`, spell.icon);
    if (spell.usage !== undefined && !isUsage(spell.usage)) {
      notes.push(`spells: "${label(spell)}": usage should be { per, times } or { per, byLevel: [{ level, times }] }, per one of ${USES_PER.join(', ')}, with the book's words as text or not, or { text } alone.`);
    }
    if (isObject(spell.reversed) && spell.reversed.text !== undefined && !isReversedText(spell.reversed.text)) {
      notes.push(`spells: "${label(spell)}": reversed.text should be words or { blocks: [...] }, or one of these for each class id.`);
    }
  }

  for (const klass of entries(file.classes)) {
    const copy = isObject(klass.spellcasting) && isObject(klass.spellcasting.scrollCopy) ? klass.spellcasting.scrollCopy : {};
    for (const [key, allowed] of [['onFailure', SCROLL_COPY_FAILURES], ['when', SCROLL_COPY_TIMES]]) {
      if (copy[key] !== undefined && !allowed.includes(copy[key])) notes.push(`classes: "${label(klass)}": scrollCopy.${key} should be one of ${allowed.join(', ')}.`);
    }
  }

  for (const set of entries(file.rulesSets)) {
    const sections = isObject(set.magic) ? set.magic.sections : undefined;
    if (sections === undefined) continue;
    const where = `rulesSets: "${label(set)}", magic.sections`;
    if (!Array.isArray(sections)) {
      notes.push(`${where} should be a list like [{ "heading": "…", "castingTypes": ["divine"] }].`);
      continue;
    }
    const headings = headingsOf(set.magic);
    const marked = tally(entries(sections).map((section) => words(section.heading)));
    for (const [heading, times] of marked) {
      const stands = headings.get(heading) ?? 0;
      if (stands > 1 && times === 1) notes.push(`${where}: "${heading}" stands ${stands} times in the chapter, and its one mark counts for all of them. To tell them apart, give one mark for each, in the chapter's order; "castingTypes": [] is every caster.`);
      else if (stands > 1 && times !== stands) notes.push(`${where}: "${heading}" stands ${stands} times in the chapter and has ${times} marks; give one for each, in the chapter's order.`);
    }
    for (const [i, section] of sections.entries()) {
      const heading = isObject(section) ? words(section.heading) : '';
      // An empty list is a mark only where equal headings have one each: its own is for every caster.
      const everyCaster = (headings.get(heading) ?? 0) > 1 && marked.get(heading) > 1;
      if (!heading || !isWords(section.castingTypes) || (section.castingTypes.length === 0 && !everyCaster)) notes.push(`${where}, entry ${i + 1} should be { heading, castingTypes: [words] }.`);
      else if (!headings.has(heading)) notes.push(`${where}: "${heading}" isn't a heading in this rules set's magic chapter.`);
    }
  }

  for (const activity of entries(isObject(file.downtime) ? file.downtime.activities : undefined)) {
    const where = `downtime.activities: "${label(activity)}"`;
    icon(where, activity.icon);
    for (const key of ['classes', 'castingTypes']) {
      if (activity[key] !== undefined && !isWords(activity[key])) notes.push(`${where}: ${key} should be a list of words.`);
    }
  }
  return notes;
}
