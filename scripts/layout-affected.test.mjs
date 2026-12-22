// Tests for scripts/layout-affected.mjs (retro of fixes loop 2, finding 4). Purposes, as sentences:
// - A class, test id or quoted word on a removed line is a name; one the diff adds back is not (a line moved or
//   reworded around it).
// - In a CSS file, a selector's classes are names.
// - Code words (no space, no capital) and short names are left out, so the list stays about what a person sees.
// - A spec is listed only for a removed name no source file still holds, with the names it holds.
// - Retro of the Notices loop, finding 1: a template string's literal head is a name; every perf-*.mjs speed script
//   is read; a removed toast's words of two or more are listed, marked "(toast)", even when src/ still holds them, on
//   a spec line that waits for a toast or a status or finds text; a toast the diff shows again is not.
// - Visual reworks retro, finding 4 (#1576): words that went behind an ⓘ are listed. A comment and a unit test do not
//   hold a word, in the diff or in src/; a sentence removed in one place and added in another is listed "(moved)";
//   a spec that holds the words as a pattern, or with an escaped apostrophe, matches; an edit around words, and a move
//   of one or two words, are not listed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import {
  affectedSpecs,
  movedWordsFromDiff,
  namesOn,
  patternWords,
  run,
  speedScripts,
  toastWordsFromDiff,
  tokensFromDiff,
} from './layout-affected.mjs';
import { diffWithoutComments, withoutComments } from './source-comments.mjs';

