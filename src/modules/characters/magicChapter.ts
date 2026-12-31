// The magic chapter as data (loop 9a, spec magic-tab-read-and-cast, The readers, "The magic chapter"; mt-9, mt-30;
// specs/magic-tab.md, MGT13; page 104, 104-G1 and G2): each attached pack's `rulesSets[].magic`, word for word, cut
// into sections at its headings, the setting's first, then the other packs' under their own names; and the chapter as
// one kind of caster reads it (`chapterFor`). Pure: it reads the campaign's entries and never changes them, with no
// word of its own. The screen is MagicRulesSheet.
import { sourcePlace } from '../library/describe.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { magicSectionCasters } from '../library/magicTabFields.ts';
import { isRuleTextBlocks, readRuleText, type RuleBlock } from '../library/ruleText.ts';
import type { PackKind } from '../library/packFile.ts';
import type { SourceTitles } from '../library/sourceTitles.ts';

export interface ChapterSection {
  /** "<packId>:<n>", unique in the chapter: what a tile opens the sheet at. */
  id: string;
  /** The heading's words as written; null for words before the first heading (the screen names it). */
  title: string | null;
  /** A sub-heading (07, `{ h, sub: true }`): it stands under the heading before it (#1292). */
  sub: boolean;
  /** The kinds of caster `magic.sections` gives it to; empty: every caster. */
  casters: string[];
  /** The section's blocks under its heading, as the shared reader read them. */
  blocks: RuleBlock[];
  /** The chapter's book and page ("Fen rules, p. 6"); null when the section has its own source block, or the pack gives none. */
  source: string | null;
}

export interface ChapterPack {
  packId: string;
  name: string;
  /** The campaign's setting (the lowest setting pack in the stack): shown first, as "Your setting". */
  setting: boolean;
  sections: ChapterSection[];
}

