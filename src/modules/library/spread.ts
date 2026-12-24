// A class's or a kindred's spread as the book prints it (fx2-18, fx2-19, fx2-23; spec fixes-loop-2, FX2-10, #751): the
// reader of the two pack fields, `spread` (rule text in blocks, pf-18, in the book's order; the header block is the run
// of `lead` blocks it opens with) and `afterLevel` (`[{ level, text }]`, the text that holds from that level, plain
// words or blocks), and the blocks the pages are made from (spreadPages.ts). Pure; nothing here is a screen. The
// checker's half is scripts/pack-spread.mjs. A table the spread names by id (`tableRef`) becomes a table written in place
// (#2093), so the pages draw both alike.
import type { TableOf } from '../expedition/placeRules.ts';
import { wholeTable } from '../expedition/tables.ts';
import { readRuleText, readWordsOrBlocks, type RuleBlock, type WordsOrBlocks } from './ruleText.ts';

export interface AfterLevelText {
  /** A whole number of 1 or more. */
  level: number;
  text: WordsOrBlocks;
}

export interface Spread {
  /** The spread's blocks, in the book's order, its source blocks left out. */
  blocks: RuleBlock[];
  /** The spread's source lines ("pp. 18 to 19"), for the pop-up's foot. */
  sources: string[];
  /** The after-level text, in level order (an entry with a bad level or no words is left out; the checker names it). */
  afterLevel: AfterLevelText[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The words "After reaching level 8": the sub-heading each after-level text sits under (fx2-23, B24). */
export const afterLevelHeading = (level: number) => `After reaching level ${level}`;

/**
 * An entry's spread, or null when its pack gives none (or none that can be read): then the entry keeps today's pop-up
 * (fx2-28, B2), and its after-level text is not shown (B5).
 */
export function readSpread(data: Record<string, unknown>): Spread | null {
  const { value } = readRuleText(data.spread);
  if (value === null) return null;
  const all: RuleBlock[] = typeof value === 'string' ? (value.trim() ? [{ kind: 'p', text: value.trim() }] : []) : value.blocks;
  const blocks = all.filter((b) => b.kind !== 'source');
  if (blocks.length === 0) return null;
  const sources = all.flatMap((b) => (b.kind === 'source' ? [b.text] : []));
  const afterLevel = (Array.isArray(data.afterLevel) ? data.afterLevel : [])
    .flatMap((raw: unknown) => {
      if (!isObject(raw) || typeof raw.level !== 'number' || !Number.isInteger(raw.level) || raw.level < 1) return [];
      const text = readWordsOrBlocks(raw.text);
      return text.words || text.blocks ? [{ level: raw.level, text }] : [];
    })
    .sort((a, b) => a.level - b.level);
  return { blocks, sources, afterLevel };
}

/**
 * The blocks with each table named by id written in its place, a box's own included, from the tables the reader's
 * setting holds. One it does not hold (a GM's table, which the database never sends a player; an id naming none) is left
 * out, and so is an untitled box left with nothing in it, as in a spell's notes (07, "A table by id").
 */
function withNamedTables(blocks: readonly RuleBlock[], tableOf: TableOf): RuleBlock[] {
  return blocks.flatMap((block): RuleBlock[] => {
    if (block.kind === 'tableRef') {
      const table = tableOf(block.tableId);
      return table ? [{ kind: 'table', title: table.name, die: table.die, ...wholeTable(table) }] : [];
    }
    if (block.kind !== 'box') return [block];
    const inside = withNamedTables(block.blocks, tableOf);
    return inside.length === 0 && !block.title ? [] : [{ ...block, blocks: inside }];
  });
}

/**
 * The blocks the pages are made from, in reading order: the spread's, then each after-level text under its heading,
 * in level order (B24). Plain after-level words are one paragraph. `tableOf` finds the tables the texts name by id
 * (`tablesOf` over the reader's setting); without it they draw nothing. An after-level text with nothing left to draw
 * loses its heading too. No blocks at all when the spread itself has nothing left: the entry then has no pages, and its
 * after-level text is not shown on its own (B5).
 */
export function spreadPageBlocks(spread: Spread, tableOf: TableOf = () => null): RuleBlock[] {
  const own = withNamedTables(spread.blocks, tableOf);
  if (own.length === 0) return [];
  return [
    ...own,
    ...spread.afterLevel.flatMap(({ level, text }): RuleBlock[] => {
      const blocks = text.blocks ? withNamedTables(text.blocks.blocks.filter((b) => b.kind !== 'source'), tableOf) : [{ kind: 'p' as const, text: text.words }];
      return blocks.length > 0 ? [{ kind: 'h', text: afterLevelHeading(level) }, ...blocks] : [];
    }),
  ];
}
