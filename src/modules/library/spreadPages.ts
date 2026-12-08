// The spread's pages (fx2-29, the clean-break rule; spec fixes-loop-2, FX2-10, #751): pure. The screen measures each
// block and the page's height; this decides where the pages break. A page is filled in reading order, and a block
// that would break badly moves whole to the next page:
//   a heading      never the last thing on a page: it goes with at least the first part of what follows (two lines of
//                  a paragraph, two items of a list, the head and three rows of a long table, or the whole block)
//   a paragraph    splits only between lines, two on each page; one of four lines or fewer moves whole
//   a list         splits only between items, two on each page
//   a labelled line, and the header block (the run of labelled lines the spread opens with): never split
//   a table        one that fits a page moves whole; a longer one splits between rows, three on each page, each later
//                  part carrying its head row again and marked continued (the screen captions it "(continued)")
//   a page         never starts with white space (a block's space above is dropped at a page's top) nor ends with a
//                  heading; the last page may be short
// A block taller than a page, that the rule may not split, has a page of its own (the screen lets it scroll). For a
// screen that changes size, `topOf` and `pageOf` find the page holding the line that was at the top.
import type { RuleBlock } from './ruleText.ts';

/**
 * One block's measure, from the screen. `gap`: the space above it, dropped at a page's top. A block drawn as one piece
 * gives its `height`; a paragraph gives its lines' heights, a list its items', a table its rows' as `parts`, a table
 * also the height of its title and head row (`head`) and of a continued part's head ("(continued)" and the head row
 * again; `continuedHead`, else `head`).
 */
export type BlockMeasure = { gap?: number } & ({ height: number } | { parts: number[]; head?: number; continuedHead?: number });

/** A piece of a block on a page: its parts `from` to `to` (exclusive); a block drawn as one piece is 0 to 1. */
export interface PagePiece {
  block: number;
  from: number;
  to: number;
  /** A later part of a split table: its head row again, captioned "(continued)". */
  continued: boolean;
}

export type Page = PagePiece[];

/** A place in the text: a block, and a part (line, item or row) of it. */
export interface PagePlace {
  block: number;
  part: number;
}

/** At least this many parts on each side of a break, by kind (fx2-29). */
const MIN_SIDE: Partial<Record<RuleBlock['kind'], number>> = { p: 2, list: 2, table: 3 };
/** A paragraph of this many lines or fewer moves whole. */
const PARAGRAPH_WHOLE = 4;

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const partsOf = (m: BlockMeasure | undefined) => (m && 'parts' in m ? m.parts : null);
const totalOf = (m: BlockMeasure | undefined) => (!m ? 0 : 'parts' in m ? (m.head ?? 0) + sum(m.parts) : m.height);

/** The run of labelled lines the spread opens with (its header block): how many blocks it holds, 0 for none. */
const headerLength = (blocks: readonly RuleBlock[]) => {
  const n = blocks.findIndex((b) => b.kind !== 'lead');
  return n === -1 ? blocks.length : n;
};

