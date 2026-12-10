// Tests for the quick check (scripts/check-quick.mjs): what eslint and the tests get, the order it runs them in, and
// its verdict, which comes last. The end-to-end runs need a POSIX shell: skipped on Windows (CI runs them on Linux).
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { argChars, changedPaths, chunkPaths, pathChars, coveringDbTests, defaultBase, directTests, notRun, pickFiles, testBudget, verdict, widelyImported } from './check-quick.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

describe('the quick check keeps its tests within a budget', () => {
  // The budget is 150 seconds unless OGHAM_QUICK_TEST_SECS gives a whole number above 0.
  it('reads the budget from OGHAM_QUICK_TEST_SECS, or takes 150 s', () => {
    expect(testBudget(undefined)).toBe(150);
    expect(testBudget('60')).toBe(60);
    expect(testBudget('0')).toBe(150);
    expect(testBudget('soon')).toBe(150);
    expect(testBudget('2.5')).toBe(150);
  });
});

describe('the quick check compares a ticket branch with its integration branch', () => {
  // A ticket or fix branch (`<spec-name>-<suffix>`) compares with the integration branch it was cut from, so it checks
  // its own files, not every other ticket's too (retro of the player-pack loop, finding 6).
  const remotes = ['origin/main', 'origin/bog-loop', 'origin/bog-loop-664-lantern', 'origin/mire'];

  it('takes the longest origin/<prefix> of the branch name that exists', () => {
    expect(defaultBase('bog-loop-664-lantern', remotes)).toBe('origin/bog-loop');
    expect(defaultBase('bog-loop-review-fixes', remotes)).toBe('origin/bog-loop');
    expect(defaultBase('bog-loop-664-lantern-two', remotes)).toBe('origin/bog-loop-664-lantern');
  });

  // A spec branch whose name starts with another spec's name (`bog-loop-2` beside `bog-loop`) was cut from main, so it
  // shares no work with that branch that main lacks: it compares with origin/main (review of #710, finding 10).
  it('skips a prefix branch the current branch was not cut from', () => {
    const cutFrom = (name) => name === 'origin/bog-loop-664-lantern';
    expect(defaultBase('bog-loop-2', remotes, () => false)).toBe('origin/main');
    expect(defaultBase('bog-loop-664-lantern-two', remotes, cutFrom)).toBe('origin/bog-loop-664-lantern');
    expect(defaultBase('bog-loop-664-lantern-two', remotes, (name) => name === 'origin/bog-loop')).toBe('origin/bog-loop');
  });

  // Any other branch, the integration branch itself, and a detached HEAD compare with origin/main.
  it('takes origin/main otherwise', () => {
    expect(defaultBase('bog-loop', remotes)).toBe('origin/main');
    expect(defaultBase('main-fix-lantern', remotes)).toBe('origin/main');
    expect(defaultBase('reed-gate', remotes)).toBe('origin/main');
    expect(defaultBase('HEAD', remotes)).toBe('origin/main');
  });
});

describe('the quick check keeps each command line short enough for Windows', () => {
  // Windows refuses a command line over about 8,000 characters ("The command line is too long").
  it('reads the limit from OGHAM_QUICK_ARG_CHARS, or takes 6000', () => {
    expect(argChars(undefined)).toBe(6000);
    expect(argChars('40')).toBe(40);
    expect(argChars('-1')).toBe(6000);
  });

  // The paths go in parts, in order, each within the limit with a space after each path; a longer path goes alone.
  it('splits the paths into parts within the limit', () => {
    expect(chunkPaths(['src/a.ts', 'src/b.ts', 'src/c.ts'], 18)).toEqual([['src/a.ts', 'src/b.ts'], ['src/c.ts']]);
    expect(chunkPaths(['src/a-very-long-name.ts', 'src/b.ts'], 10)).toEqual([['src/a-very-long-name.ts'], ['src/b.ts']]);
    expect(chunkPaths([], 10)).toEqual([]);
  });
});

describe('the quick check counts its fixed arguments in the limit', () => {
  // The related tests' command line also carries the reporters and the exclude list: their paths get only what is left
  // of the limit, so the whole line stays within it (review of #710, finding 4).
  it('leaves the paths the limit minus the fixed arguments and their spaces', () => {
    expect(pathChars(6000, [])).toBe(6000);
    expect(pathChars(6000, ['vitest', 'related'])).toBe(6000 - 'vitest related'.length - 1);
  });

  // Fixed arguments as long as the limit leave room for one path a part, never none.
  it('leaves at least one character', () => {
    expect(pathChars(10, ['a-very-long-reporter-flag'])).toBe(1);
  });
});

