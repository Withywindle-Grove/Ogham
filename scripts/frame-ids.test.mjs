// Tests for the frame id check (scripts/frame-ids.mjs; retro of Magic 9a, finding 1b). Purposes, in plain words:
//   1. A spec line that names a frame its page does not mark fails, naming the id and the page; a marked one passes.
//   2. Dates, page ranges and numbers with no mockup page are not frame ids.
//   3. A section's id passes when a frame under it is marked; a page that makes its marks with a script passes when
//      the id is written in it or in a script beside it.
//   4. Only the lines a change adds to a spec are read.
import { describe, expect, it } from 'vitest';
import { addedLines, frameIds, run, unmarked } from './frame-ids.mjs';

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

  // Purpose 4.
  it('reads only the lines a diff adds', () => {
    const diff = '--- a/docs/specs/magic.md\n+++ b/docs/specs/magic.md\n@@ -1 +1 @@\n-Old 84-H1 line.\n+New 84-Q1 line.\n';
    expect(addedLines(diff)).toBe('New 84-Q1 line.');
  });
});
