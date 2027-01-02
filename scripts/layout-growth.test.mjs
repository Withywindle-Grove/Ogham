// Tests for scripts/layout-growth.mjs: the picture check's growth, and the night run's warning (#2866).
// Purposes, as sentences:
// - The run is too slow above 20% over the stored seconds per test, and not at 20% or under it.
// - More tests at the same speed are growth to show, not a fault.
// - The sum of all parts counts, so one slow machine alone does not turn the run red.
// - A run with a missing part, a part that came twice or a part with no test gives no figure, not a false one.
// - The stored figure has its cause beside it.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { growth, partFigures, runFigures, STORED } from './layout-growth.mjs';

const parts = (change = {}) => Array.from({ length: 12 }, (_, i) => ({ part: i + 1, tests: 100, minutes: 5, ...change[i + 1] }));
// 1200 tests in 60 minutes: 3 seconds a test.
const stored = { tests: 1200, minutes: 60, longest: 5, secondsPerTest: 3, why: 'the lantern loop' };
const at = (secondsPerTest) => ({ tests: 1200, minutes: secondsPerTest * 20, longest: 9, secondsPerTest });

describe('the warning', () => {
  // Purpose: the night run must go red for a slower test, and only past the limit.
  it('comes above 20% over the stored figure, not under it', () => {
    expect(growth(at(3.5), stored).slow).toBe(false);
    expect(growth(at(3.6), stored).slow).toBe(false); // exactly 20%
    expect(growth(at(3.61), stored).slow).toBe(true);
    expect(growth(at(3.61), stored).text).toContain('One test takes 20.3% longer than the stored figure.');
  });

  // Purpose: twice the tests at the same speed is not a slower test.
  it('does not come for more tests', () => {
    const twice = runFigures(parts().map((part) => ({ ...part, tests: 200, minutes: 10 })));
    expect(twice).toEqual({ tests: 2400, minutes: 120, longest: 10, secondsPerTest: 3 });
    expect(growth(twice, stored).slow).toBe(false);
  });

  // Purpose: one of GitHub's slow machines takes twice the time; the run as a whole is 8% slower.
  it('does not come for one slow part', () => {
    const now = runFigures(parts({ 4: { minutes: 10 } }));
    expect(now.longest).toBe(10);
    expect(growth(now, stored).slow).toBe(false);
  });

  // Purpose: the summary shows this run's four figures beside the stored ones.
  it('shows the figures beside the stored ones', () => {
    const { text } = growth(at(3.5), stored);
    expect(text).toContain('| This run | 1200 | 70 | 9 | 3.50 |');
    expect(text).toContain('| Stored | 1200 | 60 | 5 | 3.00 |');
  });
});

describe('a run that is not whole', () => {
  // Purpose: eleven parts would give a wrong sum, so there is no figure and no warning.
  it('gives no figure', () => {
    expect(runFigures(parts().slice(1))).toBeNull();
    expect(runFigures([...parts().slice(1), parts()[1]])).toBeNull();
    expect(runFigures(parts({ 3: { tests: 0 } }))).toBeNull();
    expect(growth(null, stored)).toEqual({ slow: false, text: 'The picture check: no figures, because a part is missing.' });
  });
});

describe('the figures', () => {
  const report = (...statuses) => ({
    stats: { duration: 90_000 },
    suites: [{ specs: [{ file: 'bog.spec.ts', tests: statuses.map((status) => ({ results: status ? [{ status, duration: 5 }] : [] })) }] }],
  });

  // Purpose: a part's figures come from Playwright's own report, a test in two browsers counting as two; a skipped test
  // takes no time, so it would make each test look quicker.
  it("are read from a part's report, without the skipped tests", () => {
    expect(partFigures(report('passed', 'failed', 'skipped'), 7)).toEqual({ part: 7, tests: 2, minutes: 1.5 });
  });

  // Purpose: a part stopped before its end lists tests it never ran; it counts as missing.
  it('count no test for a part that was cut off', () => {
    expect(partFigures(report('passed', null), 7).tests).toBe(0);
  });

  // Purpose: the script itself goes red, with --night only, so a pull request shows the growth and is not stopped.
  it('turn the night run red, and no other run', () => {
    const folder = mkdtempSync(join(tmpdir(), 'layout-growth-'));
    try {
      for (const part of parts({ 1: { minutes: 5000 } })) {
        mkdirSync(join(folder, `part-${part.part}`));
        writeFileSync(join(folder, `part-${part.part}`, 'layout-figures.json'), JSON.stringify(part));
      }
      const run = (...options) => spawnSync(process.execPath, ['scripts/layout-growth.mjs', '--sum', folder, ...options], { encoding: 'utf8' });
      expect(run('--night').status).toBe(1);
      expect(run('--night').stdout).toContain('longer than the stored figure');
      expect(run('--night').stderr).toContain('::error::One test takes over 20% longer'); // the run's page shows this line
      expect(run().status).toBe(0);
      rmSync(join(folder, 'part-12'), { recursive: true });
      expect(run('--night')).toMatchObject({ status: 0, stdout: 'The picture check: no figures, because a part is missing.\n' });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  // Purpose: nobody raises the figure without the cause.
  it('are stored with their cause, and refused without it', () => {
    const kept = JSON.parse(readFileSync(STORED, 'utf8'));
    expect(() => growth(at(3), kept)).not.toThrow();
    expect(() => growth(at(3), { ...stored, why: ' ' })).toThrow('write the cause beside the figure');
  });
});