describe('run, words that went behind an ⓘ (#1576)', () => {
  const made = [];
  afterEach(() => {
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  /** A throwaway repository: `before` is committed, `after` is written over it; returns what the command prints. */
  function listed(before, after) {
    const cwd = mkdtempSync(path.join(tmpdir(), 'layout-affected-'));
    made.push(cwd);
    const git = (...args) => execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), stdio: 'pipe' });
    const write = (files) => {
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(path.dirname(path.join(cwd, name)), { recursive: true });
        writeFileSync(path.join(cwd, name), text);
      }
    };
    git('init', '-q');
    write({ 'scripts/other.mjs': '', ...before });
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'before');
    write(after);
    const lines = [];
    run(['HEAD'], { cwd, log: (line) => lines.push(line) });
    return lines.slice(1);
  }

  // As in 35136c30: the first sentence stays, the second goes to a constant shown behind an ⓘ. One spec holds the
  // old line as a pattern (lu4-share-party-xp.spec.ts), one as a string with an escaped apostrophe (gmTownPlaces.spec.ts).
  it('lists the specs that wait for a line cut in two, held as a pattern or with an escaped apostrophe', () => {
    expect(
      listed(
        {
          'src/app/Bog.tsx': [
            'export const Bog = () => (',
            '  <div>',
            '    <p className="bog-line">No lurkers yet. Marks from the bog gather here until dawn.</p>',
            '    <hr />',
            "    <p>The marsh lists no inns. A warden's town adds its own.</p>",
            '  </div>',
            ');',
          ].join('\n'),
          'tests/layout/pattern.spec.ts': 'await expect(sheet.getByText(/^No lurkers yet\\. Marks from the bog gather/)).toBeVisible();',
          'tests/layout/string.spec.ts': "await expect(page.getByText('The marsh lists no inns. A warden\\'s town adds its own.')).toBeVisible();",
          'tests/layout/clean.spec.ts': 'await expect(page.getByText(/^No lurkers/)).toBeVisible();',
        },
        {
          'src/app/Bog.tsx': [
            "export const GATHERS = 'Marks from the bog gather here until dawn.';",
            'export const ADDS = "A warden\'s town adds its own.";',
            'export const Bog = () => (',
            '  <div>',
            '    <p className="bog-line">',
            '      No lurkers yet. <InfoWords words={GATHERS} />',
            '    </p>',
            '    <hr />',
            '    <p>',
            '      The marsh lists no inns. <InfoWords words={ADDS} />',
            '    </p>',
            '  </div>',
            ');',
          ].join('\n'),
        },
      ),
    ).toEqual([
      'tests/layout/pattern.spec.ts  No lurkers yet. Marks from the bog gather here until dawn.',
      "tests/layout/string.spec.ts  The marsh lists no inns. A warden's town adds its own.",
    ]);
  });

  // As in 2b84f3b3 (spellListPick.spec.ts): the line went, and a comment and a unit test still quoted it.
  it('lists a removed line that only a comment and a unit test still quote', () => {
    const line = 'The charms follow once a lantern is picked.';
    expect(
      listed(
        {
          'src/app/Charms.tsx': `export const Charms = () => <div>\n  {open && <p>${line}</p>}\n</div>;\n`,
          'src/app/charms.test.tsx': `it('waits', () => expect(screen.getByText('${line}')).toBeTruthy());\n`,
          'tests/layout/charms.spec.ts': `await expect(page.getByText('${line}')).toBeVisible();`,
        },
        {
          'src/app/Charms.tsx': `export const Charms = () => <div>\n  {/* "${line}" removed. */}\n</div>;\n`,
          'src/app/charms.test.tsx': `it('is gone', () => expect(screen.queryByText('${line}')).toBeNull());\n`,
        },
      ),
    ).toEqual([`tests/layout/charms.spec.ts  ${line}`]);
  });

  it('lists a spec that waits only for the second sentence of a line, when that sentence went', () => {
    expect(
      listed(
        {
          'src/app/Fen.tsx': 'export const Fen = () => <p>No lurkers yet. Marks from the bog gather here.</p>;\n',
          'tests/layout/fen.spec.ts': "await expect(sheet).toContainText('Marks from the bog gather here.');",
        },
        { 'src/app/Fen.tsx': 'export const Fen = () => <p>No lurkers yet.</p>;\n' },
      ),
    ).toEqual(['tests/layout/fen.spec.ts  Marks from the bog gather here.']);
  });

  // `git diff` leaves out a file nobody has added yet; its folder's name holds a space, so the path's own form is read too.
  it('lists words that went to a new file git does not track yet', () => {
    expect(
      listed(
        {
          'src/app/old fen/Wardens.tsx': 'export const W = () => <p>Wardens you marked yourself</p>;\n',
          'tests/layout/wardens.spec.ts': "await expect(page.getByText('Wardens you marked yourself')).toBeVisible();",
        },
        {
          'src/app/old fen/Wardens.tsx': 'export const W = () => <InfoWords words={FROM} />;\n',
          'src/app/new fen/words.ts': "export const FROM = 'Wardens you marked yourself';\n",
        },
      ),
    ).toEqual(['tests/layout/wardens.spec.ts  Wardens you marked yourself (moved)']);
  });

  it('lists a whole line that went to a constant, marked "(moved)"', () => {
    expect(
      listed(
        {
          'src/app/Wardens.tsx': 'const a = 1;\nconst b = 2;\nexport const W = () => <p>Wardens you marked yourself</p>;\n',
          'tests/layout/wardens.spec.ts': "await expect(page.getByText('Wardens you marked yourself')).toBeVisible();",
        },
        { 'src/app/Wardens.tsx': "export const FROM = 'Wardens you marked yourself';\nconst a = 1;\nconst b = 2;\nexport const W = () => <InfoWords words={FROM} />;\n" },
      ),
    ).toEqual(['tests/layout/wardens.spec.ts  Wardens you marked yourself (moved)']);
  });
});

describe('withoutComments', () => {
  it('blanks comments line for line, and keeps // and /* in strings and JSX text', () => {
    const text = ["const url = 'https://bog.example'; // Bog lurker", '/* Lantern', '   Warden */', '<p>See https://fen.example {/* Hidden words */}</p>;', '/** Doc words */', 'const last = 1;'].join('\n');
    const live = withoutComments(text, 'src/ui/X.tsx');
    expect(live.split('\n').map((line) => line.trimEnd())).toEqual(["const url = 'https://bog.example';", '', '', expect.stringMatching(/^<p>See https:\/\/fen\.example \{ +\}<\/p>;$/), '', 'const last = 1;']);
  });

  it('blanks CSS comments', () => {
    expect(withoutComments('/* .bog-old */ .bog-new {}', 'src/ui/X.css').trim()).toBe('.bog-new {}');
  });
});

