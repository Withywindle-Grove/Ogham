// Tests for scripts/frame-marks.mjs (retro of the look of the app loop, finding 2): a mockup page that a change adds
// or changes must mark at least one frame, so `npm run frames` can save its frames for the builders and the reviewer.
import { describe, expect, it } from 'vitest';
import { mockupPages, run, unmarkedPages } from './frame-marks.mjs';

const quiet = { log: () => {}, error: () => {} };

describe('mockupPages', () => {
  // Only HTML pages under docs/design/mockups/ are checked; the index, other docs and code are not.
  it('keeps only mockup HTML pages', () => {
    expect(
      mockupPages([
        'docs/design/mockups/december/79-look.html',
        'docs/design/mockups/lantern-notes.md',
        'docs/design/r1/screen.html',
        'src/app/App.tsx',
        'docs\\design\\mockups\\gm\\12-scene.htm',
      ]),
    ).toEqual(['docs/design/mockups/december/79-look.html', 'docs\\design\\mockups\\gm\\12-scene.htm']);
  });
});

describe('unmarkedPages', () => {
  // A mark in the HTML or in the script that draws the frames both count; a page with neither is named.
  it('names a page with no data-frame mark', () => {
    expect(
      unmarkedPages([
        { path: 'a.html', text: '<div class="row" data-frame="79-1">' },
        { path: 'b.html', text: 'const frame = (id) => `<div data-frame="${id}">`;' },
        { path: 'c.html', text: '<div class="row"><p class="cap">79-1 · light</p></div>' },
        { path: 'd.html', text: "el.setAttribute('data-frame', id);" },
        { path: 'e.html', text: 'el.dataset.frame = id;' },
      ]),
    ).toEqual(['c.html']);
  });

  // An empty id saves no picture (`npm run frames` drops it), so it is not a mark.
  it('does not count an empty id', () => {
    expect(unmarkedPages([{ path: 'f.html', text: '<div data-frame=""></div>' }])).toEqual(['f.html']);
  });
});

describe('run', () => {
  const files = {
    'docs/design/mockups/december/80-marked.html': '<div data-frame="80-1"></div>',
    'docs/design/mockups/december/81-bare.html': '<div class="row"></div>',
  };
  const opts = { ...quiet, github: false, read: (p) => files[p], exists: (p) => p in files };

  // A change with an unmarked mockup page fails; with only marked pages, or no page, it passes.
  it('fails on an unmarked page and passes otherwise', () => {
    expect(run(Object.keys(files), opts)).toBe(1);
    expect(run(['docs/design/mockups/december/80-marked.html', 'src/x.ts'], opts)).toBe(0);
    expect(run(['src/x.ts'], opts)).toBe(0);
  });

  // A page the change deleted (no longer on disk) is not read.
  it('skips a page that is gone', () => {
    expect(run(['docs/design/mockups/december/82-gone.html'], opts)).toBe(0);
  });

  // The failure names the page, so the designer knows which page to mark.
  it('names the unmarked page in its message', () => {
    const errors = [];
    run(Object.keys(files), { ...opts, error: (m) => errors.push(m) });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('81-bare.html');
  });

  // On GitHub the failure is an error annotation on the page, so the run's summary names it.
  it('annotates the page on GitHub', () => {
    const errors = [];
    run(Object.keys(files), { ...opts, github: true, error: (m) => errors.push(m) });
    expect(errors[0]).toMatch(/^::error file=docs\/design\/mockups\/december\/81-bare\.html::/);
  });
});