/** The pages, from the blocks, each block's measure (by index) and the page's height. */
export function pagesOf(blocks: readonly RuleBlock[], measures: readonly BlockMeasure[], pageHeight: number): Page[] {
  const pages: Page[] = [];
  let cur: Page = [];
  let used = 0;
  const gapOf = (i: number) => (cur.length === 0 ? 0 : (measures[i]?.gap ?? 0));
  /** A page with nothing yet, or only headings: what comes next is placed here whatever its height. */
  const fresh = () => cur.every((x) => blocks[x.block]?.kind === 'h');
  /** Whether a block may split: its kind, enough parts for the sides, and (a table) taller than a page. */
  const splits = (i: number) => {
    const kind = blocks[i]?.kind;
    const min = kind ? MIN_SIDE[kind] : undefined;
    const parts = partsOf(measures[i]);
    if (min === undefined || !parts || parts.length < min * 2) return false;
    if (kind === 'p' && parts.length <= PARAGRAPH_WHOLE) return false;
    if (kind === 'table' && totalOf(measures[i]) <= pageHeight) return false;
    return true;
  };
  /** The least of a block that must share a heading's page (the heading's own row of the rule). */
  const firstPiece = (i: number): number => {
    if (i >= blocks.length) return 0;
    const m = measures[i];
    if (blocks[i]!.kind === 'h') return totalOf(m) + (measures[i + 1]?.gap ?? 0) + firstPiece(i + 1);
    if (!splits(i)) return totalOf(m);
    const head = m && 'parts' in m ? (m.head ?? 0) : 0;
    return head + sum(partsOf(m)!.slice(0, MIN_SIDE[blocks[i]!.kind]!));
  };
  const pieceHeight = (x: PagePiece, first: boolean) => {
    const m = measures[x.block];
    const gap = first ? 0 : (m?.gap ?? 0);
    const parts = partsOf(m);
    if (!m || !parts || !('parts' in m)) return gap + totalOf(m);
    const head = x.continued ? (m.continuedHead ?? m.head ?? 0) : x.from === 0 ? (m.head ?? 0) : 0;
    return gap + head + sum(parts.slice(x.from, x.to));
  };
  const place = (x: PagePiece) => {
    used += pieceHeight(x, cur.length === 0);
    cur.push(x);
  };
  /** Ends the page; headings at its foot go over with what follows them. */
  const breakPage = () => {
    let k = cur.length;
    while (k > 0 && blocks[cur[k - 1]!.block]?.kind === 'h') k -= 1;
    const carried = k > 0 ? cur.slice(k) : [];
    if (k > 0) pages.push(cur.slice(0, k));
    else if (cur.length > 0) pages.push(cur);
    cur = [];
    used = 0;
    carried.forEach(place);
  };
  const room = () => pageHeight - used;

  let i = 0;
  const header = headerLength(blocks);
  if (header > 1) {
    for (; i < header; i += 1) place({ block: i, from: 0, to: 1, continued: false });
  }
  for (; i < blocks.length; i += 1) {
    const kind = blocks[i]!.kind;
    const m = measures[i];
    if (kind === 'h') {
      if (!fresh() && gapOf(i) + totalOf(m) + (measures[i + 1]?.gap ?? 0) + firstPiece(i + 1) > room()) breakPage();
      place({ block: i, from: 0, to: 1, continued: false });
      continue;
    }
    if (!splits(i)) {
      if (!fresh() && gapOf(i) + totalOf(m) > room()) breakPage();
      place({ block: i, from: 0, to: partsOf(m)?.length ?? 1, continued: false });
      continue;
    }
    const parts = partsOf(m)!;
    const min = MIN_SIDE[kind]!;
    const measure = m as { gap?: number; parts: number[]; head?: number; continuedHead?: number };
    let from = 0;
    while (from < parts.length) {
      const head = from === 0 ? (measure.head ?? 0) : kind !== 'table' ? 0 : (measure.continuedHead ?? measure.head ?? 0);
      const space = room() - gapOf(i) - head;
      if (sum(parts.slice(from)) <= space) {
        place({ block: i, from, to: parts.length, continued: from > 0 && kind === 'table' });
        break;
      }
      let fit = 0;
      for (let height = 0; from + fit < parts.length && height + parts[from + fit]! <= space; fit += 1) height += parts[from + fit]!;
      let take = Math.min(fit, parts.length - from - min);
      if (take < min) {
        if (!fresh()) {
          breakPage();
          continue;
        }
        // A page too short for the rule: take what fits (at least one part), so the pages still end.
        take = Math.max(1, Math.min(fit, parts.length - from));
      }
      place({ block: i, from, to: from + take, continued: from > 0 && kind === 'table' });
      from += take;
      if (from < parts.length) breakPage();
    }
  }
  if (cur.length > 0) pages.push(cur);
  return pages;
}

/** The place at a page's top: its first block and part. */
export const topOf = (page: Page): PagePlace => ({ block: page[0]?.block ?? 0, part: page[0]?.from ?? 0 });

const before = (a: PagePlace, b: PagePlace) => a.block < b.block || (a.block === b.block && a.part <= b.part);

/** Which page holds a place (after a size change, the line that was at the top): the last page starting at or before it. */
export function pageOf(pages: readonly Page[], place: PagePlace): number {
  let found = 0;
  pages.forEach((page, n) => {
    if (page.length > 0 && before(topOf(page), place)) found = n;
  });
  return found;
}