describe('the quick check picks its files', () => {
  // A path changed in a commit, staged and unstaged is checked once, whichever lists name it.
  it('takes each changed path once from all the lists git gives', () => {
    expect(changedPaths(['src/a.ts\nsrc/b.tsx\n', 'src/a.ts\n', '', 'scripts/c.mjs\nsrc/b.tsx'])).toEqual([
      'scripts/c.mjs',
      'src/a.ts',
      'src/b.tsx',
    ]);
  });

  // Code files go to eslint; source and test files under src/ and scripts/ go to the related tests; docs go to neither.
  it('sends code to eslint and src or scripts files to the related tests', () => {
    const paths = ['docs/a-note.md', 'src/core/x.ts', 'src/ui/Y.tsx', 'scripts/z.test.mjs', 'tests/layout/g.spec.ts', 'eslint.config.js'];
    expect(pickFiles(paths, () => true)).toEqual({
      lint: ['src/core/x.ts', 'src/ui/Y.tsx', 'scripts/z.test.mjs', 'tests/layout/g.spec.ts', 'eslint.config.js'],
      related: ['src/core/x.ts', 'src/ui/Y.tsx', 'scripts/z.test.mjs'],
    });
  });

  // A file that no longer exists on disk (deleted or renamed away) is left out of both.
  it('leaves out files that are gone', () => {
    expect(pickFiles(['src/gone.ts', 'src/here.ts'], (path) => path === 'src/here.ts')).toEqual({
      lint: ['src/here.ts'],
      related: ['src/here.ts'],
    });
  });
});

describe('the quick check lists the database tests that cover a change', () => {
  // The cloud has no Postgres, so a builder must know which database tests import what it changed, and read them.
  const tests = [
    { path: 'supabase/tests/lantern.test.ts', text: "import { lightLantern } from '../../src/modules/lantern/lantern.ts';\n" },
    { path: 'supabase/tests/bog.test.ts', text: "import { world } from './world';\nimport type { Bog } from '../../src/core/bog.js';\n" },
    { path: 'supabase/tests/quiet.test.ts', text: "import { describe } from 'vitest';\nimport { other } from '../../src/core/other.ts';\n" },
    { path: 'supabase/tests/world.ts', text: "export const world = await import('../../src/core/warden.ts');\n" },
  ];

  // A test that imports a changed file by a relative import is listed; one that imports only other files is not.
  it('picks the tests that import a changed file directly', () => {
    expect(coveringDbTests(['src/modules/lantern/lantern.ts', 'docs/a-note.md'], tests)).toEqual(['supabase/tests/lantern.test.ts']);
  });

  // An import that leaves out the extension, or names .js for a .ts file, or a dynamic import, still counts.
  it('matches an import whatever extension it names', () => {
    expect(coveringDbTests(['src/core/bog.ts', 'supabase/tests/world.ts', 'src/core/warden.ts'], tests)).toEqual([
      'supabase/tests/bog.test.ts',
      'supabase/tests/world.ts',
    ]);
  });

  // A change no database test imports lists nothing, so the quick check prints nothing.
  it('lists nothing when no test imports a changed file', () => {
    expect(coveringDbTests(['src/ui/Lantern.tsx', 'vitest'], tests)).toEqual([]);
  });
});

