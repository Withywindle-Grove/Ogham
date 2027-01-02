// Tests for scripts/layout-growth.mjs: the picture check's growth, and the night run's warning (#2866).
// Purposes, as sentences:
// - The run is too slow above 20% over the stored seconds per test, and not at 20% or under it.
// - More tests at the same speed are growth to show, not a fault.
// - The sum of all parts counts, so one slow machine alone does not turn the run red.
// - A run with a missing part, a part that came twice or a part with no test gives no figure, not a false one.
// - The stored figure has its cause beside it.
import { readFileSync } from 'node:fs';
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
    expect(growth(at(3.7), stored).slow).toBe(true);
    expect(growth(at(3.7), stored).text).toContain('One test takes 23% longer than the stored figure.');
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
  // Purpose: a part's figures come from Playwright's own report, a test in two browsers counting as two.
  it("are read from a part's report", () => {
    const spec = { file: 'bog.spec.ts', line: 1, title: 'the bog', id: 'a', tests: [{ projectName: 'webkit', results: [] }, { projectName: 'chromium', results: [] }] };
    expect(partFigures({ stats: { duration: 90_000 }, suites: [{ specs: [spec] }] }, 7)).toEqual({ part: 7, tests: 2, minutes: 1.5 });
  });

  // Purpose: nobody raises the figure without the cause.
  it('are stored with their cause, and refused without it', () => {
    const kept = JSON.parse(readFileSync(STORED, 'utf8'));
    expect(() => growth(at(3), kept)).not.toThrow();
    expect(() => growth(at(3), { ...stored, why: ' ' })).toThrow('write the cause beside the figure');
  });
});
