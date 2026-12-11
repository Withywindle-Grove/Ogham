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

  // Bad arguments stop before any run.
  it('stops on bad arguments', () => {
    let called = false;
    expect(run([], { vitest: () => ((called = true), { ok: true, failed: [] }), log: () => {} })).toBe(3);
    expect(called).toBe(false);
  });
});
