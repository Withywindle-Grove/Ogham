// The magic chapter as data (loop 9a, spec magic-tab-read-and-cast, The readers, "The magic chapter"; mt-9, mt-30;
// page 84, frame 84-G1; G-139): each attached pack's `rulesSets[].magic`, word for word, cut into sections at its
// headings, the setting's first, then the other packs' under their own names. Pure: it reads the campaign's entries and
// never changes them; no word of its own but the source line's (the shared `sourceLine`). The sheet is MagicRulesSheet.
import { sourceLine } from '../library/describe.ts';
import { isRuleTextBlocks, readRuleText, type RuleBlock } from '../library/ruleText.ts';
import type { PackKind } from '../library/packFile.ts';
import type { SourceTitles } from '../library/sourceTitles.ts';

export interface ChapterSection {
  /** "<packId>:<n>", unique in the chapter: what a tile opens the sheet at. */
  id: string;
  /** The heading's words as written; null for words before the first heading (the screen names it). */
  title: string | null;
  /** The section's blocks under its heading, as the shared reader read them. */
  blocks: RuleBlock[];
  /** The chapter's page as the setting's source line ("From your setting: …"); null when the section has its own source block, or the pack gives none. */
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
function cut(blocks: readonly RuleBlock[]): { title: string | null; blocks: RuleBlock[] }[] {
  const out: { title: string | null; blocks: RuleBlock[] }[] = [];
  for (const block of blocks) {
    if (block.kind === 'h') out.push({ title: block.text, blocks: [] });
    else if (out.length === 0) out.push({ title: null, blocks: [block] });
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
        const source = isRecord(magic) ? sourceLine(magic.source, pack.shortName, () => undefined, undefined, pack.sourceTitles ?? {}) : null;
        return cut(magicBlocks(magic)).map((section) => ({ ...section, source: section.blocks.some((b) => b.kind === 'source') ? null : source }));
      })
      .map((section, n): ChapterSection => ({ id: `${pack.packId}:${n}`, ...section }));
    return sections.length > 0 ? [{ packId: pack.packId, name: pack.name, setting: pack === setting, sections }] : [];
  });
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
