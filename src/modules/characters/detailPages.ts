// The pages of the Player tab's Details (#1839; docs/specs/player-tab.md, PLT7; page 99, 99-P12 to P14, Q7; ptb-3,
// ptb-14): who the character is, each thing's whole entry as the book sets it out, then the player's own words. Pure.
// An entry with a `spread` (07) reads as that alone, word for word. One without reads as the pack's own fields: its
// words, its figures under the fields' names, its abilities, a class's restrictions (#554); no sentence of the app's.
// Nothing here says that something is left out (hard rule 5): a patron's `cult` and its stat block are never read, so
// not on the GM's view of the page either. Weapon skills (#2212; ptb-30; 99-P37, P38) alone has labels of the app's.
import { blurbOf, descriptionOf, languageList } from './creationGuide.ts';
import { classHeadings, raceHeadings } from './creationSteps.ts';
import { findLanguage, languagesRule } from './creationRules.ts';
import type { FieldDefinition } from './fields.ts';
import { alignmentEntry, fieldEntries, picksOf, raceAsShown, sourceOf, spreadOf, type EntryContext, type ListedEntry } from './listEntries.ts';
import { signedNumber } from './modifierColumns.ts';
import { patronEntry, type Patron, type PatronNames } from './patrons.ts';
import type { WeaponSkillModifier } from './weaponSkills.ts';
import { readRuleText, type RuleBlock } from '../library/ruleText.ts';
import { entryByRef } from '../library/stack.ts';

/** One page of Details. `V` is how the caller draws a value of the player's own (a tap that says how it's worked out). */
export interface DetailPage<V = string> {
  /** Its pin's key (`character_play.pins`, kind `detail`): never the pack's word for it. */
  key: string;
  /** Its name in the list at the left, in the pack's words ("Kindred"). */
  label: string;
  /** The page's own name: the entry's ("Bog folk"), else the label. */
  heading: string;
  /** What the character has, in a few words, for a pinned tile. */
  words: string;
  /** Under the heading: a patron's title. */
  byname?: string;
  /** Its name is only spoken: drawn, it would repeat the row just tapped (99-P37). */
  unnamed?: true;
  blocks: RuleBlock[];
  /** The pack's rule, under a thin line below the blocks (99-P37); never empty. */
  rule?: RuleBlock[];
  /** Its book and page; '' for none. */
  source: string;
  /** The pack its words are from: its own tables and links are found first. */
  packId: string | null;
  /** Below the line: the player's own, in place of blocks. */
  own?: V;
  /** A field the GM keeps hidden: only the GM's own sheet has it, and it can't be pinned. */
  hidden?: true;
}

type Page = Omit<DetailPage<never>, 'own'>;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const p = (words: string): RuleBlock[] => (words ? [{ kind: 'p', text: words }] : []);
const lead = (label: string, words: string): RuleBlock[] => (words ? [{ kind: 'lead', lead: label, text: words }] : []);

/** A pack's text as blocks: its own, or a paragraph for each line it writes. */
function textBlocks(raw: unknown): RuleBlock[] {
  const { value } = readRuleText(raw);
  if (value === null) return [];
  return typeof value === 'string' ? value.split('\n').flatMap((line) => p(line.trim())) : value.blocks;
}

/** Each ability by its name: a note in words beside it, a note in blocks (a table under its bullet) under it. */
function abilityBlocks(raw: unknown): RuleBlock[] {
  return (Array.isArray(raw) ? raw : []).filter(isRecord).flatMap((ability): RuleBlock[] => {
    const name = text(ability.name);
    if (!name) return [];
    const note = textBlocks(ability.note);
    if (note.length > 0 && typeof ability.note !== 'string') return [{ kind: 'h', text: name }, ...note];
    const words = text(ability.note) || text(ability.blurb) || text(ability.summary);
    return words ? lead(name, words) : p(name);
  });
}

/**
 * The fields a class or a race shows under their names: what each says is the pack's, never the app's sentence. The
 * requirement is written here: creation's line says how the player's scores meet it.
 */
const FACTS = new Set(['Score changes', 'Prime requisite', 'Hit die', 'Languages']);

/** The character's own class or race: the entry they name, else the one of that name. */
const ownEntry = (ctx: EntryContext, kind: 'class' | 'race', ref: string | null, name: string): ListedEntry | undefined =>
  entryByRef(ctx.all, kind, ref) ?? ctx.all.find((e) => e.kind === kind && same(e.name, name));

/** A class's or a race's whole entry, as Reference reads it (#1840), and whether it is the character's own class. */
export interface WholeEntry extends Pick<Page, 'blocks' | 'source' | 'packId'> {
  ownClass: boolean;
}

