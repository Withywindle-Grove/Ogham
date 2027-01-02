// One section of a chapter of rules as the open book reads it: Reference (#1840) and the pop-up of a link to a rule
// (#2373) take their words from here, so a rule reads the same in both.
import type { ChapterEntry, ChapterSection } from '../modules/library/gearRules.ts';
import { plainRuleBlocks } from '../modules/library/plainRuleText.ts';
import type { RuleBlock as BookBlock, RuleTextBlocks } from '../modules/library/ruleText.ts';
import { leadName, type StepSection } from '../modules/library/stepWords.ts';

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

/**
 * What the book says of one choice of a creation step, as one text (#2492, #2500): each further block under its small
 * heading. A block named as the choice has none, nor has one that opens with its own name as a lead. None: undefined.
 */
export function choiceWords(sections: readonly StepSection[], name: string): RuleTextBlocks | undefined {
  const blocks = sections.flatMap((section): BookBlock[] => {
    const { blocks: said } = sectionWords(section);
    const [first] = said;
    const named = section.title.toLowerCase() === name.trim().toLowerCase() || (first?.kind === 'lead' && leadName(first.lead) === section.title);
    return named ? said : [{ kind: 'h', text: section.title }, ...said];
  });
  return blocks.length > 0 ? { blocks } : undefined;
}
