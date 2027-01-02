// Shares the layout checks out between check.yml's twelve layout shards by measured time, not by count (#2341).
// Playwright's own --shard=N/12 cuts its list of tests, in file order, into twelve equal counts. Files with
// neighbouring names test the same screen, so slow ones stood together, and one part could reach the 75 minute limit.
//
//   node scripts/layout-parts.mjs --part <n>       writes part n's list of spec files to a temporary file and prints
//                                                  the one Playwright option that runs it (check.yml, layout-shard)
//   node scripts/layout-parts.mjs --check          asks Playwright which tests each part runs, and fails when a test
//                                                  is in no part or in two (check.yml, the last shard); no browser
//   node scripts/layout-parts.mjs --times <run id> [<run id> ...]
//                                                  renews scripts/layout-part-times.json from those Check runs' reports
//
// - A part holds whole spec files, so a new test in a file runs with its file, and a file's beforeAll runs once.
// - The times are committed, not read from the last night run: all twelve parts of a run, and a second run of one
//   failed part, then work from the same numbers. Old times only make the parts less even; no test is lost.
// - The last part's option names what the OTHER parts run and leaves it out (--test-list-invert), so whatever the
//   lists do not name still runs there. A spec file with no measured time counts as an average one.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** How many layout shards a full run has (check.yml, layout-shard). */
export const PARTS = 12;
/** Each spec file's test time in milliseconds, both browsers and all tries added. */
export const TIMES = 'scripts/layout-part-times.json';

const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Shares the spec files out: the slowest file first, each to the part with the least time so far. Returns `count`
 * lists of file names. The order of `files` does not matter, so every machine makes the same lists.
 */
export function shareOut(files, times, count = PARTS) {
  const known = files.filter((file) => times[file] > 0).map((file) => times[file]);
  const average = known.length ? known.reduce((sum, ms) => sum + ms, 0) / known.length : 1;
  const timed = files.map((file) => ({ file, ms: times[file] > 0 ? times[file] : average }));
  timed.sort((a, b) => b.ms - a.ms || byName(a.file, b.file));
  const parts = Array.from({ length: count }, () => ({ files: [], ms: 0 }));
  for (const { file, ms } of timed) {
    const least = parts.reduce((best, part) => (part.ms < best.ms ? part : best));
    least.files.push(file);
    least.ms += ms;
  }
  return parts.map((part) => part.files.sort(byName));
}

/** Part n's Playwright option and the spec files its list names (the last part: every other part's). */
export function partList(parts, n) {
  if (!Number.isInteger(n) || n < 1 || n > parts.length) throw new Error(`no part ${n}: the parts are 1 to ${parts.length}`);
  if (n < parts.length) return { option: '--test-list', files: parts[n - 1] };
  return { option: '--test-list-invert', files: parts.slice(0, -1).flat() };
}

/** Every test in a Playwright JSON report, once for each browser, with the spec it stands in, as the report has them. */
export function reportTests(report) {
  const found = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) for (const test of spec.tests ?? []) found.push({ spec, test });
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return found;
}

/** Every test in a Playwright JSON report, once for each browser: { file, name, ms }, ms being all its tries. */
export function reportTimes(report) {
  return reportTests(report).map(({ spec, test }) => ({
    file: spec.file,
    // The id is Playwright's own, made from the file and the whole title.
    name: `${test.projectName}, ${spec.file}:${spec.line}, ${spec.title} (${spec.id})`,
    ms: (test.results ?? []).reduce((sum, result) => sum + result.duration, 0),
  }));
}

/** What is wrong with the parts: a test of the whole suite in no part, a test in two, one the suite lacks, a part with none. */
export function partProblems(all, parts) {
  const where = new Map(all.map((name) => [name, []]));
  const problems = all.length ? [] : ['Playwright listed no test at all'];
  parts.forEach((names, i) => {
    // Playwright is green on a list that matches nothing; the last part would then run the whole suite alone.
    if (names.length === 0) problems.push(`part ${i + 1} runs no test`);
    for (const name of names) {
      if (where.has(name)) where.get(name).push(i + 1);
      else problems.push(`in part ${i + 1} but not in the whole suite: ${name}`);
    }
  });
  for (const [name, at] of where) {
    if (at.length === 0) problems.push(`in no part: ${name}`);
    if (at.length > 1) problems.push(`in parts ${at.join(' and ')}: ${name}`);
  }
  return problems;
}

/** Each spec file's time in one run, from its shards' reports, in milliseconds. */
export function fileTimes(reports) {
  const times = {};
  for (const { file, ms } of reports.flatMap(reportTimes)) times[file] = (times[file] ?? 0) + ms;
  return times;
}