export function wholeEntry(ctx: EntryContext, className: string, kind: 'class' | 'race', entry: ListedEntry): WholeEntry {
  const own = kind === 'class' ? ownEntry(ctx, kind, ctx.classRef, className) : undefined;
  return { ...classOrRacePage(ctx, kind, entry), ownClass: !!own && own.packEntryId === entry.packEntryId && own.packId === entry.packId };
}

function classOrRacePage(ctx: EntryContext, kind: 'class' | 'race', entry: ListedEntry): Pick<Page, 'blocks' | 'source' | 'packId'> {
  const { spread } = spreadOf(ctx, entry);
  if (spread) return spread;
  const { data } = entry;
  // No scores: with them the prime requisite's line would add what they give.
  const headings = kind === 'race' ? raceHeadings(entry, {}, ctx.label, () => undefined, undefined, ctx.rulesSets) : classHeadings(entry, null, {}, ctx.rulesSets, ctx.label);
  return {
    blocks: [
      ...p(blurbOf(data)),
      ...descriptionOf(data).flatMap(p),
      ...lead('Requirement', isRecord(data.requirements) ? Object.entries(data.requirements).flatMap(([key, least]) => (typeof least === 'number' ? [`${ctx.label(key)} ${least}`] : [])).join(', ') : ''),
      ...headings.filter((h) => FACTS.has(h.label)).flatMap((h) => lead(h.label, h.text ?? '')),
      ...lead('Armour', text(data.armour)),
      ...lead('Weapons', text(data.weapons)),
      ...abilityBlocks(data.abilities),
      ...restrictionBlocks(data.restrictions),
    ],
    source: sourceOf(ctx, entry),
    packId: entry.packId ?? null,
  };
}

/** A class's restrictions, the book's lines in their order (#554). */
function restrictionBlocks(raw: unknown): RuleBlock[] {
  const items = (Array.isArray(raw) ? raw : []).map(text).filter(Boolean);
  return items.length > 0 ? [{ kind: 'list', items, numbered: false }] : [];
}

/** The page of each entry a list's field holds, one after the other; one alone gives the page its name. */
function pickedPage(ctx: EntryContext, row: { key: string; label: string; words: string }, field: FieldDefinition, value: unknown, fieldDefs: readonly FieldDefinition[]): Page | null {
  const found = picksOf(ctx, field, text(value), fieldDefs);
  if (!found || found.picked.length === 0) return null;
  const { step, list, picked } = found;
  const rolled = new Map(fieldEntries(ctx, field, value, fieldDefs).map((e) => [e.name, e.rolled ?? '']));
  const raws = Array.isArray(list?.data.entries) ? list.data.entries.filter(isRecord) : [];
  const pages = picked.map(([name, pick]) => {
    const at = step.list.entries.findIndex((e) => e.id === pick.entryId);
    const data = { source: step.list.source, ...raws[at] };
    const { spread } = spreadOf(ctx, { data, ...(list?.packId !== undefined ? { packId: list.packId } : {}) });
    const blurb = text(step.list.entries[at]?.blurb);
    const notes = textBlocks(raws[at]?.notes);
    const own = [...(notes.length === 1 && notes[0]?.kind === 'p' && same(notes[0].text, blurb) ? [] : p(blurb)), ...notes, ...abilityBlocks(raws[at]?.abilities)];
    return { name, blocks: [...(spread?.blocks ?? own), ...lead('Rolled', rolled.get(name) ?? '')], source: spread?.source ?? sourceOf(ctx, { data, ...(list?.packId !== undefined ? { packId: list.packId } : {}) }) };
  });
  const [only] = pages;
  return {
    ...row,
    heading: pages.length === 1 && only ? only.name : row.label,
    words: pages.length === 1 && only ? only.name : row.words,
    blocks: pages.length === 1 && only ? only.blocks : pages.flatMap(({ name, blocks }): RuleBlock[] => [{ kind: 'h', text: name }, ...blocks]),
    source: [...new Set(pages.map((one) => one.source).filter(Boolean))].join('; '),
    packId: list?.packId ?? null,
  };
}

/** The blocks without a stat block's line, which is the GM's: a heading or a box that held only that goes with it. */
function noStatLines(blocks: readonly RuleBlock[]): RuleBlock[] {
  const out: RuleBlock[] = [];
  let dropped = false;
  const close = () => {
    if (dropped && out.at(-1)?.kind === 'h') out.pop();
    dropped = false;
  };
  for (const block of blocks) {
    if (block.kind === 'statLine') {
      dropped = true;
      continue;
    }
    if (block.kind === 'h') close();
    if (block.kind !== 'box') out.push(block);
    else {
      const inside = noStatLines(block.blocks);
      if (inside.length > 0) out.push({ ...block, blocks: inside });
      else dropped = true;
    }
  }
  close();
  return out;
}

