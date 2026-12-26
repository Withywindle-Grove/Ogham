// Purpose: the raw link finder's report says each place once with the first test that drew it, the most seen first, and
// the run is red when a place shows a raw mark, when a file did not load or when nothing ran (links-raw-reporter.mjs).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RawLinks, { placesIn } from './links-raw-reporter.mjs';

const line = (place, test) => ({ place, text: 'A [[item:lamp|lamp]]', file: 'src/app/lamp.test.tsx', test });
const module = (state, results) => ({ relativeModuleId: 'src/app/lamp.test.tsx', state: () => state, children: { size: results.length, allTests: () => results.map((r) => ({ result: () => ({ state: r }) })) } });

describe('the raw link finder’s report', () => {
  let before;
  beforeEach(() => {
    before = process.exitCode;
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    process.exitCode = before;
    vi.restoreAllMocks();
  });

  it('says each place once, the most seen first', () => {
    expect(placesIn([line('.a', 'one'), line('.b', 'two'), line('.b', 'three')]).map((p) => [p.place, p.times, p.test])).toEqual([
      ['.b', 2, 'two'],
      ['.a', 1, 'one'],
    ]);
  });

  it.each([
    ['green with no raw mark, a failed test aside', [], [module('failed', ['passed', 'failed'])], 0],
    ['red with a raw mark', [line('.a', 'one')], [module('passed', ['passed'])], 1],
    ['red when a file did not load', [], [module('passed', ['passed']), module('failed', [])], 1],
    ['red when nothing ran', [], [], 1],
  ])('is %s', (_, lines, modules, code) => {
    const report = new RawLinks();
    report.onUserConsoleLog({ content: lines.map((l) => `RAW-LINK ${JSON.stringify(l)}`).join('\n') });
    report.onTestRunEnd(modules);
    expect(process.exitCode).toBe(code);
  });
});
