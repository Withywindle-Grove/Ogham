// The patron's page as data (specs/magic-tab.md, MGT12, #2136; page 104, frames 104-F1 to F6, F8 and Q21): the pack's
// whole entry (`patrons[].spread`, 07), cut where the book's pages end, and the rule on its disfavour. Pure; it adds no
// word of its own. A patron with fields and no `spread` reads as its entry always has (`patronEntry`), set out the same
// way. The screen is PatronEntrySheet.
import { chapterSection, type ChapterPack } from './magicChapter.ts';
import { patronEntry, type Patron, type PatronNames } from './patrons.ts';
import { plainLinks } from '../library/linkMarks.ts';
import { panelOf } from '../library/gmReference.ts';
import { readRuleText, type RuleBlock } from '../library/ruleText.ts';
import type { CampaignSetting } from '../library/settingInPlay.ts';
import { packAndPage } from '../library/sourceTitles.ts';
import { entryByRef } from '../library/stack.ts';

/** A part of a page: a heading's words, and what stands under it. */
export interface PagePart {
  heading: string | null;
  blocks: RuleBlock[];
}

/** What the book prints up to one source line: one opening of the book, or more where its words are long. */
export interface PatronLeaf {
  /** The name a later leaf opens with ("Prayers of Old Mother Sedge"); null when it has none. */
  name: string | null;
  parts: PagePart[];
  /** Its book and page; '' when the pack gives none. */
  source: string;
}

export interface PatronPage {
  /** The patron's title, in bold under its name; '' for none. */
  byname: string;
  /** None: the pack has no words for this patron (104-F8). */
  leaves: PatronLeaf[];
}

/** The level at which the patron gives or takes a spell its words name, a renamed spell found too; 1 when no swap says. */
export function swapLevel(patron: Pick<Patron, 'swaps'>, setting: CampaignSetting, spellId: string): number {
  const now = (id: string) => entryByRef(setting.all, 'spell', id) ?? id;
  const asked = now(spellId);
  return patron.swaps.find((s) => now(s.with) === asked || now(s.replaces) === asked)?.level ?? 1;
}

/** Blocks cut at their headings. */
export function partsOf(blocks: readonly RuleBlock[]): PagePart[] {
  const parts: PagePart[] = [];
  for (const block of blocks) {
    if (block.kind === 'h') parts.push({ heading: block.text, blocks: [] });
    else if (parts.length === 0) parts.push({ heading: null, blocks: [block] });
    else parts[parts.length - 1]!.blocks.push(block);
  }
  return parts;
}

/** A plain text as blocks: a paragraph for each line the pack writes. */
export function textBlocks(raw: unknown): RuleBlock[] {
  const { value } = readRuleText(raw);
  if (value === null) return [];
  if (typeof value !== 'string') return value.blocks;
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text): RuleBlock => ({ kind: 'p', text }));
}

const same = (a: string, b: string) => plainLinks(a).trim().toLowerCase() === b.trim().toLowerCase();

/** The printed entry's leaves; the name and the title it opens with stand in the page's first row, so they go. */
function spreadLeaves(patron: Patron, blocks: readonly RuleBlock[], sourceWords: (page: string) => string): PatronLeaf[] {
  let start = 0;
  for (const said of [patron.name, patron.title]) {
    const first = blocks[start];
    if (said && first && (first.kind === 'h' || first.kind === 'p') && same(first.text, said)) start += 1;
  }
  const leaves: PatronLeaf[] = [];
  let open: RuleBlock[] = [];
  const close = (source: string) => {
    const named = leaves.length > 0 && open[0]?.kind === 'h' && open[1]?.kind === 'h' ? open[0].text : null;
    const parts = partsOf(named === null ? open : open.slice(1));
    // A source line alone belongs to the words before it.
    if (parts.length === 0 && leaves.length > 0) leaves[leaves.length - 1]!.source = [leaves[leaves.length - 1]!.source, source].filter(Boolean).join('; ');
    else if (parts.length > 0) leaves.push({ name: named, parts, source });
    open = [];
  };
  for (const block of blocks.slice(start)) {
    if (block.kind === 'source') close(sourceWords(block.text));
    else open.push(block);
  }
  if (open.length > 0) close('');
  if (leaves.length > 0 && leaves.every((leaf) => !leaf.source)) leaves[leaves.length - 1]!.source = sourceWords(patron.source);
  return leaves;
}