function patronPage(ctx: EntryContext, label: string, patron: Patron, names: PatronNames): Page {
  const page = { key: 'patron', label, heading: patron.name, words: patron.name, ...(patron.title ? { byname: patron.title } : {}), packId: patron.packId };
  const entry = entryByRef(ctx.all, 'patron', patron.id);
  const { spread } = entry ? spreadOf(ctx, entry) : {};
  if (spread) {
    // The name and the title that the book opens with stand over the words already.
    const blocks = noStatLines(spread.blocks);
    for (const said of [patron.name, patron.title]) if (said && blocks[0] && (blocks[0].kind === 'h' || blocks[0].kind === 'p') && same(blocks[0].text, said)) blocks.shift();
    return { ...page, blocks, source: spread.source };
  }
  // Creation's words on the GM's approval and on free garb are no text of the patron's.
  const read = patronEntry({ ...patron, needsGm: false, cult: '', garb: patron.garb.map((tier) => ({ ...tier, costGp: null })) }, names, '');
  return {
    ...page,
    blocks: [
      ...p(read.lead),
      ...read.description.flatMap(p),
      ...read.headings.filter((h) => !h.bullets).flatMap((h) => lead(h.label, h.text ?? '')),
      ...read.headings.flatMap((h): RuleBlock[] => (h.bullets ? [{ kind: 'h', text: h.label }, ...p(h.text ?? ''), ...h.bullets.flatMap((b) => lead(b.name, b.effect))] : [])),
    ],
    source: sourceOf(ctx, { data: { source: patron.source }, packId: patron.packId }),
  };
}

function languagesPage(ctx: EntryContext, { key, label, value, literacy, more }: LanguagesInput): Page {
  const rule = languagesRule(ctx.rulesSets);
  const known = languageList(value).map((named) => ({ named, found: findLanguage(rule, named)?.language }));
  return {
    key,
    label,
    heading: label,
    words: known.map(({ named, found }) => found?.name ?? named).join(', '),
    blocks: [
      ...known.flatMap(({ named, found }) => {
        const [first, ...rest] = [found?.blurb ?? '', found?.note ?? ''].filter(Boolean);
        return first ? [...lead(found!.name, first), ...rest.flatMap(p)] : p(found?.name ?? named);
      }),
      ...p(literacy),
      ...p(more > 0 ? `${more} more to choose` : ''),
    ],
    source: [...new Set(known.map(({ found }) => found?.source ?? '').filter(Boolean))].join('; '),
    packId: null,
  };
}

interface LanguagesInput {
  key: string;
  label: string;
  value: unknown;
  /** The line on reading and writing, in the pack's words; '' for none. */
  literacy: string;
  /** How many the character may still learn. */
  more: number;
}

export interface WeaponSkillsInput {
  /** The pack's word for the step, else "Weapon skills". */
  label: string;
  /** Each weapon picked, with what the attack counts for it; null for one typed by hand, which has no item to read. */
  picks: readonly { name: string; modifiers: readonly WeaponSkillModifier[] | null }[];
  /** What the attack counts for a weapon not picked; empty when the pack has no penalty. */
  unpicked: readonly WeaponSkillModifier[];
  /** Choices left; under 0 when the level or the rule changed after they were made. */
  toChoose: number;
  /** The pack's own words: the rule, then the one on specialising while that is on. */
  notes: readonly string[];
  source: string;
  packId: string | null;
}

/** "+2 to hit, +1 damage": a figure and its unit never part at a line's end. */
const figuresOf = ({ attack, damage }: WeaponSkillModifier) =>
  [attack !== 0 ? `${signedNumber(attack)}\u00a0to\u00a0hit` : '', damage !== 0 ? `${signedNumber(damage)}\u00a0damage` : ''].filter(Boolean).join(', ');

/** "Specialised, +2 to hit; not your class’s weapon, −3 to hit". */
const modifierWords = (modifiers: readonly WeaponSkillModifier[]) =>
  modifiers.map((m, i) => `${i === 0 ? m.label : m.label.charAt(0).toLowerCase() + m.label.slice(1)}, ${figuresOf(m)}`).join('; ');

function weaponSkillsPage(ctx: EntryContext, { label, picks, unpicked, toChoose, notes, source, packId }: WeaponSkillsInput): Page {
  const plain = unpicked.length > 0 ? 'No penalty' : '';
  const rule = notes.flatMap(textBlocks);
  return {
    key: 'who:weaponSkills',
    label,
    heading: label,
    unnamed: true,
    words: picks.map(({ name }) => name).join(', '),
    blocks: [
      ...p(toChoose > 0 ? `${toChoose} ${picks.length > 0 ? 'more ' : ''}to choose` : ''),
      ...picks.map(({ name, modifiers }): RuleBlock => ({ kind: 'lead', lead: name, text: modifiers ? modifierWords(modifiers) || plain : '' })),
      ...unpicked.flatMap((m) => lead(picks.length > 0 ? 'Any other weapon' : 'Any weapon', figuresOf(m))),
    ],
    ...(rule.length > 0 ? { rule } : {}),
    source: sourceOf(ctx, { data: { source }, ...(packId !== null ? { packId } : {}) }),
    packId,
  };
}

