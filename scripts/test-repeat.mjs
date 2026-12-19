// Runs tests several times, to catch a race (retro of the device copy loop, finding 3; second retro, finding 5). Five
// tests waited for a heading that shows for one frame after Start: CI passed them by luck on the reviewed tip, and
// 5 of 15 runs failed on the merged tree. One run cannot see such a race; several can.
//
// Usage: npm run test:repeat -- <test file> [<test file> ...] [--times <n>]   (default 15)
//        npm run test:repeat -- --related <base> [--times <n>]               (default 5)
//        npm run test:repeat -- --related --staged [--times <n>]             (default 5)
//        npm run test:repeat -- --staged [--times <n>]                       (default 5)
// With files: runs those test files n times. With --related: runs `vitest related` on the source and test files
// changed from <base> (`git diff <base>...HEAD`), or staged for the commit (--staged; the pre-commit hook gives this
// for a merge of a ticket branch into an integration branch). With --staged alone: runs only the staged test files,
// as plain files; the hook gives this for a merge whose tree already passed the full check (scripts/checked-tree.mjs
// known), where the related run took 28 minutes for a one-word change (dungeon turn retro, finding 3).
// It names each test that failed, and in how many runs.
// Exit 0: every run passed. Exit 1: a test failed in one run or more: a race until shown otherwise (docs/testing.md,
// Repeated runs). Exit 3: the arguments or git could not be read.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pickFiles, UNIT_TEST } from './check-quick.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const WINDOWS = process.platform === 'win32';

/** The options from the command line, or { error }. */
export function parseArgs(argv) {
  const opts = { files: [], related: false, staged: false, base: undefined, times: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--times') {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) return { error: '--times takes a whole number above 0' };
      opts.times = n;
    } else if (a === '--related') opts.related = true;
    else if (a === '--staged') opts.staged = true;
    else if (opts.related && !opts.base && !a.startsWith('--')) opts.base = a;
    else if (!a.startsWith('--')) opts.files.push(a);
    else return { error: `unknown option ${a}` };
  }
  if (opts.related && !opts.staged && !opts.base) return { error: '--related needs a base, or --staged' };
  if (!opts.related && !opts.staged && opts.files.length === 0) return { error: 'name a test file, or give --related or --staged' };
  if (!opts.related && opts.staged && opts.files.length > 0) return { error: '--staged alone takes no test file' };
  opts.times ??= opts.related || opts.staged ? 5 : 15;
  return opts;
}

/** The failed tests of one run, from vitest's JSON report: [{ file, test }]. */
export function failedTests(report) {
  const failed = [];
  for (const file of report?.testResults ?? []) {
    const bad = (file.assertionResults ?? []).filter((t) => t.status === 'failed');
    for (const t of bad) failed.push({ file: file.name, test: t.fullName ?? t.title });
    if (bad.length === 0 && file.status === 'failed') failed.push({ file: file.name, test: file.message ? `(file) ${file.message.split('\n')[0]}` : '(the file failed)' });
  }
  return failed;
}

/** One line per failed test: "<n> of <times> runs: <file> > <test>", most failures first. */
export function tally(runs, times) {
  const counts = new Map();
  for (const failed of runs) {
    for (const key of new Set(failed.map((f) => `${f.file.replace(/^.*?(?=(src|scripts|tests)\/)/, '')} > ${f.test}`))) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([key, n]) => `${n} of ${times} runs: ${key}`);
}

/** A unit test file vitest runs (vite.config.ts, test.include; the same pattern as the quick check). */
export const isUnitTest = (path) => UNIT_TEST.test(path);

function changed({ base, staged }, cwd) {
  const args = staged ? ['diff', '--cached', '--name-only', '--diff-filter=d'] : ['diff', '--name-only', '--diff-filter=d', `${base}...HEAD`];
  const out = execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8' });
  return pickFiles(out.split('\n').filter(Boolean), (p) => existsSync(join(cwd, p))).related;
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log, vitest = runVitest, changed: listChanged = changed, now = Date.now } = {}) {
  const opts = parseArgs(argv);
  if (opts.error) {
    log(`test:repeat: ${opts.error}.`);
    log('Usage: npm run test:repeat -- <test file> ... [--times n]   or   npm run test:repeat -- --related <base>|--staged [--times n]');
    return 3;
  }
  let files = opts.files;
  const testsOnly = opts.staged && !opts.related;
  if (opts.related || testsOnly) {
    try {
      files = listChanged(opts, cwd);
    } catch (e) {
      log(`test:repeat: git could not list the changed files: ${(e.stderr?.toString() || e.message).trim().split('\n')[0]}`);
      return 3;
    }
    if (testsOnly) files = files.filter(isUnitTest);
    if (files.length === 0) {
      log(testsOnly ? 'test:repeat: no test file changed by this commit, so none to repeat.' : 'test:repeat: no changed source or test file, so no related test to repeat.');
      return 0;
    }
  }
  const what = opts.related ? `the tests related to ${files.length} changed file(s)` : testsOnly ? `${files.length} changed test file(s)` : `${files.length} test file(s)`;
  log(`test:repeat: running ${what} ${opts.times} times.`);
  const runs = [];
  const started = now();
  let ran = 0;
  for (let i = 1; i <= opts.times; i++) {
    const at = now();
    const { failed, ok, testFiles } = vitest(files, opts.related, cwd);
    runs.push(failed);
    ran = testFiles ?? ran;
    // The cost of the repeat, so a slow merge shows it (retro of device copy two, finding 5: merges took 3.3 times the
    // ticket's own check, cause not traced).
    log(`  run ${i}: ${ok ? 'passed' : `FAILED (${failed.length} test(s))`}${testFiles === undefined ? '' : `, ${testFiles} test file(s)`}, ${Math.round((now() - at) / 1000)} s`);
  }
  log(`test:repeat: ${ran > 0 ? `${ran} test file(s) per run, ` : ''}${opts.times} runs, ${Math.round((now() - started) / 1000)} s in all.`);
  const lines = tally(runs, opts.times);
  const failedRuns = runs.filter((f) => f.length > 0).length;
  if (failedRuns === 0) {
    log(`test:repeat: all ${opts.times} runs passed.`);
    return 0;
  }
  for (const line of lines) log(`  ${line}`);
  log(`test:repeat: ${failedRuns} of ${opts.times} runs failed. A test that fails in any run is a fault (a race until shown otherwise): fix it before the merge.`);
  return 1;
}

/** One vitest run on the files; its failed tests and whether it passed. */
function runVitest(files, related, cwd) {
  const dir = mkdtempSync(join(tmpdir(), 'test-repeat-'));
  const out = join(dir, 'report.json');
  const args = ['vitest', related ? 'related' : 'run', ...(related ? ['--run'] : []), '--passWithNoTests', '--reporter=dot', '--reporter=json', `--outputFile.json=${out}`, ...files];
  const res = spawnSync('npx', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], shell: WINDOWS, env: withoutGitVariables(process.env) });
  let failed = [];
  let testFiles;
  try {
    const report = JSON.parse(readFileSync(out, 'utf8'));
    failed = failedTests(report);
    testFiles = report.testResults?.length;
  } catch {
    failed = res.status === 0 ? [] : [{ file: '(vitest)', test: `ended with code ${res.status} and no report` }];
  }
  rmSync(dir, { recursive: true, force: true });
  if (res.status !== 0 && failed.length === 0) failed = [{ file: '(vitest)', test: `ended with code ${res.status}` }];
  return { failed, ok: res.status === 0, testFiles };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
