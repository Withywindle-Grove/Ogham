// A value that comes from a pack list opens its entry (ct3-11, ruled 2026-11-03: "every value that comes from a pack
// list — languages, moon sign, alignment, background, kindred, class — is tappable on the sheet and in creation and
// opens its entry: what it is, what it does, source and page"). Pure: from the setting's entries and rules sets to
// the entry pop-up's name, source line, one line and headings, built by the same heading readers creation uses
// (raceHeadings, classHeadings, traitHeadings, languageHeadings), so an entry reads the same wherever it opens.
// A value the list doesn't have (a typed Other…, a language of the GM's own) has no entry: it shows as words.
import { plainTrimmed } from '../library/linkMarks.ts';
import { packAndPage, type SourceTitles } from '../library/sourceTitles.ts';
import { raceAsPlayed } from './creation.ts';
import { blurbOf, descriptionOf, languageList, stepTitle } from './creationGuide.ts';
import { classHeadings, raceHeadings, STEP_TITLES, type EntryHeading, type Label } from './creationSteps.ts';
import { findLanguage, languagesRule } from './creationRules.ts';
import type { FieldDefinition } from './fields.ts';
import { layoutHints, traitHeadings, traitListsOf, traitPicksOf, traitPickWords, traitSteps } from './traitLists.ts';
import { entryRollPlan, rolledSpellOf, rolledSpellWords } from './traitSpellRoll.ts';
import { alignmentLine, alignmentRows } from './whoTheyAre.ts';
import type { Trait } from './bonuses.ts';
import type { RuleTextBlocks } from '../library/ruleText.ts';
import type { AbilityRoll } from '../library/abilityRoll.ts';
import { entryByRef, idsOfRef, resolveReplaced } from '../library/stack.ts';
import { countsHeading, type CountsContext } from './countsLine.ts';
import { savesOf } from './play.ts';
import { tablesOf } from '../expedition/placeRules.ts';
import { readSpread, spreadBlocks } from '../library/spread.ts';
import type { RuleBlock } from '../library/ruleText.ts';

/** A setting entry as the app holds it (a resolved library entry). */
export interface ListedEntry {
  kind: string;
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
  packId?: string;
}

/** An entry to open: its name, the source line ("Fen rules · p. 14"), its one line, and its headings. */
export interface ValueEntry {
  /** Unique on a screen: "<field key>:<id>", "race:<id>", "class:<id>". */
  key: string;
  name: string;
  meta: string;
  /**
   * The entry's one line (its blurb), or a trait's note: its words, or its blocks when the pack writes it in pf-18's
   * blocks (tfb-5), which the entry sets out one by one.
   */
  lead: string | RuleTextBlocks;
  /** A class's or kindred's descriptive paragraphs (its `description`), after the lead; absent for other entries. */
  description?: string[];
  headings: EntryHeading[];
  /** A trait entry's spell rolled under its pick (bq3-18): "Spark · cantrip, rolled 10 on d12"; absent without. */
  rolled?: string;
  /** An ability's one fixed chance (07 `roll`, plf-5): its pop-up's Roll line (plf-9); absent without one. */
  roll?: AbilityRoll;
  /** What is left of a limited ability's uses: its pop-up's Uses line, embers beside its label ("Uses per day"; 72-B2). */
  uses?: { left: number; spent: number; label: string };
  /**
   * A kindred's trait's or a picked trait-list entry's bonus hit points (07 `grantsTempHp`, ZS-T11), with the id kept as
   * their source: its entry offers "Take temporary hit points" after the Counts line (pp-28, pp-33; page 66). Absent on any
   * other entry, a class ability's included (M7's).
   */
  grantsTempHp?: { grant: Record<string, unknown>; sourceId: string };
  /**
   * A class's or kindred's spread as the book prints it (fx2-18, fx2-27; FX2-11a): the reader's blocks, the after-level
   * text last under its headings (B24), and the source line reading the pack's pages ("Fen Almanac, pp. 18 to 19",
   * B25); the pack it is from, for its links. Absent when the pack gives none: today's pop-up (fx2-28, B2).
   */
  spread?: { blocks: RuleBlock[]; source: string; packId: string | null };
  /** The pack a trait's words are from, for the links and the tables they name (72-B2); absent for other entries. */
  packId?: string;
}

