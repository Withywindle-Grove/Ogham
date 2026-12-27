// Tests for scripts/layout-undrawn.mjs and its recorder (#1574, retro of the visual reworks, finding 1). Each runs the
// command in a throwaway git repository; `draw` stands in for the browser and writes what a page would have recorded:
// the file as the dev server serves it (its source map inside) and the ranges that ran. The files here are invented.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { recordBrowser } from './layout-undrawn-record.mjs';
import { run } from './layout-undrawn.mjs';

let repo;

const git = (...args) => execFileSync('git', args, { cwd: repo, env: withoutGitVariables(process.env), encoding: 'utf8' });

function write(file, text) {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), text);
}

function commit(message) {
  git('add', '-A');
  git('-c', 'user.name=Bog lurker', '-c', 'user.email=bog@example.test', 'commit', '-q', '-m', message);
}

/** One page's record of a file: served as compiled code with its map inside; the code between each `skipped` pair of marks never ran. */
function pageRecord(file, text, skipped = []) {
  const source = ts.transpileModule(text, {
    fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, inlineSourceMap: true },
  }).outputText;
  const ranges = [{ startOffset: 0, endOffset: source.length, count: 1 }];
  for (const [from, to] of skipped) {
    const startOffset = source.indexOf(from);
    ranges.push({ startOffset, endOffset: source.indexOf(to, startOffset) + to.length, count: 0 });
  }
  return { url: `http://localhost:5180/${file}?t=1`, source, functions: [{ ranges }] };
}

/** Runs the command against the first commit, `pages` being the records of the pages the specs opened. */
function undrawn(pages, { args = ['base', 'tests/layout/lantern.spec.ts'], status = 0 } = {}) {
  const printed = [];
  const errors = [];
  const drawn = [];
  const code = run(args, {
    cwd: repo,
    log: (line) => printed.push(line),
    error: (line) => errors.push(line),
    draw: (specs, _cwd, out) => {
      drawn.push(...specs);
      pages.forEach((entries, i) => writeFileSync(path.join(out, `record-1-${i}.json`), JSON.stringify(entries)));
      return status;
    },
  });
  const text = printed.join('\n');
  return { code, text, listed: text.split('\n').filter((line) => /^src\/\S+:\d+ /.test(line)), errors: errors.join('\n'), drawn };
}

const CARD = 'src/app/LanternCard.tsx';
const BEFORE = `export function LanternCard({ lit }: { lit: boolean }) {
  return <p className="lantern">The lantern</p>;
}
`;
const AFTER = `import { Icon } from '../ui/Icon';
type Oil = { full: boolean };
export function LanternCard({ lit }: { lit: boolean }) {
  // The oil is the warden's.
  if (lit) {
    return <p className="lantern lantern--lit">The lantern burns</p>;
  }
  return <p className="lantern lantern--dark">The lantern is dark</p>;
}
`;
// A skipped range ends with its block's brace, as V8's does.
const LIT = ['return _jsx("p", { className: "lantern lantern--lit"', '}\n'];
const DARK = ['return _jsx("p", { className: "lantern lantern--dark"', '}\n'];

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'undrawn-test-'));
  git('init', '-q', '-b', 'marsh');
  write(CARD, BEFORE);
  write('tests/layout/lantern.spec.ts', '// opens the lantern\n');
  commit('The lantern');
  git('tag', 'base');
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe('the added lines no layout test draws', () => {
  // The point of the script: a new line whose code never ran is printed with its file, its own line number and its
  // words, and a drawn one is not; comments, imports and types are not counted.
  it('lists an added line that never ran, by its line in the source', () => {
    write(CARD, AFTER);
    commit('Lit and dark');
    const { code, listed, text } = undrawn([[pageRecord(CARD, AFTER, [LIT])]]);
    expect(listed).toEqual([`${CARD}:6 return <p className="lantern lantern--lit">The lantern burns</p>;`]);
    expect(text).toContain('1 of 3 added lines never ran');
    expect(text).toContain('answer each line "drawn: layout-screens/<name>.png" or "not visible: <reason>"');
    expect(code).toBe(0);
  });

  // A page opened twice, or two tests: a line drawn on any one of them is drawn.
  it('counts a line as drawn when any page ran it', () => {
    write(CARD, AFTER);
    commit('Lit and dark');
    const [dark, lit] = [pageRecord(CARD, AFTER, [LIT]), pageRecord(CARD, AFTER, [DARK])];
    expect(undrawn([[dark]]).listed).toHaveLength(1);
    expect(undrawn([[lit]]).listed).toHaveLength(1);
    expect(undrawn([[dark], [lit]]).listed).toEqual([]);
  });

  // A file no page opened has no record: its added lines are listed and say so. A file git does not know yet counts
  // as well, and git still does not know it afterwards.
  it('lists the lines of a new file no page loaded, and leaves the index alone', () => {
    write('src/app/WardenCard.tsx', 'export const Warden = () => <p>The warden</p>;\n');
    expect(undrawn([[]]).listed).toEqual([
      'src/app/WardenCard.tsx:1 (no page loaded this file) export const Warden = () => <p>The warden</p>;',
    ]);
    expect(git('status', '--porcelain', '--untracked-files=all')).toBe('?? src/app/WardenCard.tsx\n');
  });

  // What no player sees is not asked for: tests, the layout page's own files and the gallery.
  it('leaves out tests, src/testing/ and src/gallery/', () => {
    for (const file of ['src/app/Warden.test.tsx', 'src/testing/marsh.tsx', 'src/gallery/Marsh.tsx']) write(file, 'export const a = <p>Marsh</p>;\n');
    expect(undrawn([[]]).text).toContain('No added .tsx line under src/');
  });

  // PR 1436 split a file: 66 of its 90 listed lines were old lines in a new place. A moved block, even indented
  // anew, is counted and not listed; a line that is new beside it still is.
  it('does not list lines moved from another file, and says how many never ran', () => {
    const block = '    <p className="marsh__first">The first stone across the marsh</p>\n    <p className="marsh__second">The second stone across the marsh</p>\n';
    const wrap = (name, inner) => `export const ${name} = () => (\n  <>\n${inner}  </>\n);\n`;
    write('src/app/Marsh.tsx', wrap('Marsh', block));
    commit('The marsh');
    git('tag', '-f', 'base');
    write('src/app/Marsh.tsx', wrap('Marsh', '    <Stones />\n'));
    write('src/app/Stones.tsx', wrap('Stones', `${block.replace(/^/gm, '  ').trimEnd()}\n    <p>A stone nobody has seen before</p>\n`));
    commit('Split the marsh');
    const { listed, text } = undrawn([[]]);
    expect(listed.filter((line) => line.includes('across the marsh'))).toEqual([]);
    expect(listed).toContain('src/app/Stones.tsx:5 (no page loaded this file) <p>A stone nobody has seen before</p>');
    expect(text).toMatch(/Moved lines that never ran, not listed .*: src\/app\/Stones\.tsx 2\./);
  });

  // The list is no proof by itself: what it cannot see is printed with it, and a failed test is said.
  it('says what it cannot see, and that a layout test failed', () => {
    write(CARD, AFTER);
    const { text, code } = undrawn([[pageRecord(CARD, AFTER)]], { status: 1 });
    expect(text).toContain('0 of 3 added lines never ran');
    expect(text).toContain('This list cannot see:');
    expect(text).toContain('(.css)');
    expect(text).toContain('A layout test failed');
    expect(code).toBe(0);
  });
});

