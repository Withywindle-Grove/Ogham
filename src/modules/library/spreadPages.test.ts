// The clean-break page function (fx2-29; spec fixes-loop-2, FX2-10, #751, seam 1): one case for each row of the
// ruling's table, and one for a size change. Heights are invented figures; a page is 100 high and a line 10 unless said.
import { describe, expect, it } from 'vitest';
import type { RuleBlock } from './ruleText.ts';
import { pageOf, pagesOf, topOf, type BlockMeasure, type Page } from './spreadPages.ts';

const lead = (lead: string): RuleBlock => ({ kind: 'lead', lead, text: 'Words.' });
const h = (text: string): RuleBlock => ({ kind: 'h', text });
const p = (text: string): RuleBlock => ({ kind: 'p', text });
const list = (n: number): RuleBlock => ({ kind: 'list', items: Array.from({ length: n }, (_, i) => `Item ${i + 1}`), numbered: false });
const table = (n: number): RuleBlock => ({ kind: 'table', title: 'Lamp oil', die: null, columns: ['Level', 'Flasks'], rows: Array.from({ length: n }, (_, i) => [`${i + 1}`, '1']) });
const tens = (n: number) => Array.from({ length: n }, () => 10);
const lines = (n: number, gap?: number): BlockMeasure => ({ parts: tens(n), ...(gap === undefined ? {} : { gap }) });
const whole = (height: number, gap?: number): BlockMeasure => ({ height, ...(gap === undefined ? {} : { gap }) });

/** Each page as "block:from-to", a "+" after a continued part. */
const shape = (pages: Page[]) => pages.map((page) => page.map((x) => `${x.block}:${x.from}-${x.to}${x.continued ? '+' : ''}`));

describe('the clean-break rule (fx2-29), row by row', () => {
  // Purpose: a heading is never the last thing on a page; it goes with at least the first two lines of what follows.
  it('a heading goes with the first two lines of what follows', () => {
    // Room for the heading and one line only: the heading moves.
    expect(shape(pagesOf([p('Opening.'), h('Keeping the lamps'), p('Lamps.')], [whole(80), whole(10), lines(6)], 100))).toEqual([['0:0-1'], ['1:0-1', '2:0-6']]);
    // Room for the heading and two lines: they stay, the rest follows.
    expect(shape(pagesOf([p('Opening.'), h('Keeping the lamps'), p('Lamps.')], [whole(70), whole(10), lines(6)], 100))).toEqual([['0:0-1', '1:0-1', '2:0-2'], ['2:2-6']]);
  });

  // Purpose: a paragraph splits only between lines, never leaving a lone first line at a page's foot nor a lone last
  // line at the next page's top.
  it('a paragraph splits between lines with at least two on each page', () => {
    // One line's room: no orphan, the paragraph moves whole.
    expect(shape(pagesOf([p('Opening.'), p('Lamps.')], [whole(90), lines(6)], 100))).toEqual([['0:0-1'], ['1:0-6']]);
    // Seven lines' room for eight: no widow, six stay and two go.
    expect(shape(pagesOf([p('Opening.'), p('Lamps.')], [whole(30), lines(8)], 100))).toEqual([['0:0-1', '1:0-6'], ['1:6-8']]);
  });

  // Purpose: a paragraph of four lines or fewer is never split; it moves whole.
  it('a paragraph of four lines or fewer moves whole', () => {
    expect(shape(pagesOf([p('Opening.'), p('Lamps.')], [whole(70), lines(4)], 100))).toEqual([['0:0-1'], ['1:0-4']]);
  });

  // Purpose: a list splits only between items, with at least two on each page; one too short to split moves whole.
  it('a list splits between items with at least two on each page', () => {
    expect(shape(pagesOf([p('Opening.'), list(5)], [whole(60), lines(5)], 100))).toEqual([['0:0-1', '1:0-3'], ['1:3-5']]);
    expect(shape(pagesOf([p('Opening.'), list(3)], [whole(80), lines(3)], 100))).toEqual([['0:0-1'], ['1:0-3']]);
  });

  // Purpose: a labelled line is never split, and the header block (the run of labelled lines that opens the spread)
  // moves whole, even when it is taller than a page.
  it('a labelled line and the header block are never split', () => {
    expect(shape(pagesOf([p('Opening.'), lead('Hit dice')], [whole(80), whole(30)], 100))).toEqual([['0:0-1'], ['1:0-1']]);
    expect(shape(pagesOf([lead('Requirement'), lead('Hit dice'), lead('Armour'), p('Lamps.')], [whole(40), whole(40), whole(40), whole(30)], 100))).toEqual([
      ['0:0-1', '1:0-1', '2:0-1'],
      ['3:0-1'],
    ]);
  });

  // Purpose: a table that fits on one page is never split: it moves whole to the next page.
  it('a table that fits a page moves whole', () => {
    expect(shape(pagesOf([p('Opening.'), table(5)], [whole(50), { parts: tens(5), head: 10 }], 100))).toEqual([['0:0-1'], ['1:0-5']]);
  });

  // Purpose: a table longer than a page splits between rows, at least three on each page, each later part carrying the
  // head row again and marked continued.
  it('a long table splits between rows, three on each side, the head again on each continued part', () => {
    const t = (): BlockMeasure => ({ parts: tens(12), head: 10, continuedHead: 20 });
    expect(shape(pagesOf([p('Opening.'), table(12)], [whole(40), t()], 100))).toEqual([['0:0-1', '1:0-5'], ['1:5-12+']]);
    // Room for the head and one row: fewer than three, so the table starts on the next page.
    expect(shape(pagesOf([p('Opening.'), table(12)], [whole(80), t()], 100))).toEqual([['0:0-1'], ['1:0-9'], ['1:9-12+']]);
  });

  // Purpose: no page starts with white space (a block's space above is dropped at a page's top), and no page ends with
  // a heading, even when what follows it is taller than a page.
  it('a page never starts with white space or ends with a heading', () => {
    expect(shape(pagesOf([p('Opening.'), p('Lamps.'), p('Oil.')], [whole(30), whole(80, 20), whole(20, 0)], 100))).toEqual([['0:0-1'], ['1:0-1', '2:0-1']]);
    expect(shape(pagesOf([p('Opening.'), h('Keeping the lamps'), { kind: 'box', title: null, blocks: [p('Lamps.')] }], [whole(50), whole(10), whole(120)], 100))).toEqual([
      ['0:0-1'],
      ['1:0-1', '2:0-1'],
    ]);
  });
});

describe('a size change (fx2-29, the page row)', () => {
  // Purpose: when the screen changes size, the pages break again and the page shown is the one holding the line that
  // was at the top.
  it('the page holding the top line stays', () => {
    const blocks = [p('Opening.'), p('Lamps.'), list(6), p('Oil.')];
    const wide = pagesOf(blocks, [lines(5), lines(9), lines(6), lines(5)], 100);
    const top = topOf(wide[1]!);
    expect(top).toEqual({ block: 1, part: 5 });
    const narrow = pagesOf(blocks, [lines(5), lines(9), lines(6), lines(5)], 50);
    const shown = pageOf(narrow, top);
    const page = narrow[shown]!;
    expect(page.some((x) => x.block === top.block && x.from <= top.part && top.part < x.to)).toBe(true);
    // And back: the wide pages show the page holding the narrow page's top line.
    expect(pageOf(wide, topOf(page))).toBe(1);
  });
});