describe('diffWithoutComments', () => {
  // git ends such a path with a tab in the header, and the file's ending says how its lines are read.
  it('keeps the classes of a CSS file whose path holds a space', () => {
    const diff = ['diff --git a/src/old fen/a.css b/src/old fen/a.css', '--- a/src/old fen/a.css\t', '+++ b/src/old fen/a.css\t', '@@ -1 +0,0 @@', '-.fen-gate {}'].join('\n');
    expect(tokensFromDiff(diffWithoutComments(diff, () => '.fen-gate {}\n'))).toEqual(['fen-gate']);
  });

  // The added line shows no comment mark of its own: only its file says it stands inside one.
  it('blanks an added line inside a longer comment, and keeps a removed line of code', () => {
    const diff = ['diff --git a/src/a.ts b/src/a.ts', '--- a/src/a.ts', '+++ b/src/a.ts', '@@ -1 +2 @@', "-const say = 'Bog lurker';", "+ 'Bog lurker' was here"].join('\n');
    const texts = { old: "const say = 'Bog lurker';\n", new: "/*\n 'Bog lurker' was here\n*/\n" };
    expect(tokensFromDiff(diff)).toEqual([]);
    expect(tokensFromDiff(diffWithoutComments(diff, (side) => texts[side]))).toEqual(['Bog lurker']);
  });
});

describe('movedWordsFromDiff', () => {
  const head = ['--- a/src/app/Bog.tsx', '+++ b/src/app/Bog.tsx'];

  it('leaves out words that stay in their hunk, and a move of one or two words', () => {
    const diff = [...head, '@@ -1 +1 @@', '-<p className="a">Bog lurkers sleep here</p>', '+<p className="b">Bog lurkers sleep here</p>', '@@ -9 +8,0 @@', '-<b>Lantern Warden</b>', '@@ -20,0 +20 @@', '+<b>Lantern Warden</b>'];
    expect(movedWordsFromDiff(diff.join('\n'))).toEqual([]);
  });

  // As in PR 1435's SettingRulesAdd.tsx: the line went behind an ⓘ where it stood, so both sides are one hunk.
  it('finds words that went from JSX text to a quoted value in one hunk, not those the hunk still shows', () => {
    const swap = [...head, '@@ -1 +1 @@', '-<p>Bog lurkers sleep here</p>', '+<InfoWords title="Sleep" words="Bog lurkers sleep here" />'];
    expect(movedWordsFromDiff(swap.join('\n'))).toEqual(['Bog lurkers sleep here']);
    expect(movedWordsFromDiff([...swap, '+<b>Bog lurkers sleep here</b>'].join('\n'))).toEqual([]);
    expect(movedWordsFromDiff([...swap.slice(0, 4), '+<b title="Bog lurkers sleep here">Bog lurkers sleep here</b>'].join('\n'))).toEqual([]);
    expect(movedWordsFromDiff([...swap.slice(0, 4), "+  sleep: 'Bog lurkers sleep here',"].join('\n'))).toEqual(['Bog lurkers sleep here']);
  });

  it('leaves out code that stands between two strings on a line', () => {
    const line = "tone={lit === '' ? null : 'dim'}";
    const diff = [...head, '@@ -1 +0,0 @@', `-${line}`, '@@ -20,0 +20 @@', `+${line}`];
    expect(namesOn(line, 'src/app/Bog.tsx')).toContain('? null :');
    expect(movedWordsFromDiff(diff.join('\n'))).toEqual([]);
  });

  it('finds words removed in one hunk and added in another', () => {
    const diff = [...head, '@@ -1 +0,0 @@', '-<p>Bog lurkers sleep here</p>', '@@ -20,0 +20 @@', "+const SAY = 'Bog lurkers sleep here';"];
    expect(movedWordsFromDiff(diff.join('\n'))).toEqual(['Bog lurkers sleep here']);
  });
});

describe('patternWords', () => {
  it('reads the plain words of a pattern, cut at what may vary, and no path or division', () => {
    expect(patternWords("getByText(/^Bog lurker\\. Lamps? lit [\\d,]+ marks were given$/); goto('/a b/c'); x = a b / c / d; // two words / here")).toEqual(['Bog lurker. Lamp', 'marks were given']);
  });
});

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

  it('lists words that are both a removed toast and moved once, as a toast', () => {
    const words = 'Lantern Warden went home';
    const specs = { 'tests/layout/a.spec.ts': `await expect(page.locator('.toast')).toHaveText('${words}');` };
    expect(affectedSpecs({ tokens: [], stillHeld: () => true, specs, toasts: [words], moved: [words] })).toEqual([
      { spec: 'tests/layout/a.spec.ts', names: [`${words} (toast)`] },
    ]);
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