describe('which specs it runs', () => {
  // With none named it takes the layout specs the branch adds or changes, not its helpers or the untouched ones.
  it('takes the specs the branch adds or changes', () => {
    write('tests/layout/bog.spec.ts', '// opens the bog\n');
    commit('The bog');
    git('tag', '-f', 'base');
    write(CARD, AFTER);
    write('tests/layout/lantern.spec.ts', '// opens the lantern, lit\n');
    write('tests/layout/warden.spec.ts', '// opens the warden\n');
    write('tests/layout/checks.ts', '// a helper\n');
    expect(undrawn([[]], { args: ['base'] }).drawn).toEqual(['tests/layout/lantern.spec.ts', 'tests/layout/warden.spec.ts']);
  });

  // "Nothing listed" must never stand for "nothing looked at": no spec, a wrong name and a run with no page all exit 2.
  it('says "not checked" when it could not look', () => {
    write(CARD, AFTER);
    expect(undrawn([[]], { args: ['base'] })).toMatchObject({ code: 2, errors: expect.stringContaining('changes no layout spec') });
    expect(undrawn([[]], { args: ['base', 'tests/layout/bog.spec.ts'] })).toMatchObject({ code: 2, errors: expect.stringContaining('no such file') });
    expect(undrawn([])).toMatchObject({ code: 2, errors: expect.stringContaining('recorded no page') });
  });
});

describe('the recorder', () => {
  // ConvertWithAi.tsx:35 was drawn on the first of two openings and still listed: V8 drops a page's counts when it
  // opens a new address, so they are saved before it, and once more when the context closes, though the page closed too.
  it('saves what ran before a page opens a second address, and once at the end', async () => {
    let ran = [];
    const page = {
      coverage: { startJSCoverage: async () => {}, stopJSCoverage: async () => ran },
      goto: async (address) => void (ran = [address]),
      reload: async () => {},
      goBack: async () => {},
      goForward: async () => {},
      close: async () => {},
    };
    const browserType = { launch: async () => ({ newContext: async () => ({ newPage: async () => page, close: async () => {} }) }) };
    const saved = [];
    recordBrowser(browserType, { save: (entries) => saved.push(entries), lost: (e) => saved.push(e) });
    const context = await (await browserType.launch()).newContext();
    const opened = await context.newPage();
    await opened.goto('first');
    await opened.goto('second');
    await opened.close();
    await context.close();
    expect(saved).toEqual([[], ['first'], ['second']]);
  });
});
