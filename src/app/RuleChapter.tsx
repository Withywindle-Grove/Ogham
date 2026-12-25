// A chapter of rules a pack marks (`rulesFor`, gearRules.ts), as a sheet reads it: which sections this reader may read,
// one section's words in the book format, and the line that says where they stand. Equipment rules (85-G1, #1030) and
// the rule reader (97-G69, #1742) draw their pages from here, so a rule reads the same in both.
import { useMemo } from 'react';
import { blocksOfRead, tableBlock, tablesOf, type RuleBlock, type TableOf } from '../modules/expedition/placeRules.ts';
import type { adventuringChapter, ChapterEntry, ChapterPack, ChapterSection } from '../modules/library/gearRules.ts';
import { plainRuleBlocks } from '../modules/library/plainRuleText.ts';
import type { RuleBlock as BookBlock } from '../modules/library/ruleText.ts';
import type { RuleSource } from '../modules/library/ruleGroups.ts';
import { ownEntriesOf, ruleSourcesOf, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { RuleText } from '../ui/RuleText.tsx';

export type ChapterSetting = Pick<CampaignSetting, 'packs' | 'all' | 'ownEntries' | 'ruleSources'>;

/** The campaign's rule sources; a setting built by hand has them read from its packs. */
export const sourcesOf = (setting: ChapterSetting): RuleSource[] =>
  setting.ruleSources ?? ruleSourcesOf(setting.packs, (packId) => setting.all.filter((e) => e.packId === packId), (packId) => ownEntriesOf(setting, packId));

/**
 * The chapter this reader may read: the GM every section; anyone else none the pack keeps for the GM (the database
 * never sends them, B7; left out here too, hard rule 5), and not Pursuit (gearRules.ts). A pack left with nothing is left out.
 */
export function chapterFor(read: typeof adventuringChapter, setting: ChapterSetting, gm: boolean): ChapterPack[] {
  return read(sourcesOf(setting), (packId) => ownEntriesOf(setting, packId))
    .map((pack) => ({ ...pack, sections: pack.sections.filter((s) => gm || !(s.gmOnly || s.leftOut)) }))
    .filter((pack) => pack.sections.length > 0);
}

/** Where a section stands in its source: the words given, then its pages as the pack writes them, each once. */
export function sourceWords(section: ChapterSection, ...before: readonly (string | null)[]): string {
  return [...before, ...new Set(section.entries.map((e) => e.source))].filter(Boolean).join(', ');
}

/**
 * One entry's words as the book sets them out: plain words a line each, heading lines and a "|" table read as such
 * (F-072, #1367), or its blocks; then the table the pack names beside them, before a closing source line (#1947).
 */
function entryBlocks(entry: ChapterEntry, tableOf: TableOf): RuleBlock[] {
  const said = typeof entry.text === 'string' ? plainRuleBlocks(entry.text) : blocksOfRead(entry.text, tableOf);
  const table = entry.tableId ? tableOf(entry.tableId) : null;
  if (!table) return said;
  const end = said.at(-1)?.kind === 'source' ? said.length - 1 : said.length;
  return [...said.slice(0, end), tableBlock(table), ...said.slice(end)];
}

/** An entry's words as the open book reads them (`BookBlocks`): links and named tables kept as the pack wrote them. */
function bookBlocks({ text, tableId }: ChapterEntry): BookBlock[] {
  const said =
    typeof text !== 'string'
      ? text.blocks
      : plainRuleBlocks(text).flatMap((b): BookBlock[] => (b.kind === 'table' ? [{ kind: 'table', title: b.title, die: null, columns: b.columns, rows: b.rows }] : b.kind === 'p' || b.kind === 'h' ? [{ kind: b.kind, text: b.text }] : []));
  return tableId ? [...said, { kind: 'tableRef', tableId }] : said;
}

/** One section's words as one entry of the open book (Reference, #1840): the headings among them, its pages apart, each once. */
export function sectionWords(section: ChapterSection): { blocks: BookBlock[]; source: string } {
  const blocks: BookBlock[] = [];
  const pages: string[] = [];
  for (const entry of section.entries) {
    // The page's own name says it already.
    if (entry.heading && entry.heading !== section.title) blocks.push({ kind: 'h', text: entry.heading });
    for (const block of bookBlocks(entry)) {
      if (block.kind === 'source') pages.push(block.text);
      else blocks.push(block);
    }
    pages.push(entry.source);
  }
  return { blocks, source: [...new Set(pages.filter(Boolean))].join('; ') };
}

/** One section's words, whole and in the pack's order, each entry under its own heading. */
export function RuleEntries({ setting, packId, section }: { setting: ChapterSetting; packId: string; section: ChapterSection }) {
  // A table the words name by id draws where it stands, the page's own pack's first (pp-9).
  const tableOf = useMemo(() => tablesOf(setting.all, packId), [setting.all, packId]);
  return section.entries.map((entry) => (
    <div key={entry.key}>
      {entry.heading && <h4 className="book-subhead">{entry.heading}</h4>}
      <RuleText blocks={entryBlocks(entry, tableOf)} className="rule-text--book" />
    </div>
  ));
}