/** A patron with no printed entry: its fields as `patronEntry` words them, the plain lines first, then each ladder. */
function fieldLeaves(patron: Patron, names: PatronNames, packName: string): PatronLeaf[] {
  // The pick's own line (the GM's approval) is creation's. Who may follow it is no text of the patron's: alone it is no page.
  const entry = patronEntry({ ...patron, needsGm: false }, names, packName);
  const lead = (label: string, text: string): RuleBlock => ({ kind: 'lead', lead: label, text });
  const words: RuleBlock[] = [entry.lead, ...entry.description].filter(Boolean).map((text) => ({ kind: 'p', text }));
  const lines = entry.headings.filter((h) => !h.bullets).map((h) => lead(h.label, h.text ?? ''));
  const ladders = entry.headings.flatMap((h): PagePart[] =>
    h.bullets ? [{ heading: h.label, blocks: [...(h.text ? [{ kind: 'p' as const, text: h.text }] : []), ...h.bullets.map((b) => lead(b.name, b.effect))] }] : [],
  );
  const own = words.length > 0 || ladders.length > 0 || entry.headings.some((h) => h.label !== 'Who follows');
  if (!own) return [];
  const first = [...words, ...lines];
  return [{ name: null, parts: [...(first.length > 0 ? [{ heading: null, blocks: first }] : []), ...ladders], source: entry.source }];
}

/** The patron's page, from the setting this person's device holds. */
export function patronPage(patron: Patron, setting: Pick<CampaignSetting, 'all' | 'packs'>, names: PatronNames): PatronPage {
  const pack = setting.packs.find((p) => p.packId === patron.packId);
  const blocks = textBlocks(entryByRef(setting.all, 'patron', patron.id)?.data.spread);
  const printed = spreadLeaves(patron, blocks, (page) => packAndPage(pack?.shortName ?? '', page, pack?.sourceTitles ?? {}));
  return { byname: patron.title, leaves: printed.length > 0 ? printed : fieldLeaves(patron, names, pack?.name ?? '') };
}

/** The rule on a patron's disfavour, whole. */
export interface DisfavourRule {
  title: string;
  /** The pack its words are from: its own tables and links are found first. */
  packId: string;
  parts: PagePart[];
  source: string;
}

/**
 * The rule that the patron's kind names (`patronKinds[].disfavour.ruleId`): that reference panel, as this person's
 * device holds it. Where the kind names none, or this person may not read it, the magic chapter's own section on
 * disfavour; null with neither.
 */
export function disfavourRule(setting: Pick<CampaignSetting, 'all' | 'packs'>, chapter: readonly ChapterPack[], ruleId: string): DisfavourRule | null {
  const panel = ruleId ? panelOf(setting.packs, setting.all, ruleId) : null;
  if (panel) {
    const pack = setting.packs.find((p) => p.packId === panel.packId);
    const parts = panel.entries.flatMap((entry): PagePart[] => {
      const blocks = [...textBlocks(entry.text).filter((b) => b.kind !== 'source'), ...(entry.tableId ? [{ kind: 'tableRef' as const, tableId: entry.tableId }] : [])];
      const heading = entry.heading && !same(entry.heading, panel.title) ? entry.heading : null;
      return heading || blocks.length > 0 ? [{ heading, blocks }] : [];
    });
    const pages = [...new Set(panel.entries.map((entry) => entry.source).filter(Boolean))].join('; ');
    if (parts.length > 0) return { title: panel.title, packId: panel.packId, parts, source: packAndPage(pack?.shortName ?? '', pages, pack?.sourceTitles ?? {}) };
  }
  const at = chapterSection(chapter, 'disfavour');
  const found = chapter.flatMap((pack) => pack.sections.map((section) => ({ pack, section }))).find(({ section }) => section.id === at);
  if (!found || found.section.blocks.length === 0) return null;
  const { pack, section } = found;
  const written = section.blocks.flatMap((b) => (b.kind === 'source' ? [b.text] : []));
  return { title: section.title ?? '', packId: pack.packId, parts: [{ heading: null, blocks: section.blocks.filter((b) => b.kind !== 'source') }], source: section.source ?? written.join('; ') };
}
