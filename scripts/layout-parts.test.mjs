// Tests for scripts/layout-parts.mjs: the layout checks shared out between twelve shards by measured time (#2341).
// Purposes, as sentences:
// - The parts take about equal time, and slow files with neighbouring names do not stand together.
// - Every machine makes the same parts, whatever order it reads the files in.
// - A spec file with no measured time is still in one part, and counts as an average one.
// - The last part is told what to leave out, so it runs whatever no list names; there is no part 0 or 13.
// - A test in no part, in two parts, or unknown to the whole suite is a problem; so is an empty suite.
// - A test that runs in both browsers counts as two.
// - A file's time adds all tries of all its tests; over several runs the median counts, for files that still exist.
// - The committed times share today's spec files out evenly, each in exactly one part.
// - The workflow runs as many shards as there are parts.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fileTimes, medianTimes, partList, partProblems, PARTS, reportTimes, shareOut, TIMES } from './layout-parts.mjs';

const sum = (files, times) => files.reduce((total, file) => total + times[file], 0);

describe('sharing the spec files out', () => {
  // Purpose: the fault of #2341: neighbours in name order were all slow, and one part took more than twice another.
  it('gives the parts about equal time, and parts slow neighbours', () => {
    const times = { 'a1.spec.ts': 30, 'a2.spec.ts': 30, 'a3.spec.ts': 30, 'b.spec.ts': 10, 'c.spec.ts': 10, 'd.spec.ts': 10 };
    const parts = shareOut(Object.keys(times), times, 3);
    expect(parts.map((files) => sum(files, times))).toEqual([40, 40, 40]);
    for (const files of parts) expect(files.filter((file) => file.startsWith('a'))).toHaveLength(1);
  });

  // Purpose: the twelve shards each work the parts out alone, so the order a disk gives the files in must not matter.
  it('makes the same parts whatever the order of the files', () => {
    const files = ['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'd.spec.ts', 'e.spec.ts'];
    const times = { 'a.spec.ts': 5, 'b.spec.ts': 5, 'c.spec.ts': 5, 'd.spec.ts': 1 };
    expect(shareOut([...files].reverse(), times, 2)).toEqual(shareOut(files, times, 2));
  });

  // Purpose: a new spec file runs before anyone has timed it, and is not taken for a quick one.
  it('puts a file with no time in one part, as an average file', () => {
    // The average is 18, so the new file goes second and fills a part. As a file of no time it would go last, beside b.
    const times = { 'a.spec.ts': 30, 'b.spec.ts': 10, 'c.spec.ts': 14 };
    expect(shareOut([...Object.keys(times), 'new.spec.ts'], times, 3)).toEqual([['a.spec.ts'], ['new.spec.ts'], ['b.spec.ts', 'c.spec.ts']]);
  });
});

describe('the option for one part', () => {
  const parts = [['a.spec.ts'], ['b.spec.ts', 'c.spec.ts'], ['d.spec.ts']];

  // Purpose: only the last part may be "all but the others"; two of those would run the same tests twice.
  it("names a part's own files, and for the last part every other part's", () => {
    expect(partList(parts, 1)).toEqual({ option: '--test-list', files: ['a.spec.ts'] });
    expect(partList(parts, 2)).toEqual({ option: '--test-list', files: ['b.spec.ts', 'c.spec.ts'] });
    expect(partList(parts, 3)).toEqual({ option: '--test-list-invert', files: ['a.spec.ts', 'b.spec.ts', 'c.spec.ts'] });
  });

  // Purpose: a shard number the script does not know stops the shard, and does not run some other part.
  it('refuses a part that is not there', () => {
    for (const n of [0, 4, 1.5, NaN]) expect(() => partList(parts, n), String(n)).toThrow('the parts are 1 to 3');
  });
});

describe('every test in exactly one part', () => {
  // Purpose: the check that keeps a test from being lost or run twice.
  it('names a test in no part, in two parts, or in a part alone', () => {
    expect(partProblems(['x', 'y'], [['x'], ['y']])).toEqual([]);
    expect(partProblems(['x', 'y', 'z'], [['x'], ['y']])).toEqual(['in no part: z']);
    expect(partProblems(['x', 'y'], [['x', 'y'], ['y']])).toEqual(['in parts 1 and 2: y']);
    expect(partProblems(['x'], [['x'], ['z']])).toEqual(['in part 2 but not in the whole suite: z']);
  });

  // Purpose: Playwright is green on a list that matches nothing, and the last part then runs the whole suite alone: each
  // test is still in exactly one part, but the sharing is gone.
  it('is a problem when a part runs no test', () => {
    expect(partProblems(['x', 'y'], [[], ['x', 'y']])).toEqual(['part 1 runs no test']);
  });

  // Purpose: when Playwright lists nothing, nothing was proved, so the check must not be green.
  it('is a problem when the suite is empty', () => {
    expect(partProblems([], [])).toEqual(['Playwright listed no test at all']);
  });
});

/** A Playwright JSON report of one spec file: a test in both browsers, one of them tried twice, in a nested describe. */
const report = (file, [webkit, retry, chromium]) => ({
  suites: [
    {
      file,
      specs: [],
      suites: [
        {
          specs: [
            {
              id: 'id-1',
              title: 'one line',
              file,
              line: 7,
              tests: [
                { projectName: 'webkit', results: [{ duration: webkit }, { duration: retry }] },
                { projectName: 'chromium', results: [{ duration: chromium }] },
              ],
            },
          ],
        },
      ],
    },
  ],
});

describe('reading the reports', () => {
  // Purpose: a spec file that runs in both browsers must keep both, so the check counts each as a test of its own.
  it('gives a test in two browsers two names, and adds its tries', () => {
    expect(reportTimes(report('a.spec.ts', [5, 6, 7]))).toEqual([
      { file: 'a.spec.ts', name: 'webkit, a.spec.ts:7, one line (id-1)', ms: 11 },
      { file: 'a.spec.ts', name: 'chromium, a.spec.ts:7, one line (id-1)', ms: 7 },
    ]);
  });

  // Purpose: a file's time is what it costs its shard: both browsers, every try, whichever shard ran it.
  it("adds a file's times over a run's shards", () => {
    expect(fileTimes([report('a.spec.ts', [5, 6, 7]), report('b.spec.ts', [1, 0, 0]), report('a.spec.ts', [2, 0, 0])])).toEqual({
      'a.spec.ts': 20,
      'b.spec.ts': 1,
    });
  });

  // Purpose: one slow machine must not decide a file's time, and a deleted file must leave the list.
  it('takes the median over the runs that ran a file, for the files that exist', () => {
    const runs = [{ 'b.spec.ts': 10, 'gone.spec.ts': 9 }, { 'b.spec.ts': 90, 'a.spec.ts': 4 }, { 'b.spec.ts': 20, 'a.spec.ts': 7 }];
    const median = medianTimes(runs, ['b.spec.ts', 'a.spec.ts', 'new.spec.ts']);
    expect(median).toEqual({ 'a.spec.ts': 6, 'b.spec.ts': 20 });
    expect(Object.keys(median)).toEqual(['a.spec.ts', 'b.spec.ts']);
  });
});

describe('the repository as it is', () => {
  const files = readdirSync('tests/layout').filter((file) => file.endsWith('.spec.ts'));
  const times = JSON.parse(readFileSync(TIMES, 'utf8'));

  // Purpose: the committed file is readable and names real spec files, so the parts are even in truth, not only here.
  // The evenness is asked of the timed files only, so a branch that adds spec files is not red for want of times.
  it('shares every spec file out once, with no part over 1.1 times the average by the committed times', () => {
    const parts = shareOut(files, times);
    expect(parts).toHaveLength(PARTS);
    expect(parts.flat().sort()).toEqual([...files].sort());
    const timed = files.filter((file) => times[file]);
    const each = shareOut(timed, times).map((part) => sum(part, times));
    expect(Math.max(...each) / (sum(timed, times) / PARTS)).toBeLessThan(1.1);
    for (const ms of Object.values(times)) expect(Number.isInteger(ms) && ms > 0).toBe(true);
  });

  // Purpose: a thirteenth shard, or an eleventh the last, would leave a part unrun.
  it('has as many parts as the workflow has shards', () => {
    const workflow = readFileSync('.github/workflows/check.yml', 'utf8');
    const matrix = /\n {2}layout-shard:\n[\s\S]*?\n {8}shard: \[([\d, ]+)\]\n/.exec(workflow)?.[1];
    expect(matrix?.split(', ').map(Number)).toEqual(Array.from({ length: PARTS }, (_, i) => i + 1));
  });
});