/** The median of each file's times over several runs, for the files that exist now, in name order. */
export function medianTimes(runs, files) {
  const median = {};
  for (const file of [...files].sort(byName)) {
    const seen = runs.map((times) => times[file]).filter((ms) => ms > 0).sort((a, b) => a - b);
    if (seen.length) median[file] = Math.round((seen[(seen.length - 1) >> 1] + seen[seen.length >> 1]) / 2);
  }
  return median;
}

// ---- the real world: the spec files, Playwright and GitHub ----

/** gh fills in the names from the folder's git remote. */
const ACTIONS = 'repos/{owner}/{repo}/actions';

function specFiles() {
  const files = readdirSync('tests/layout', { recursive: true }).map((file) => file.replace(/\\/g, '/'));
  return files.filter((file) => file.endsWith('.spec.ts'));
}

function currentParts() {
  return shareOut(specFiles(), JSON.parse(readFileSync(TIMES, 'utf8')));
}

/** Writes part n's list to a temporary file and returns the one option that runs it. */
function writePart(parts, n) {
  const { option, files } = partList(parts, n);
  const list = join(mkdtempSync(join(tmpdir(), 'layout-part-')), 'list.txt');
  writeFileSync(list, `${files.join('\n')}\n`);
  return `${option}=${list}`;
}

/** The names of the tests Playwright would run with these options (it lists them and opens no browser). */
function listed(options) {
  const args = ['node_modules/@playwright/test/cli.js', 'test', '--list', '--reporter=json', ...options];
  const out = execFileSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return reportTimes(JSON.parse(out)).map((test) => test.name);
}

/** One shard's JSON report, out of the run's kept screenshots (up to a few hundred megabytes, removed at once). */
function shardReport(run, artifacts, n) {
  const kept = artifacts.filter((a) => a.name === `layout-screens-${n}` && !a.expired);
  kept.sort((a, b) => byName(a.created_at, b.created_at));
  if (!kept.length) throw new Error(`run ${run} keeps no layout-screens-${n} (they stay for one day)`);
  const dir = mkdtempSync(join(tmpdir(), 'layout-times-'));
  try {
    const got = spawnSync('gh', ['api', `${ACTIONS}/artifacts/${kept.at(-1).id}/zip`], { maxBuffer: 2 ** 31 - 1 });
    if (got.error || got.status !== 0) throw new Error(`run ${run}: layout-screens-${n} did not download`);
    const zip = join(dir, 'screens.zip');
    writeFileSync(zip, got.stdout);
    const report = 'layout-report.json';
    // unzip on Linux and in Git Bash; Windows' own tar reads a zip too.
    const unpacked =
      spawnSync('unzip', ['-q', '-o', zip, report, '-d', dir]).status === 0 || spawnSync('tar', ['-xf', zip, '-C', dir, report]).status === 0;
    if (!unpacked) throw new Error(`run ${run}: layout-screens-${n} holds no ${report}`);
    return JSON.parse(readFileSync(join(dir, report), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runTimes(run) {
  const out = execFileSync('gh', ['api', `${ACTIONS}/runs/${run}/artifacts?per_page=100`], { encoding: 'utf8' });
  const { artifacts } = JSON.parse(out);
  return fileTimes(Array.from({ length: PARTS }, (_, i) => shardReport(run, artifacts, i + 1)));
}

function main([command, ...rest]) {
  if (command === '--part' && rest.length === 1) {
    console.log(writePart(currentParts(), Number(rest[0])));
    return 0;
  }
  if (command === '--check' && rest.length === 0) {
    const parts = currentParts();
    const all = listed([]);
    const problems = partProblems(all, parts.map((_, i) => listed([writePart(parts, i + 1)])));
    for (const problem of problems.slice(0, 20)) console.log(`::error::Layout parts: ${problem}`);
    if (problems.length) console.log(`${problems.length} problems in the layout parts (the first 20 are above).`);
    else console.log(`Each of the ${all.length} layout tests is in exactly one of the ${PARTS} parts.`);
    return problems.length ? 1 : 0;
  }
  if (command === '--times' && rest.length > 0 && rest.every((run) => /^\d+$/.test(run))) {
    const times = medianTimes(rest.map(runTimes), specFiles());
    writeFileSync(TIMES, `${JSON.stringify(times, null, 2)}\n`);
    console.log(`${TIMES}: ${Object.keys(times).length} spec files timed over ${rest.length} run(s).`);
    return 0;
  }
  console.error('Usage: node scripts/layout-parts.mjs --part <n> | --check | --times <run id> [<run id> ...]');
  return 3;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv.slice(2));