export interface ChapterPackInput {
  packId: string;
  name: string;
  shortName: string;
  kind: PackKind;
  sourceTitles?: SourceTitles;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A rules set's magic as rule text: its `text`, or the section itself when it is words or `{ blocks }`. */
function magicText(magic: unknown): unknown {
  if (typeof magic === 'string' || isRuleTextBlocks(magic)) return magic;
  return isRecord(magic) ? magic.text : undefined;
}

/** One rules set's magic, as blocks: a plain string is one paragraph. */
function magicBlocks(magic: unknown): RuleBlock[] {
  const { value } = readRuleText(magicText(magic));
  if (value === null) return [];
  if (typeof value === 'string') return value.trim() ? [{ kind: 'p', text: value.trim() }] : [];
  return value.blocks;
}

/** Blocks cut at their headings: what stands before the first heading is a section with no title. */
function cut(blocks: readonly RuleBlock[]): Pick<ChapterSection, 'title' | 'sub' | 'blocks'>[] {
  const out: Pick<ChapterSection, 'title' | 'sub' | 'blocks'>[] = [];
  for (const block of blocks) {
    // A sub-heading with no heading before it is a heading.
    if (block.kind === 'h') out.push({ title: plainLinks(block.text), sub: block.sub === true && out.some((s) => s.title !== null), blocks: [] });
    else if (out.length === 0) out.push({ title: null, sub: false, blocks: [block] });
    else out[out.length - 1]!.blocks.push(block);
  }
  return out.filter((section) => section.title !== null || section.blocks.length > 0);
}

/**
 * Every attached pack's magic rules (84-G1). `packs` are the campaign's stack, top first, as every campaign reader
 * takes them; `entries` the campaign's, each with its pack. The setting (the lowest setting pack) comes first, then the
 * others from the bottom of the stack up. A pack with no magic rules, or none that can be read, is left out,
 * and so is a rules set an option switches off (#1971).
 */
export function magicChapter(packs: readonly ChapterPackInput[], entries: readonly { packId: string; kind: string; data: Record<string, unknown>; optionOff?: string }[]): ChapterPack[] {
  const lowestFirst = [...packs].reverse();
  const setting = lowestFirst.find((pack) => pack.kind === 'setting') ?? null;
  const ordered = setting ? [setting, ...lowestFirst.filter((pack) => pack !== setting)] : lowestFirst;
  return ordered.flatMap((pack): ChapterPack[] => {
    const sections = entries
      .filter((entry) => entry.packId === pack.packId && entry.kind === 'rulesSet' && !entry.optionOff && entry.data.magic !== undefined)
      .flatMap((entry) => {
        const magic = entry.data.magic;
        const source = isRecord(magic) ? sourcePlace(magic.source, pack.shortName, () => undefined, undefined, pack.sourceTitles ?? {}) : null;
        const cuts = cut(magicBlocks(magic));
        // Which of the equal headings a section is (#2287): a pack may mark each of them.
        const titled = (among: typeof cuts, title: string | null) => among.filter((s) => s.title?.trim() === title?.trim()).length;
        return cuts.map((section, n) => ({
          ...section,
          casters: magicSectionCasters(magic, section.title ?? '', { nth: titled(cuts.slice(0, n), section.title), count: titled(cuts, section.title) }),
          source: section.blocks.some((b) => b.kind === 'source') ? null : source,
        }));
      })
      .map((section, n): ChapterSection => ({ id: `${pack.packId}:${n}`, ...section }));
    return sections.length > 0 ? [{ packId: pack.packId, name: pack.name, setting: pack === setting, sections }] : [];
  });
}

/** A section as one kind of caster finds it in the contents: `opens` is the section whose words a tap shows. */
export interface ReadSection extends ChapterSection {
  opens: string;
}

export interface ReadPack extends ChapterPack {
  sections: ReadSection[];
}

/**
 * The chapter as a caster of this kind reads it (104-G1 against G2): without the sections marked for another kind, nor
 * the sub-headings under them; null, a class whose pack names no kind, reads every section. No heading opens a blank
 * page (#1453): one with no words of its own opens its first sub-heading with words, or, where its pack marks no
 * sub-headings under it, the next heading with words. One with nothing to open is left out, and so is a pack with no
 * section left.
 */
export function chapterFor(chapter: readonly ChapterPack[], castingType: string | null): ReadPack[] {
  const reads = (section: ChapterSection) => castingType === null || section.casters.length === 0 || section.casters.includes(castingType);
  return chapter.flatMap((pack) => {
    const groups: { head: ChapterSection; marked: boolean; subs: ChapterSection[] }[] = [];
    for (const section of pack.sections) {
      const last = groups.at(-1);
      if (!section.sub || !last) groups.push({ head: section, marked: false, subs: [] });
      else {
        last.marked = true;
        if (reads(section) && section.blocks.length > 0) last.subs.push(section);
      }
    }
    const shown = groups.filter((group) => reads(group.head));
    const sections = shown.flatMap(({ head, marked, subs }, n): ReadSection[] => {
      const below = marked ? subs : shown.slice(n + 1).flatMap((group) => [group.head, ...group.subs]);
      const opens = head.blocks.length > 0 ? head : below.find((section) => section.blocks.length > 0);
      return opens ? [{ ...head, opens: opens.id }, ...subs.map((sub) => ({ ...sub, opens: sub.id }))] : [];
    });
    return sections.length > 0 ? [{ ...pack, sections }] : [];
  });
}

/** Where the open book starts: the first section marked for this kind of caster, else the first; null with none. */
export function chapterStart(chapter: readonly ChapterPack[], castingType: string | null): string | null {
  const sections = chapter.flatMap((pack) => pack.sections);
  return (sections.find((section) => castingType !== null && section.casters.includes(castingType)) ?? sections[0])?.id ?? null;
}

/**
 * The words a heading about each topic starts a word with ("Casting spells", "Turning the restless"; Memorise's foot,
 * MP-3: "Memorising spells", and "Lost spell books" with no book at hand, 84-C1 and 84-C2).
 */
const TOPICS = { casting: /\bcast/i, turning: /\bturn/i, memorising: /\bmemori[sz]/i, lostBooks: /\blost\b.*\bbooks?\b/i, divine: /\bdivine\b|\bpray/i, disfavour: /\bdisfavou?r|\bdispleas/i } as const;

/**
 * The section a tile or a sheet's rules link opens the chapter at (84-B1: Casting at casting, Turn the undead at
 * turning; 84-C1: Memorise's "Rules: Memorising spells"; 84-D1 and 84-D2: Pray's "Rules: Divine magic" and "Rules: Deity
 * disfavour"): the first heading
 * about it, the setting's before another pack's; null when no heading is (the sheet opens at its start). Read from the
 * headings' words, the only place the pack says it.
 */
export function chapterSection(chapter: readonly ChapterPack[], topic: keyof typeof TOPICS): string | null {
  for (const pack of chapter) {
    const found = pack.sections.find((section) => section.title !== null && TOPICS[topic].test(section.title));
    if (found) return found.id;
  }
  return null;
}