describe('the quick check runs the tests that import a changed file first', () => {
  // A test that imports a changed file must run in full, whatever the budget: the place-words tickets lost one that way.
  it('picks the changed test files and the test files that import a changed file', () => {
    const tests = [
      { path: 'src/modules/library/formatThree.test.ts', text: "import { readPack } from './packFile';\n" },
      { path: 'src/modules/library/other.test.ts', text: "import { x } from './other';\n" },
      { path: 'scripts/thing.test.mjs', text: "import { y } from './thing.mjs';\n" },
    ];
    expect(directTests(['src/modules/library/packFile.ts', 'scripts/thing.test.mjs', 'docs/a-note.md'], tests, () => true)).toEqual([
      'scripts/thing.test.mjs',
      'src/modules/library/formatThree.test.ts',
    ]);
  });

  // A test file added on the branch and then removed with `git rm` is still in the branch's diff: naming it to
  // `vitest run` would fail the quick check on a file that is not there, so only test files on disk are picked.
  it('leaves out a changed test file that is no longer on disk', () => {
    const onDisk = (path) => path !== 'scripts/gone.test.mjs';
    expect(directTests(['scripts/gone.test.mjs', 'scripts/kept.test.mjs'], [], onDisk)).toEqual(['scripts/kept.test.mjs']);
  });

  // A changed file that many tests import (fakeDb.ts, about 400) made this unbudgeted step run 28 minutes (retro of
  // encounter loop B, finding 5): above the limit, only the changed test files run here, and the importers go to the
  // budgeted step, which the verdict counts.
  it('leaves the importers of a widely imported file to the budgeted step, keeping the changed test files', () => {
    const tests = [
      { path: 'src/a.test.ts', text: "import { db } from './testing/fakeLantern';\n" },
      { path: 'src/b.test.ts', text: "import { db } from './testing/fakeLantern';\nimport { w } from './warden';\n" },
      { path: 'src/c.test.ts', text: "import { db } from './testing/fakeLantern';\n" },
    ];
    const changed = ['src/testing/fakeLantern.ts', 'src/warden.ts', 'src/c.test.ts'];
    expect(directTests(changed, tests, () => true, 2)).toEqual(['src/b.test.ts', 'src/c.test.ts']);
    expect(widelyImported(changed, tests, 2)).toEqual({
      wide: ['src/testing/fakeLantern.ts'],
      importers: ['src/a.test.ts', 'src/b.test.ts', 'src/c.test.ts'],
    });
    expect(directTests(changed, tests, () => true, 3)).toEqual(['src/a.test.ts', 'src/b.test.ts', 'src/c.test.ts']);
    expect(widelyImported(changed, tests, 3)).toEqual({ wide: [], importers: [] });
  });
});

describe('the quick check says how many related test files did not run', () => {
  // The reporter writes the total and each file that ended; the difference is what the budget cut off.
  it('counts the files the reporter did not see end', () => {
    expect(notRun('total 5\ndone /r/src/a.test.ts\ndone /r/src/b.test.ts\n')).toEqual({ notRun: 3, total: 5 });
    expect(notRun('total 2\ndone /r/a.test.ts\ndone /r/a.test.ts\n')).toEqual({ notRun: 1, total: 2 });
    expect(notRun('')).toBeNull();
    expect(notRun(undefined)).toBeNull();
  });

  // A stopped run names the count and the budget; with no count it still says some did not run; a full run says passed.
  it('words the verdict for a stopped run and a full one', () => {
    const done = 'types';
    expect(verdict({ tests: 'stopped', secs: 160, done, missed: { notRun: 40, total: 66 }, budget: 150 })).toBe(
      'check:quick: passed in part in 160 s (types): 40 of 66 related test files did not run (the 150 s budget ran out). The full check runs them.',
    );
    expect(verdict({ tests: 'stopped', secs: 160, done })).toContain('some related test files did not run');
    expect(verdict({ tests: 'stopped', secs: 160, done, missed: { notRun: 4, total: 5 }, unstarted: 12 })).toContain(
      '4 of 5 related test files did not run, nor the tests related to 12 more changed files (the 150 s budget ran out)',
    );
    expect(verdict({ tests: 'passed', secs: 20, done })).toBe('check:quick: passed in 20 s (types). Not the full check: commit through the hook.');
  });
});

const script = fileURLToPath(new URL('./check-quick.mjs', import.meta.url));
let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

/**
 * A throwaway repository where src/a.ts is changed (a test imports it, and so does a database test), and a fake npx
 * that logs each call to npx.log; with SLOW set, its `vitest related` writes progress (5 files, 1 done) and hangs.
 */
