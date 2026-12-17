// Tests for scripts/test-repeat.mjs (retros of the device copy loop): it runs tests several times and names each test
// that failed in any run, so a race that one run passes by luck is caught before a merge.
import { describe, expect, it } from 'vitest';
import { failedTests, parseArgs, run, tally } from './test-repeat.mjs';

describe('parseArgs', () => {
  // Named files run 15 times by default; related tests 5 times; --times sets either.
  it('defaults to 15 runs for named files and 5 for related tests', () => {
    expect(parseArgs(['src/a.test.ts'])).toMatchObject({ files: ['src/a.test.ts'], times: 15 });
    expect(parseArgs(['--related', 'origin/main'])).toMatchObject({ related: true, base: 'origin/main', times: 5 });
    expect(parseArgs(['--related', '--staged', '--times', '3'])).toMatchObject({ related: true, staged: true, times: 3 });
  });

  // --staged alone names the staged test files: the pre-commit hook gives it for a merge of a tree that already passed
  // the full check (dungeon turn retro, finding 3).
  it('reads --staged alone as the staged test files, 5 times', () => {
    expect(parseArgs(['--staged'])).toMatchObject({ related: false, staged: true, files: [], times: 5 });
  });

  // A run with nothing to run, or a count that is not a whole number, is refused.
  it('refuses missing files, a missing base and a bad count', () => {
    expect(parseArgs([]).error).toBeDefined();
    expect(parseArgs(['--related']).error).toBeDefined();
    expect(parseArgs(['a.test.ts', '--times', '0']).error).toBeDefined();
    expect(parseArgs(['--bogus']).error).toBeDefined();
  });
});

describe('failedTests', () => {
  // Each failed test is named with its file; a file that failed with no failed test (an import error) is named too.
  it('reads the failed tests and failed files of a JSON report', () => {
    const report = {
      testResults: [
        { name: '/w/src/a.test.ts', status: 'failed', assertionResults: [{ fullName: 'A waits', status: 'failed' }, { fullName: 'A ok', status: 'passed' }] },
        { name: '/w/src/b.test.ts', status: 'failed', message: 'Cannot find module\nstack', assertionResults: [] },
        { name: '/w/src/c.test.ts', status: 'passed', assertionResults: [{ fullName: 'C', status: 'passed' }] },
      ],
    };
    expect(failedTests(report)).toEqual([
      { file: '/w/src/a.test.ts', test: 'A waits' },
      { file: '/w/src/b.test.ts', test: '(file) Cannot find module' },
    ]);
  });
});

describe('tally', () => {
  // A test is counted once per run it failed in, most failures first, with the path from src/.
  it('counts the runs each test failed in', () => {
    const a = { file: '/w/src/a.test.ts', test: 'A' };
    const b = { file: '/w/src/b.test.ts', test: 'B' };
    expect(tally([[a, a], [a, b], []], 3)).toEqual(['2 of 3 runs: src/a.test.ts > A', '1 of 3 runs: src/b.test.ts > B']);
  });
});

describe('run', () => {
  // One failure in five runs fails the whole: a race is a fault, with the test's name.
  it('fails when any run fails, and names the test', () => {
    let i = 0;
    const lines = [];
    const vitest = () => (++i === 3 ? { ok: false, failed: [{ file: '/w/src/t.test.tsx', test: 'waits for the heading' }] } : { ok: true, failed: [] });
    expect(run(['src/t.test.tsx', '--times', '5'], { vitest, log: (l) => lines.push(l) })).toBe(1);
    expect(i).toBe(5);
    expect(lines.join('\n')).toContain('1 of 5 runs: src/t.test.tsx > waits for the heading');
  });

  // Every run green passes.
  it('passes when every run passes', () => {
    const lines = [];
    expect(run(['src/t.test.tsx', '--times', '2'], { vitest: () => ({ ok: true, failed: [] }), log: (l) => lines.push(l) })).toBe(0);
    expect(lines.at(-1)).toContain('all 2 runs passed');
  });

  // Purpose (retro of device copy two, finding 5): each run's line, and a last line before the verdict, say how many test
  // files vitest ran and how long it took, so a slow merge shows its cost.
  it('prints the number of test files and the time of each run, and of all of them', () => {
    const lines = [];
    let t = 0;
    const now = () => (t += 4000);
    const vitest = () => ({ ok: true, failed: [], testFiles: 47 });
    expect(run(['src/t.test.tsx', '--times', '2'], { vitest, now, log: (l) => lines.push(l) })).toBe(0);
    expect(lines).toContain('  run 1: passed, 47 test file(s), 4 s');
    expect(lines).toContain('test:repeat: 47 test file(s) per run, 2 runs, 20 s in all.');
    expect(lines.at(-1)).toContain('all 2 runs passed');
  });

  // A merge of a checked tree (dungeon turn retro, finding 3: a one-word merge took 28 minutes on the related run)
  // repeats only the test files it changes, as plain files, not `vitest related` on its source files.
  it('repeats only the changed test files with --staged alone', () => {
    const calls = [];
    const lines = [];
    const changed = () => ['src/app/GmPlacePage.tsx', 'src/app/gmPlacePageDungeon.test.tsx', 'scripts/a.test.mjs', 'scripts/a.mjs'];
    const vitest = (files, related) => (calls.push({ files, related }), { ok: true, failed: [] });
    expect(run(['--staged'], { changed, vitest, log: (l) => lines.push(l) })).toBe(0);
    expect(calls).toHaveLength(5);
    expect(calls[0]).toEqual({ files: ['src/app/gmPlacePageDungeon.test.tsx', 'scripts/a.test.mjs'], related: false });
    expect(lines.join('\n')).toContain('2 changed test file(s)');
  });

  // A checked-tree merge that changes no test file says so and runs nothing.
  it('skips with --staged alone when no test file changed', () => {
    let called = false;
    const lines = [];
    const vitest = () => ((called = true), { ok: true, failed: [] });
    expect(run(['--staged'], { changed: () => ['src/app/GmPlacePage.tsx'], vitest, log: (l) => lines.push(l) })).toBe(0);
    expect(called).toBe(false);
    expect(lines.join('\n')).toContain('no test file changed');
  });

  // The race guard stays: --related --staged still runs `vitest related` on every changed source and test file.
  it('keeps the related run for --related --staged', () => {
    const calls = [];
    const vitest = (files, related) => (calls.push({ files, related }), { ok: true, failed: [] });
    const changed = () => ['src/app/GmPlacePage.tsx', 'src/app/gmPlacePageDungeon.test.tsx'];
    expect(run(['--related', '--staged'], { changed, vitest, log: () => {} })).toBe(0);
    expect(calls[0]).toEqual({ files: ['src/app/GmPlacePage.tsx', 'src/app/gmPlacePageDungeon.test.tsx'], related: true });
  });

  // Bad arguments stop before any run.
  it('stops on bad arguments', () => {
    let called = false;
    expect(run([], { vitest: () => ((called = true), { ok: true, failed: [] }), log: () => {} })).toBe(3);
    expect(called).toBe(false);
  });
});