/** What the entries are read from: the setting, and the character they're opened for. */
export interface EntryContext {
  all: readonly ListedEntry[];
  rulesSets: readonly Record<string, unknown>[];
  /** A pack's short name by its id ("Fen rules"); '' when unknown. */
  packName: (packId: string | undefined) => string;
  /** A pack's sources map by its id (07 meta.sourceTitles, G-212), so a source naming its book drops the short name. */
  packTitles?: (packId: string | undefined) => SourceTitles;
  /** The character's scores (a race's and class's requirement lines read them). */
  scores: Record<string, number>;
  /** An ability's short name. */
  label: Label;
  raceRef: string | null;
  classRef: string | null;
  /** The character's creation record, for a trait entry's rolled spell (`traitSpells`, bq3-18); left out: none shown. */
  creation?: unknown;
  /** The character's level, for a trait's Counts line (its bonus hit points for the level, pp-14); left out: no Counts line. */
  level?: number;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const join = (...parts: string[]) => parts.filter(Boolean).join(', ');
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * What a Counts line is worked out for (pp-14): the level, and a save's name as the setting's rules sets give it, found
 * by its key or id; its tile named by the word the tile shows, the save's short word (#718).
 */
export const countsContext = (rulesSets: readonly Record<string, unknown>[], level: number): CountsContext => {
  const saveOf = (key: string) => savesOf({ [`saves.${key}`]: '' }, rulesSets)[0];
  return { level, saveName: (key) => saveOf(key)?.name ?? key, saveTile: (key) => saveOf(key)?.short ?? key };
};

/**
 * A picked entry's headings with its Counts line (pp-14, #627) after what it does: after its Rules line when its words
 * are there (its `notes`), else first, before From, its words being the entry's lead (64-A3, 64-A6).
 */
function withCounts(headings: EntryHeading[], counts: EntryHeading[]): EntryHeading[] {
  const rules = headings.findIndex((h) => h.label === 'Rules');
  return rules < 0 ? [...counts, ...headings] : [...headings.slice(0, rules + 1), ...counts, ...headings.slice(rules + 1)];
}

/** "Fen rules · p. 12": the pack's short name and the entry's page. */
export const sourceOf = (ctx: EntryContext, entry: Pick<ListedEntry, 'data' | 'packId'>) => packAndPage(ctx.packName(entry.packId), text(entry.data.source), ctx.packTitles?.(entry.packId));

/** An entry's spread to open (FX2-11a), or nothing: its after-level text is not shown without one (B5). */
export const spreadOf = (ctx: EntryContext, entry: Pick<ListedEntry, 'data' | 'packId'>): Pick<ValueEntry, 'spread'> => {
  const spread = readSpread(entry.data);
  const blocks = spread ? spreadBlocks(spread, tablesOf(ctx.all, entry.packId ?? null)) : [];
  if (!spread || blocks.length === 0) return {};
  const source = spread.sources.length > 0 ? packAndPage(ctx.packName(entry.packId), spread.sources.join('; '), ctx.packTitles?.(entry.packId)) : sourceOf(ctx, entry);
  return { spread: { blocks, source, packId: entry.packId ?? null } };
};

// A renamed entry's old id (a character's stored kindred or class) finds the entry now (`entryByRef`, #315).
const findEntry = (ctx: EntryContext, kind: string, id: string | null) => entryByRef(ctx.all, kind, id) ?? null;

/**
 * A race as the character's class plays it (cs-4, `raceAsPlayed`; #2645), with its `description`, which is who they are
 * too: a class that replaces its traits leaves no word of them, so neither a book page (`spread`), which holds them.
 * The race as it stands when the class replaces nothing.
 */
export function raceAsShown(ctx: EntryContext, race: ListedEntry): ListedEntry {
  const played = raceAsPlayed(race, findEntry(ctx, 'class', ctx.classRef));
  if (!played || played === race || race.data.description === undefined) return played ?? race;
  return { ...played, data: { ...played.data, description: race.data.description } };
}

/** A race's entry (the race step's six headings), as the character's class plays it, or null when the setting doesn't have it. */
export function raceEntry(ctx: EntryContext, raceId: string | null): ValueEntry | null {
  const found = findEntry(ctx, 'race', raceId);
  if (!found) return null;
  const race = raceAsShown(ctx, found);
  const classNameOf = (id: string) => findEntry(ctx, 'class', id)?.name;
  // The kindred's own bonuses (on the kindred, not on any of its traits) get their Counts line here, on the kindred's
  // own entry opened from Kindred in Details (#627 ⚑2, ruled A). Only for a character (with its level).
  const { acBonus, saveBonus, xpBonus, retainerLoyaltyBonus } = race.data;
  const counts = ctx.level !== undefined ? countsHeading({ acBonus, saveBonus, xpBonus, retainerLoyaltyBonus }, countsContext(ctx.rulesSets, ctx.level)) : [];
  const headings = withCounts(raceHeadings(race, ctx.scores, ctx.label, classNameOf, undefined, ctx.rulesSets), counts);
  return { key: `race:${race.packEntryId}`, name: race.name, meta: sourceOf(ctx, race), lead: blurbOf(race.data), description: descriptionOf(race.data), headings, ...spreadOf(ctx, race) };
}

/** A class's entry (the class step's headings), or null when the setting doesn't have it. */
export function classEntry(ctx: EntryContext, classId: string | null): ValueEntry | null {
  const klass = findEntry(ctx, 'class', classId);
  if (!klass) return null;
  const races = ctx.all.filter((e) => e.kind === 'race');
  const race = findEntry(ctx, 'race', ctx.raceRef);
  const raceWord = stepTitle(ctx.rulesSets, 'race', STEP_TITLES.race);
  return { key: `class:${klass.packEntryId}`, name: klass.name, meta: sourceOf(ctx, klass), lead: blurbOf(klass.data), description: descriptionOf(klass.data), headings: classHeadings(klass, race, ctx.scores, ctx.rulesSets, ctx.label, races, raceWord, ctx.all.filter((e) => e.kind === 'spellList')), ...spreadOf(ctx, klass) };
}

/** An alignment's entry: its line from the pack's `alignmentNotes`, and the setting's general note. Null when the setting has none. */
export function alignmentEntry(ctx: EntryContext, field: Pick<FieldDefinition, 'key' | 'choices'>, value: string): ValueEntry | null {
  const row = alignmentRows(field.choices, ctx.rulesSets).find((r) => same(r.name, value));
  if (!row) return null;
  const general = plainTrimmed(alignmentLine(ctx.rulesSets));
  return { key: `${field.key}:${row.name}`, name: row.name, meta: '', lead: row.note, headings: general ? [{ label: 'About', text: general }] : [] };
}

/** Each language of a languages field the setting's list has, as an entry (its blurb, note and source). */
export function languageEntries(ctx: EntryContext, fieldKey: string, value: unknown): ValueEntry[] {
  const rule = languagesRule(ctx.rulesSets);
  return languageList(value).flatMap((named) => {
    const found = findLanguage(rule, named);
    if (!found) return [];
    const l = found.language;
    return [{ key: `${fieldKey}:${l.id}`, name: l.name, meta: l.source, lead: l.blurb, headings: l.note ? [{ label: 'Note', text: l.note }] : [] }];
  });
}

/**
 * What a field fed by a trait list holds: the field's own step (a per-race list by the character's race), the list's
 * entry in the setting, and each entry picked, once, with its name. An entry with a second choice (#2107) counts once
 * for each choice, named with it ("Bane (bog lurkers)"); a list rolled more than once (pf-16) holds several. Null for
 * a field no list feeds.
 */
export function picksOf(ctx: EntryContext, field: FieldDefinition, words: string, fieldDefs: readonly FieldDefinition[]) {
  const step = traitSteps(fieldDefs, traitListsOf(ctx.all), { layout: layoutHints(ctx.all), raceId: idsOfRef(ctx.all, 'race', ctx.raceRef) }).find((s) => s.field.key === field.key);
  if (!step) return null;
  const picked = [...new Map(traitPicksOf(step, words).flatMap((p) => ('entryId' in p ? [[traitPickWords(step.list, p), p] as const] : []))).entries()];
  return { step, list: ctx.all.find((e) => e.kind === 'traitList' && e.packEntryId === step.list.id), picked };
}

/**
 * The entries a sheet field's value opens (ct3-11): a race or class field (by its key), the alignment, each language,
 * or a trait list's entry (a field fed by a list, a per-race list by the character's race). Empty when the value
 * isn't from a pack list.
 */
export function fieldEntries(ctx: EntryContext, field: FieldDefinition, value: unknown, fieldDefs: readonly FieldDefinition[]): ValueEntry[] {
  const words = typeof value === 'string' ? value.trim() : '';
  if (!words) return [];
  const key = field.key.toLowerCase();
  if (key === 'race') {
    const race = entryByRef(ctx.all, 'race', words) ?? ctx.all.find((e) => e.kind === 'race' && same(e.name, words));
    const entry = race ? raceEntry(ctx, race.packEntryId) : null;
    return entry ? [entry] : [];
  }
  if (key === 'class') {
    const klass = entryByRef(ctx.all, 'class', words) ?? ctx.all.find((e) => e.kind === 'class' && same(e.name, words));
    const entry = klass ? classEntry(ctx, klass.packEntryId) : null;
    return entry ? [entry] : [];
  }
  if (key === 'alignment') {
    const entry = alignmentEntry(ctx, field, words);
    return entry ? [entry] : [];
  }
  if (key === 'languages') return languageEntries(ctx, field.key, words);
  const found = picksOf(ctx, field, words, fieldDefs);
  if (!found) return [];
  const { step, list, picked } = found;
  const itemName = (id: string) => resolveReplaced(ctx.all, 'item', id)?.name;
  return picked.flatMap(([name, pick]) => {
    const entry = step.list.entries.find((e) => e.id === pick.entryId);
    if (!entry) return [];
    // The spell rolled under the pick (bq3-18), from the creation record. The entry's Powers (mg-12) stay with the
    // pick step: on the sheet each power is its own Abilities row (G-213).
    const plan = entryRollPlan(entry.spellRoll, ctx.all);
    const rolled = plan ? rolledSpellOf(ctx.creation, step.list.id, entry.id) : null;
    const rolledWords = plan && rolled ? rolledSpellWords(rolled, plan) : '';
    return [
      {
        key: `${field.key}:${entry.id}${pick.choice ? `:${pick.choice}` : ''}`,
        name,
        meta: join(list ? ctx.packName(list.packId) : '', entry.source || step.list.source),
        lead: entry.blurb,
        headings: withCounts(
          [{ label: 'From', text: step.list.name }, ...traitHeadings(step.list, entry, itemName, plan?.what).filter((h) => !h.bullets), ...(rolledWords ? [{ label: 'Rolled', text: rolledWords }] : [])],
          ctx.level !== undefined ? countsHeading(entry, countsContext(ctx.rulesSets, ctx.level)) : [],
        ),
        ...(rolledWords ? { rolled: rolledWords } : {}),
        ...(entry.grantsTempHp ? { grantsTempHp: { grant: entry.grantsTempHp, sourceId: entry.id } } : {}),
      },
    ];
  });
}

/**
 * A kindred's or class's trait as an entry (cs-7, the full sheet's Traits section; ct3-11): what it does, its Counts
 * line (a kindred's trait's bonus hit points for the level, pp-14; with `counts`), where it's from, and when it starts
 * if later. `packName` is the short name of the pack the kindred or class comes from.
 */
export function traitEntry(trait: Trait, packName = '', counts?: CountsContext): ValueEntry {
  const whose = trait.from === 'kindred' ? 'Your kindred' : 'Your class';
  const headings: EntryHeading[] = [...(counts ? countsHeading(trait, counts) : []), { label: 'From', text: trait.sourceName ? `${whose}, ${trait.sourceName}` : whose }];
  if (trait.fromLevel !== null && trait.fromLevel > 1) headings.push({ label: 'When', text: `At level ${trait.fromLevel}` });
  if (trait.kind === 'disadvantage') headings.push({ label: 'Kind', text: 'A drawback' });
  return {
    key: `trait:${trait.key}`,
    name: trait.name,
    meta: join(packName, trait.source),
    lead: trait.noteBlocks ?? trait.note,
    headings,
    ...(trait.roll ? { roll: trait.roll } : {}),
    // A kindred's trait only: a class ability never carries it (`traitsOf`; M7's).
    ...(trait.grantsTempHp ? { grantsTempHp: { grant: trait.grantsTempHp, sourceId: trait.key } } : {}),
  };
}

/**
 * The same trait as a page of the new Player tab's Abilities (#1838; 99-P10, 99-P11): where it is from stands in the
 * source line ("Fen rules, Lantern Warden, p. 18"), and the level it starts at is the page's own line.
 */
export function traitPage(trait: Trait, packName: string, counts: CountsContext): ValueEntry {
  return {
    ...traitEntry(trait, packName),
    meta: join(packName, trait.sourceName, trait.source),
    headings: [...countsHeading(trait, counts), ...(trait.kind === 'disadvantage' ? [{ label: 'Kind', text: 'A drawback' }] : [])],
  };
}
