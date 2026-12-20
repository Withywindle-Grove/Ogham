// Tests for the frame id check (scripts/frame-ids.mjs; retro of Magic 9a, finding 1b). Purposes, in plain words:
//   1. A spec line that names a frame its page does not mark fails, naming the id and the page; a marked one passes.
//   2. Dates, page ranges and numbers with no mockup page are not frame ids.
//   3. A section's id passes when a frame under it is marked; a page that makes its marks with a script passes when
//      the id is written in it or in a script beside it.
//   4. Only the lines a change adds to a spec are read.
//   5. Line ranges, decimals, times and dates that read like ids are not ids; sections are exact; a line can opt out.
//   6. A table id its page marks with `data-table` (`92-T`, the toast table) passes, as a marked frame does.
import { describe, expect, it } from 'vitest';
import { addedLines, frameIds, isMarkedFrame, run, unmarked } from './frame-ids.mjs';

const page = (path, text, scripts = '') => ({ path, text, scripts });
const pages = new Map([
  ['84', [page('docs/design/mockups/december/84-magic.html', '<div data-frame="84-Q1"></div><div data-frame="84-N1"></div><p>84-H1 · Spell lists</p>')]],
  ['78', [page('docs/design/mockups/december/78-steps.html', '<script src="december.js"></script>el.dataset.frame = id;', "frames: ['78-4', '78-5']")]],
]);

function check(text) {
  const errors = [];
  const code = run([{ label: 'docs/specs/magic.md', text }], { pages, log: () => {}, error: (line) => errors.push(line), github: false });
  return { code, errors };
}

describe('the frame id check', () => {
  // Purpose 1.
  it('fails on a named frame the page does not mark, and names the id and the page', () => {
    const { code, errors } = check('Build the table as 84-H1 draws it.');
    expect(code).toBe(1);
    expect(errors.join('\n')).toMatch(/names frame 84-H1, which docs\/design\/mockups\/december\/84-magic\.html does not mark/);
  });

  it('passes a frame the page marks', () => {
    expect(check('The head as 84-Q1.').code).toBe(0);
  });

  // Purpose 2.
  it('reads no id from a date, a page range or a number with no mockup page', () => {
    expect(frameIds('Ruled 2026-12-10; pages 55-104; see 12-10.').map(({ id }) => id)).toEqual(['12-10']);
    expect(unmarked(frameIds('2026-12-10, pp. 84-104, 99-A1'), pages)).toEqual([]);
  });

  // Purpose 3.
  it('passes a section whose frame is marked, and an id written in a scripted page or its script', () => {
    expect(check('The patron pop-up, 84-N.').code).toBe(0);
    expect(check('The card as 78-4 and 78-5.').code).toBe(0);
    expect(check('The card as 78-9.').code).toBe(1);
  });

  // Purpose 5 (review of PR 1295, finding 7): a line range, a decimal range, a time range and a month after a day are
  // not frame ids; an all-digit name counts only on a page that marks all-digit frames; `82-1` is not a section of
  // `82-10`; a line holding `frame-ids: ignore` is not read.
  it('reads no id from a line range, a decimal, "12-18 minutes" or "16-Dec", and keeps sections exact', () => {
    expect(frameIds('src/a/Foo.tsx:41-56, 0.26-0.6 s, 16-Dec').map(({ id }) => id)).toEqual([]);
    expect(check('It takes 84-18 minutes.').code).toBe(0);
    const tens = new Map([['82', [page('docs/design/mockups/december/82-x.html', '<div data-frame="82-10"></div>')]]]);
    expect(unmarked(frameIds('As 82-1 draws it.'), tens).map(({ id }) => id)).toEqual(['82-1']);
    expect(check('Build as 84-H1 draws it. frame-ids: ignore').code).toBe(0);
  });

  // Purpose 5, again (review of PR 1295, delta finding 5): a digit then a letter (`88-5b`) is a frame name.
  it('reads a digit-and-letter name such as 88-5b', () => {
    expect(frameIds('As 88-5b and 54-3b draw them.').map(({ id }) => id)).toEqual(['88-5b', '54-3b']);
  });

  // Purpose 4.
  it('reads only the lines a diff adds', () => {
    const diff = '--- a/docs/specs/magic.md\n+++ b/docs/specs/magic.md\n@@ -1 +1 @@\n-Old 84-H1 line.\n+New 84-Q1 line.\n';
    expect(addedLines(diff)).toBe('New 84-Q1 line.');
  });

  // Purpose 6 (retro of Magic 9b, finding 7): 92-T is page 92's toast table, not a frame, and the check flagged it.
  it('passes a table id its page marks with data-table, and still fails an id the page marks neither way', () => {
    const tables = new Map([['92', [page('docs/design/mockups/december/92-notices.html', '<div data-frame="92-1"></div><table data-table="92-T"></table>')]]]);
    expect(unmarked(frameIds('Sort each toast by 92-T, as 92-1 shows.'), tables)).toEqual([]);
    expect(isMarkedFrame('92-T', tables)).toBe(true);
    expect(unmarked(frameIds('As 92-U draws it.'), tables).map(({ id }) => id)).toEqual(['92-U']);
  });
});