function runQuickCheck(extraEnv = {}, setup = () => {}) {
  root = mkdtempSync(join(tmpdir(), 'check-quick-'));
  const repo = join(root, 'repo');
  const bin = join(root, 'bin');
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'supabase', 'tests'), { recursive: true });
  mkdirSync(bin);
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  });
  const git = (...args) => execFileSync('git', args, { cwd: repo, env });
  git('init', '-q');
  writeFileSync(join(repo, 'src', 'a.ts'), 'export const a = 1;\n');
  writeFileSync(join(repo, 'src', 'c.test.ts'), "import { a } from './a';\n");
  writeFileSync(join(repo, 'supabase', 'tests', 'a.test.ts'), "import { a } from '../../src/a';\n");
  git('add', '.');
  git('commit', '-qm', 'base');
  writeFileSync(join(repo, 'src', 'a.ts'), 'export const a = 2;\n');
  setup(repo, git);
  writeFileSync(
    join(bin, 'npx'),
    [
      '#!/bin/sh',
      'echo "$*" >> "$NPX_LOG"',
      'case "$*" in *"vitest related"*)',
      '  if [ -n "$SLOW" ]; then printf "total 5\\ndone one\\n" > "$OGHAM_QUICK_PROGRESS"; sleep 30; fi;;',
      'esac',
      'exit 0',
      '',
    ].join('\n'),
  );
  chmodSync(join(bin, 'npx'), 0o755);
  const result = spawnSync('node', [script], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...env, PATH: `${bin}:${env.PATH}`, NPX_LOG: join(root, 'npx.log'), OGHAM_QUICK_BASE: 'HEAD', ...extraEnv },
  });
  const lines = result.stdout.trim().split('\n');
  return { result, last: lines[lines.length - 1], stdout: result.stdout, calls: readFileSync(join(root, 'npx.log'), 'utf8').trim().split('\n') };
}

describe.skipIf(process.platform === 'win32')('the quick check, run end to end', () => {
  // Builders read the tail of the output: the verdict must come after the list of database tests, as the last line.
  it('prints the verdict last, after the database tests', () => {
    const { result, last, stdout } = runQuickCheck();
    expect(result.status).toBe(0);
    expect(stdout.indexOf('supabase/tests/a.test.ts')).toBeLessThan(stdout.indexOf('check:quick: passed'));
    expect(last).toMatch(/^check:quick: passed in \d+ s/);
  });

  // The test that imports the changed file runs first, on its own; the related run then leaves it out.
  it('runs the importing tests before the related tests, and excludes them there', () => {
    const { calls } = runQuickCheck();
    const direct = calls.findIndex((call) => call.startsWith('vitest run') && call.includes('src/c.test.ts'));
    const related = calls.findIndex((call) => call.startsWith('vitest related'));
    expect(direct).toBeGreaterThanOrEqual(0);
    expect(related).toBeGreaterThan(direct);
    expect(calls[related]).toContain('--exclude **/src/c.test.ts');
  });

  // A new migration older than one already on a remote branch stops the quick check after the type check.
  it('fails at the migration stamp order', () => {
    const { result, last, calls } = runQuickCheck({}, (repo, git) => {
      mkdirSync(join(repo, 'supabase', 'migrations'));
      writeFileSync(join(repo, 'supabase', 'migrations', '20261120000000_bog_lurker.sql'), '-- invented\n');
      git('add', '.');
      git('commit', '-qm', 'remote migration');
      git('update-ref', 'refs/remotes/origin/main', 'HEAD');
      writeFileSync(join(repo, 'supabase', 'migrations', '20261110000000_mossy_tower.sql'), '-- invented\n');
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('20261110000000_mossy_tower.sql: its stamp 20261110000000 is not newer than 20261120000000');
    expect(last).toMatch(/^check:quick: FAILED at the migration stamp order/);
    expect(calls).toEqual(['tsc --noEmit']);
  });

  // A long list of paths goes to eslint in parts, so Windows' command line is never too long.
  it('lints the changed files in parts when they pass the limit', () => {
    const { result, calls } = runQuickCheck({ OGHAM_QUICK_ARG_CHARS: '10' }, (repo) => {
      writeFileSync(join(repo, 'src', 'b.ts'), 'export const b = 1;\n');
    });
    expect(result.status).toBe(0);
    expect(calls.filter((call) => call.startsWith('eslint'))).toEqual(['eslint --no-warn-ignored src/a.ts', 'eslint --no-warn-ignored src/b.ts']);
  });

  // When the budget stops the related tests, the last line says how many of them did not run.
  it('says how many related test files did not run when the budget stops them', () => {
    const { result, last } = runQuickCheck({ SLOW: '1', OGHAM_QUICK_TEST_SECS: '2' });
    expect(result.status).toBe(0);
    expect(last).toContain('passed in part');
    expect(last).toContain('4 of 5 related test files did not run (the 2 s budget ran out)');
  }, 20_000);
});
