// Tests for scripts/layout-affected.mjs (retro of fixes loop 2, finding 4). Purposes, as sentences:
// - A class, test id or quoted word on a removed line is a name; one the diff adds back is not (a line moved or
//   reworded around it).
// - In a CSS file, a selector's classes are names.
// - Code words (no space, no capital) and short names are left out, so the list stays about what a person sees.
// - A spec is listed only for a removed name no source file still holds, with the names it holds.
import { describe, expect, it } from 'vitest';
import { affectedSpecs, namesOn, speedScripts, tokensFromDiff } from './layout-affected.mjs';

describe('speedScripts', () => {
  // perf-run.mjs and the bench scripts find screens by their words too, so they are read beside the layout specs;
  // their tests, type files and other scripts are not.
  it('keeps perf-run.mjs and bench*.mjs, not their tests or other scripts', () => {
    expect(
      speedScripts(['perf-run.mjs', 'perf-run.test.mjs', 'bench.mjs', 'bench-run.mjs', 'bench-run.test.mjs', 'bench-steps.d.mts', 'frames.mjs']),
    ).toEqual(['bench-run.mjs', 'bench.mjs', 'perf-run.mjs']);
  });
});

const diff = [
  'diff --git a/src/ui/Lantern.tsx b/src/ui/Lantern.tsx',
  '--- a/src/ui/Lantern.tsx',
  '+++ b/src/ui/Lantern.tsx',
  '@@ -3,3 +3,3 @@',
  '-      <p className="lantern-wick lantern">Refill the lantern</p>',
  '+      <p className="lantern-flame lantern">Refill the lantern</p>',
  '-      <button data-testid="lantern-snuff">{label}</button>',
  "-      const mode = 'quiet';",
  'diff --git a/src/ui/Lantern.css b/src/ui/Lantern.css',
  '--- a/src/ui/Lantern.css',
  '+++ b/src/ui/Lantern.css',
  '@@ -1 +1 @@',
  '-.lantern-wick .bog-lurker-glow { gap: var(--space-2); }',
].join('\n');

describe('tokensFromDiff', () => {
  it('takes the removed classes, test ids and words, and drops what the added lines hold again', () => {
    expect(tokensFromDiff(diff)).toEqual(['bog-lurker-glow', 'lantern-snuff', 'lantern-wick']);
  });
});

describe('namesOn', () => {
  it('reads words a person reads, not code words', () => {
    expect(namesOn(`title="Lantern Warden" kind='lit' label={'Got it'}`, 'src/ui/X.tsx')).toEqual(['Lantern Warden', 'Got it']);
  });

  it("reads a CSS selector's classes", () => {
    expect(namesOn('.pack-row__name:hover, .bog { color: var(--ink); }', 'src/app/Pack.css')).toEqual(['pack-row__name']);
  });

  it('reads the classes a className chooses in code', () => {
    expect(namesOn(`<div className={open ? 'wick-sheet wick-sheet--open' : 'wick-sheet'}>`, 'src/ui/X.tsx')).toEqual([
      'wick-sheet',
      'wick-sheet--open',
      'wick-sheet',
    ]);
  });
});

describe('tokensFromDiff, a deleted file', () => {
  it("reads a deleted CSS file's classes as CSS, by the name on its --- line", () => {
    const deleted = ['--- a/src/ui/Wick.css', '+++ /dev/null', '@@ -1 +0,0 @@', '-.wick-ember { gap: var(--space-2); }'].join('\n');
    expect(tokensFromDiff(deleted)).toEqual(['wick-ember']);
  });
});

describe('affectedSpecs', () => {
  it('lists a spec only for a removed name no source still holds', () => {
    const specs = {
      'tests/layout/lantern.spec.ts': "await page.locator('.lantern-wick').click(); getByText('Lantern Warden');",
      'tests/layout/other.spec.ts': "page.locator('.bog-lurker-glow')",
      'tests/layout/clean.spec.ts': "page.locator('.pack-row')",
    };
    const found = affectedSpecs({
      tokens: ['bog-lurker-glow', 'lantern-wick', 'Lantern Warden'],
      stillHeld: (name) => name === 'bog-lurker-glow',
      specs,
    });
    expect(found).toEqual([{ spec: 'tests/layout/lantern.spec.ts', names: ['lantern-wick', 'Lantern Warden'] }]);
  });
});