/** A value the character has under a label; `own` as the caller draws it. */
export interface OwnDetail<V> {
  key: string;
  label: string;
  words: string;
  own: V;
  /** A figure the app works out: never a pick from a list. */
  figure?: boolean;
}

export interface DetailsInput<V> {
  ctx: EntryContext;
  fieldDefs: readonly FieldDefinition[];
  /** The character's fields, for what a list's field holds. */
  values: Readonly<Record<string, unknown>>;
  /** What the sheet calls each, and the character's own; '' for none. */
  race: { label: string; name: string };
  klass: { label: string; name: string };
  alignment: { field: FieldDefinition; name: string } | null;
  /** `gone`: the name of a patron whose pack is no longer attached. */
  patron: { label: string; names: PatronNames; found: Patron | null; gone: string };
  languages: Omit<LanguagesInput, 'key'> | null;
  /** Null when the setting or the class has no such rule, or it is off: no page. */
  weaponSkills: WeaponSkillsInput | null;
  /** The sheet's other fields, in its order: one that a list feeds stands with who they are, any other below the line. */
  fields: readonly OwnDetail<V>[];
  /** Below the line, in this order, each when it has a value: the name, the looks, the party, the backstory. */
  own: readonly OwnDetail<V>[];
  hidden: readonly OwnDetail<V>[];
}

const has = (words: string) => words.trim() !== '' && words.trim() !== '—';

/** The pages as Details lists them: who they are, then the player's own, then what only the GM's sheet has. */
export interface DetailPages<V = string> {
  who: DetailPage<V>[];
  own: DetailPage<V>[];
  hidden: DetailPage<V>[];
}

export function detailPages<V>({ ctx, fieldDefs, values, race, klass, alignment, patron, languages, weaponSkills, fields, own, hidden }: DetailsInput<V>): DetailPages<V> {
  const bare = { blocks: [], source: '', packId: null };
  const entryPage = (kind: 'race' | 'class', ref: string | null, { label, name }: { label: string; name: string }): Page[] => {
    const entry = ownEntry(ctx, kind, ref, name);
    if (entry) return [{ key: kind, label, heading: entry.name, words: entry.name, ...classOrRacePage(ctx, kind, kind === 'race' ? raceAsShown(ctx, entry) : entry) }];
    return has(name) ? [{ key: kind, label, heading: name, words: name, ...bare }] : [];
  };
  const alignmentPage = (): Page[] => {
    if (!alignment || !has(alignment.name)) return [];
    const { field, name } = alignment;
    const found = alignmentEntry(ctx, field, name);
    const words = found ? [...textBlocks(found.lead), ...found.headings.flatMap((h) => textBlocks(h.text))] : [];
    return [{ key: 'alignment', label: field.label, heading: found?.name ?? name, words: found?.name ?? name, ...bare, blocks: words }];
  };
  const who: Page[] = [
    ...entryPage('race', ctx.raceRef, race),
    ...entryPage('class', ctx.classRef, klass),
    ...(patron.found ? [patronPage(ctx, patron.label, patron.found, patron.names)] : patron.gone ? [{ key: 'patron', label: patron.label, heading: patron.gone, words: patron.gone, ...bare }] : []),
    ...alignmentPage(),
    ...(languages && (languageList(languages.value).length > 0 || languages.more > 0) ? [languagesPage(ctx, { key: 'languages', ...languages })] : []),
    ...(weaponSkills ? [weaponSkillsPage(ctx, weaponSkills)] : []),
  ];
  const ownPage = ({ key, label, words, own: value }: OwnDetail<V>): DetailPage<V> => ({ key, label, words, heading: label, ...bare, own: value });
  const others: DetailPage<V>[] = [];
  for (const row of fields) {
    // A layout that writes its race or its class in a field too: it has its page already.
    if (!has(row.words) || who.some((page) => same(page.key, row.key))) continue;
    const field = fieldDefs.find((f) => f.key === row.key);
    const picked = field && !row.figure ? pickedPage(ctx, { key: row.key, label: row.label, words: row.words }, field, values[row.key], fieldDefs) : null;
    if (picked) who.push(picked);
    else others.push(ownPage(row));
  }
  return {
    who,
    own: [...own.filter((row) => has(row.words)).map(ownPage), ...others],
    hidden: hidden.filter((row) => has(row.words)).map((row) => ({ ...ownPage(row), hidden: true as const })),
  };
}
