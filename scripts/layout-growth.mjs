// Shows how the picture check grows, and turns the night run red when one test gets slower (#2866).
// From 23 Dec 2026 to 2 Jan 2027 a full run went from 228 to 913 machine minutes, and only its time limit was raised.
//
//   node scripts/layout-growth.mjs --part <n>         prints part n's figures, from its Playwright report, as one line
//   node scripts/layout-growth.mjs --sum <folder>     adds the twelve parts' lines up, prints the figures beside main's
//                                                     stored ones, and with --night is red above the limit
//
// - The figure is the seconds of machine time for one test, over all twelve parts. One part says little: GitHub's
//   machines differ by about half. The time is Playwright's own, from its start to its end, without the set-up.
// - A run with a missing part gives no figure. It is not red for that: the missing part's own job is.
// - Whoever raises the stored figure (scripts/layout-growth.json) or a part's time limit (check.yml) writes the cause
//   beside it. The night run goes red in the script when `why` is empty.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PARTS, reportTests } from './layout-parts.mjs';

export const STORED = 'scripts/layout-growth.json';
/** How much slower one test may get than the stored figure. */
export const LIMIT = 1.2;

/** One part's figures: how many tests it ran, and its minutes on the machine. A part cut off before its end (a test with
 *  no result at all; a skipped one has a result that says so) counts no test, so the run gives no figure. */
export function partFigures(report, part) {
  const tests = reportTests(report).map(({ test }) => test.results ?? []);
  const cut = tests.some((results) => results.length === 0);
  const ran = tests.filter((results) => results.some(({ status }) => status !== 'skipped'));
  return { part, tests: cut ? 0 : ran.length, minutes: report.stats.duration / 60_000 };
}

/** The whole run's figures, or null when a part is missing, came twice or ran no test. */
export function runFigures(parts) {
  const numbers = new Set(parts.map(({ part }) => part));
  const whole = parts.length === PARTS && numbers.size === PARTS && parts.every(({ tests, minutes }) => tests > 0 && minutes > 0);
  if (!whole) return null;
  const tests = parts.reduce((sum, part) => sum + part.tests, 0);
  const minutes = parts.reduce((sum, part) => sum + part.minutes, 0);
  return { tests, minutes, longest: Math.max(...parts.map((part) => part.minutes)), secondsPerTest: (minutes * 60) / tests };
}

/** What the run's summary says, and whether the run is too slow for the stored figure. */
export function growth(now, stored) {
  if (!stored.why?.trim()) throw new Error(`${STORED} has no "why": write the cause beside the figure`);
  if (!now) return { slow: false, text: 'The picture check: no figures, because a part is missing.' };
  const row = (name, f) => `| ${name} | ${f.tests} | ${Math.round(f.minutes)} | ${Math.round(f.longest)} | ${f.secondsPerTest.toFixed(2)} |`;
  // In whole hundredths of a second, as the table shows them, so exactly 20% is not above 20%.
  const slow = Math.round(now.secondsPerTest * 100) > Math.round(stored.secondsPerTest * LIMIT * 100);
  const more = ((now.secondsPerTest / stored.secondsPerTest - 1) * 100).toFixed(1);
  const lines = [
    '| The picture check | Tests | Machine minutes | Longest part (min) | Seconds per test |',
    '|---|---|---|---|---|',
    row('This run', now),
    row('Stored', stored),
  ];
  if (slow) lines.push('', `One test takes ${more}% longer than the stored figure. Find the cause before anyone raises the figure or a time limit (#2866).`);
  return { slow, text: lines.join('\n') };
}

function main([command, value, night]) {
  const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
  if (command === '--part' && /^\d+$/.test(value ?? '')) {
    console.log(JSON.stringify(partFigures(read('test-results/layout-report.json'), Number(value))));
    return 0;
  }
  if (command === '--sum' && value) {
    const files = readdirSync(value, { recursive: true }).filter((file) => file.endsWith('layout-figures.json'));
    const { slow, text } = growth(runFigures(files.map((file) => read(join(value, file)))), read(STORED));
    console.log(text);
    if (!slow || night !== '--night') return 0;
    console.error(`::error::One test takes over ${Math.round((LIMIT - 1) * 100)}% longer than the stored figure. Find the cause before anyone raises it (#2866).`);
    return 1;
  }
  console.error('Usage: node scripts/layout-growth.mjs --part <n> | --sum <folder> [--night]');
  return 3;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
