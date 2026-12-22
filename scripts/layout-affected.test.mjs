// Tests for scripts/layout-affected.mjs (retro of fixes loop 2, finding 4). Purposes, as sentences:
// - A class, test id or quoted word on a removed line is a name; one the diff adds back is not (a line moved or
//   reworded around it).
// - In a CSS file, a selector's classes are names.
// - Code words (no space, no capital) and short names are left out, so the list stays about what a person sees.
// - A spec is listed only for a removed name no source file still holds, with the names it holds.
// - Retro of the Notices loop, finding 1: a template string's literal head is a name; every perf-*.mjs speed script
//   is read; a removed toast's words of two or more are listed, marked "(toast)", even when src/ still holds them, on
//   a spec line that waits for a toast or a status or finds text; a toast the diff shows again is not.
import { describe, expect, it } from 'vitest';
import { affectedSpecs, namesOn, speedScripts, toastWordsFromDiff, tokensFromDiff } from './layout-affected.mjs';

describe('speedScripts', () => {
  // Every perf-*.mjs and bench*.mjs script finds screens by their words too, so they are read beside the layout
  // specs; their tests, type files and other scripts are not.
  it('keeps every perf-*.mjs and bench*.mjs, not their tests or other scripts', () => {
    expect(
      speedScripts([
        'perf-run.mjs',
        'perf-run.test.mjs',
        'perf-encounter.mjs',
        'perf-encounter.test.mjs',
        'bench.mjs',
        'bench-run.mjs',
        'bench-run.test.mjs',
        'bench-steps.d.mts',
        'frames.mjs',
      ]),
    ).toEqual(['bench-run.mjs', 'bench.mjs', 'perf-encounter.mjs', 'perf-run.mjs']);
  });
});

// The removed line of #1342 (fdfa1494) that layout:affected missed: a toast in two template strings.
const reminderToast =
  "-          if (saved) show({ text: reminder ? `Changed the reminder ${saved.value.label}` : `Made the reminder ${saved.value.label}`, onUndo: () => void undoNewest(reminder ? 'reminder.edit' : 'reminder.add', saved.on) });";

describe('namesOn, template strings', () => {
  it('reads the literal head of a template string, before its first ${', () => {
    expect(namesOn(reminderToast.slice(1), 'src/app/SceneTime.tsx')).toEqual(['Changed the reminder', 'Made the reminder']);
  });

  it('reads no words from a template string that starts with a variable; a class template gives only its class', () => {
    expect(namesOn('show({ text: `${who}, turn 2` }); <p className={`lantern-row ${open}`}>', 'src/ui/X.tsx')).toEqual(['lantern-row']);
  });
});

describe('toastWordsFromDiff', () => {
  const file = ['--- a/src/app/SceneTime.tsx', '+++ b/src/app/SceneTime.tsx', '@@ -1,6 +1,2 @@'];

  it("reads a removed toast's words on one line, and over several", () => {
    const diff = [...file, reminderToast, '-    show({', "-      text: 'Lantern Warden went home',", '-      onUndo: () => undo(),', '-    });'];
    expect(toastWordsFromDiff(diff.join('\n'))).toEqual(['Changed the reminder', 'Lantern Warden went home', 'Made the reminder']);
  });

  it('leaves out a toast the diff shows again, and words outside a toast', () => {
    const diff = [...file, "-    show({ text: 'Bog lurker fled' });", "+    show({ text: 'Bog lurker fled', error: true });", "-    const title = 'Lantern Warden';"];
    expect(toastWordsFromDiff(diff.join('\n'))).toEqual([]);
  });
});

describe('affectedSpecs, toast words', () => {
  it("lists a removed toast's words though src/ still holds them, only on a line that waits for it", () => {
    const specs = {
      'scripts/perf-encounter.mjs': 'await page.getByText(`Made the reminder ${REMINDER_LABEL}`).first().waitFor();',
      'tests/layout/log.spec.ts': "// The log says 'Made the reminder' here, but no line waits for it.",
      'tests/layout/open.spec.ts': "await expect(page.locator('.toast')).toHaveText('Open');",
    };
    const found = affectedSpecs({ tokens: [], stillHeld: () => true, specs, toasts: ['Made the reminder', 'Open'] });
    expect(found).toEqual([{ spec: 'scripts/perf-encounter.mjs', names: ['Made the reminder (toast)'] }]);
  });

  it('lists a toast word no source holds once, as a plain name', () => {
    const specs = { 'tests/layout/a.spec.ts': "await expect(page.locator('.toast')).toHaveText('Lantern Warden went home');" };
    const found = affectedSpecs({ tokens: ['Lantern Warden went home'], stillHeld: () => false, specs, toasts: ['Lantern Warden went home'] });
    expect(found).toEqual([{ spec: 'tests/layout/a.spec.ts', names: ['Lantern Warden went home'] }]);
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
