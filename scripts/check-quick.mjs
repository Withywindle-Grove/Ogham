// The quick check (npm run check:quick): a few minutes' run a builder makes before queueing for the full check.
// In order, stopping at the first failure: the type check; eslint on the files changed against origin/main
// (committed, staged, unstaged and new), group by group under a 4 GB heap as `npm run lint` (scripts/lint.mjs); the changed test files and the test files that import a changed file
// directly, with no time budget (but a changed file that more than 40 test files import directly, such as
// src/testing/fakeDb.ts, gives its importers to the budgeted step instead: about 400 took 28 minutes; retro of
// encounter loop B, finding 5); then the tests that scan the code by a pattern, which import nothing they read, so no
// import finds them (#2232: they alone made 10 of 28 red code checks on GitHub); then `vitest related` on the changed
// source and test files, on one worker and within a time budget (OGHAM_QUICK_TEST_SECS, default 150): a change to a widely used file can pull in hundreds of
// test files, and those are left to the full check. It runs outside the check slot, so it can run while a full check
// holds it (docs/testing.md, "The quick check"; docs/09-decisions-log.md, [process], 27 Nov). It is not the full
// check: commit through the hook. It lists the database tests that import a changed file: it runs none of them,
// so a builder reads their assertions by hand (docs/09-decisions-log.md, [process], 1 Dec). The verdict is its last
// line, so a builder reading the tail sees it (retro of loop 7b, change 1). After the type check, the migration stamp
// order (scripts/migration-stamp-order.mjs; retro of the magic loop, change 4) and the migration writes to realtime
// tables (scripts/migration-realtime-writes.mjs; retro of the player-pack loop, finding 1) and one-argument btrim in
// new migrations (scripts/migration-btrim.mjs; retro of the keep pack gaps loop, finding 1a), private.place_chain in
// them (scripts/migration-place-chain.mjs, #2235) and lists with no fixed order in them
// (scripts/migration-list-order.mjs, #2868); a new table, column or
// function with no change to the hidden-values canary (scripts/migration-canary.mjs, #2230); the frame marks on changed
// mockup pages (scripts/frame-marks.mjs; retro of the look of the app loop, finding 2); the frame ids that the lines
// a change adds to a spec name, each marked on its page (scripts/frame-ids.mjs; retro of Magic 9a, finding 1b); each frame
// on the layout-suite seam line of the spec named after the branch named by a layout spec, a changed spec's gaps
// listed only (scripts/layout-frames.mjs; retro of Magic 9b, finding 4); then the twins a change
// touches on one side only (scripts/twin-check.mjs; retro of fixes loop 2, finding 1a), listed, never failing.
// "Changed" is against OGHAM_QUICK_BASE when it is set; else the remote branch HEAD was cut from, else origin/main
// (scripts/diff-base.mjs, shared with gallery:changed and layout:affected; menu put-away retro, change 9). Against
// origin/main a ticket branch carried every other ticket's files too, and took 15 minutes (retro of the player-pack
// loop, finding 6). The paths go to each command in parts short enough for Windows' command line
// (OGHAM_QUICK_ARG_CHARS characters, default 6000, the fixed arguments counted in).
// With --merge (.githooks/pre-commit, for a merge on a ticket branch in the cloud), lint and the unit tests
// get only the files the merge being made brings, against its first parent, HEAD: the full check on GitHub lints and
// tests every file on that commit before the join. The frame, seam, twin and database-test steps keep the base above,
// since no GitHub run on a ticket branch has them.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configDefaults as vitestDefaults } from 'vitest/config';
import { diffBase } from './diff-base.mjs';
import { byGroup, HEAP_MB } from './lint.mjs';
import { changedSpecTexts, run as frameIds } from './frame-ids.mjs';
import { run as frameMarks } from './frame-marks.mjs';
import { quickRun as layoutFrames, specsFor } from './layout-frames.mjs';
import { run as btrimCalls } from './migration-btrim.mjs';
import { run as canaryRows } from './migration-canary.mjs';
import { run as listOrder } from './migration-list-order.mjs';
import { run as placeChainCalls } from './migration-place-chain.mjs';
import { run as realtimeWrites } from './migration-realtime-writes.mjs';
import { run as stampOrder } from './migration-stamp-order.mjs';
import { run as twinCheck } from './twin-check.mjs';

const LINTED = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const TESTED = /\.(ts|tsx|js|jsx|mjs)$/;
const TESTED_DIRS = /^(src|scripts)\//;
const WINDOWS = process.platform === 'win32';

/** The paths changed against `base`, from the lists git gives (one path per line), each once, sorted. */
export function changedPaths(lists) {
  const all = lists.flatMap((list) => list.split('\n').map((line) => line.trim()).filter(Boolean));
  return [...new Set(all)].sort();
}

/** Which changed paths eslint and `vitest related` each get. Deleted files are left out by `exists`. */
export function pickFiles(paths, exists = existsSync) {
  const present = paths.filter((path) => exists(path));
  return {
    lint: present.filter((path) => LINTED.test(path)),
    related: present.filter((path) => TESTED.test(path) && TESTED_DIRS.test(path)),
  };
}

/** The tests' time budget in seconds: OGHAM_QUICK_TEST_SECS when it is a whole number above 0, else 150. */
export function testBudget(value) {
  const secs = Number(value);
  return Number.isInteger(secs) && secs > 0 ? secs : 150;
}

/** The most characters of paths on one command line: OGHAM_QUICK_ARG_CHARS when a whole number above 0, else 6000. */
export function argChars(value) {
  const chars = Number(value);
  return Number.isInteger(chars) && chars > 0 ? chars : 6000;
}

/**
 * The characters left for paths on a command line that also carries `fixed` arguments: `limit` minus those arguments
 * and the space after each, and at least 1 (chunkPaths then puts one path in each part).
 */
export function pathChars(limit, fixed) {
  return Math.max(limit - fixed.reduce((sum, arg) => sum + arg.length + 1, 0), 1);
}

/** `paths` in parts, in order, each at most `limit` characters with a space after each path (a longer path alone). */
export function chunkPaths(paths, limit) {
  const parts = [];
  let part = [];
  let size = 0;
  for (const path of paths) {
    if (part.length > 0 && size + path.length + 1 > limit) {
      parts.push(part);
      part = [];
      size = 0;
    }
    part.push(path);
    size += path.length + 1;
  }
  if (part.length > 0) parts.push(part);
  return parts;
}

const DB_TESTS = 'supabase/tests';
const CODE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const RELATIVE_IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;
// The unit test files vitest runs (vite.config.ts, test.include).
export const UNIT_TEST = /^(src\/.*\.test\.(ts|tsx)|scripts\/.*\.test\.mjs)$/;

/**
 * The files in `tests` ({ path, text }, paths repo-relative) that import one of the `changed` paths directly, by a
 * relative import. An import may leave out the extension or name another one (.js for .ts). Returns their paths,
 * sorted. Used for the database tests that cover a change, and for the unit tests run first.
 */
export function coveringDbTests(changed, tests) {
  const bare = (path) => path.replace(CODE_EXT, '');
  const wanted = new Set(changed.filter((path) => CODE_EXT.test(path)).map(bare));
  return tests
    .filter(({ path, text }) =>
      [...text.matchAll(RELATIVE_IMPORT)].some((match) => wanted.has(bare(posix.join(posix.dirname(path), match[1])))),
    )
    .map(({ path }) => path)
    .sort();
}

/** Above this many direct test importers, a changed file's importers go to the budgeted step, not the unbudgeted one. */
export const WIDE_IMPORTERS = 40;

/**
 * The changed code files that more than `limit` files in `tests` ({ path, text }) import directly, and those
 * importers: { wide: string[], importers: string[] }, both sorted. A changed file such as fakeDb.ts,
 * imported by about 400 test files, made the unbudgeted step run for 28 minutes (retro of encounter loop B, finding 5).
 */
export function widelyImported(changed, tests, limit = WIDE_IMPORTERS) {
  const wide = [];
  const all = new Set();
  for (const path of changed.filter((p) => CODE_EXT.test(p)).sort()) {
    const importers = coveringDbTests([path], tests);
    if (importers.length > limit) {
      wide.push(path);
      for (const importer of importers) all.add(importer);
    }
  }
  return { wide, importers: [...all].sort() };
}

/**
 * The unit test files to run first, with no budget: each changed test file, and each test file in `tests`
 * ({ path, text }) that imports a changed file directly, unless more than `limit` test files import that changed file
 * (widelyImported: those importers are left to the budgeted step). A changed test file no longer on disk (`git rm`)
 * is left out by `exists`. Returns their paths, sorted.
 */
export function directTests(changed, tests, exists = existsSync, limit = WIDE_IMPORTERS) {
  const own = changed.filter((path) => UNIT_TEST.test(path) && exists(path));
  const { wide } = widelyImported(changed, tests, limit);
  const narrow = changed.filter((path) => !wide.includes(path));
  return [...new Set([...own, ...coveringDbTests(narrow, tests)])].sort();
}

/**
 * How many of the related test files did not run, from the progress the reporter wrote (scripts/check-quick-reporter.mjs):
 * a "total N" line, then one "done <file>" line per file that ended. Returns { notRun, total }, or null when the
 * progress holds no total (the run was stopped before vitest collected its files).
 */
export function notRun(progress) {
  const total = /^total (\d+)$/m.exec(progress ?? '');
  if (!total) return null;
  const done = new Set((progress.match(/^done .+$/gm) ?? []).map((line) => line.slice(5)));
  return { notRun: Math.max(Number(total[1]) - done.size, 0), total: Number(total[1]) };
}

/**
 * The quick check's last line, when nothing failed: `tests` is 'passed' or 'stopped'; `missed` is from notRun();
 * `unstarted` counts the changed files whose part of the related tests never started.
 */
export function verdict({ tests, secs, done, missed = null, budget = 150, unstarted = 0 }) {
  if (tests !== 'stopped') return `check:quick: passed in ${secs} s (${done}). Not the full check: commit through the hook.`;
  const count = missed ? `${missed.notRun} of ${missed.total} related test files did not run` : 'some related test files did not run';
  const more = unstarted > 0 ? `, nor the tests related to ${unstarted} more changed files` : '';
  return `check:quick: passed in part in ${secs} s (${done}): ${count}${more} (the ${budget} s budget ran out). The full check runs them.`;
}

/** A test that reads the code by a pattern: it finds its files itself, so a new one needs no list. */
const SCANS = /\bimport\.meta\.glob\b|\breaddirSync\b|\bglobSync\b|\bls-files\b/;
/** Tests that read a fixed file, or start a script that scans: no pattern in their text says so. */
export const SCANS_BY_NAME = ['src/ui/sheetFit.test.ts', 'scripts/layout-hidden-names.test.mjs'];

/** The unit test files in `tests` ({ path, text }) that scan the code, whatever changed. Returns their paths, sorted. */
export function scanTests(tests) {
  return tests.filter(({ path, text }) => SCANS.test(text) || SCANS_BY_NAME.includes(path)).map(({ path }) => path).sort();
}

/** The code files under `dir` whose repo-relative path matches `keep`, with their text. */
function filesWithText(dir, keep) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true })
    .map((name) => `${dir}/${String(name).split('\\').join('/')}`)
    .filter((path) => keep.test(path) && !path.includes('/node_modules/'))
    .map((path) => ({ path, text: readFileSync(path, 'utf8') }));
}

function gitLines(args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

/** Lint's heap: the full lint's (`HEAP_MB`, scripts/lint.mjs), since eslint on many files outgrows node's default (#1417 item 3, #1423). */
export const LINT_HEAP = `--max-old-space-size=${HEAP_MB}`;

/** The env the quick check's eslint runs in: the given env with `LINT_HEAP` added to its NODE_OPTIONS, which npx hands on to eslint's node. */
export function lintEnv(env) {
  return { ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ?? ''} ${LINT_HEAP}`.trim() };
}

function step(name, command, args, env = {}) {
  console.log(`\ncheck:quick: ${name}`);
  return spawnSync(command, args, { stdio: 'inherit', shell: WINDOWS, env: { ...process.env, ...env } }).status === 0;
}

/** Runs a command for at most `secs`; resolves 'passed', 'failed' or 'stopped' (the budget ran out). */
function timedStep(name, command, args, secs) {
  console.log(`\ncheck:quick: ${name} (at most ${secs} s)`);
  return new Promise((resolve) => {
    // Its own process group, so a stop ends the test workers too, not only npx.
    const child = spawn(command, args, { stdio: 'inherit', shell: WINDOWS, detached: !WINDOWS });
    let stopped = false;
    const stop = () => {
      if (WINDOWS) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
      else process.kill(-child.pid, 'SIGTERM');
    };
    const timer = setTimeout(() => {
      stopped = true;
      stop();
    }, secs * 1000);
    // Ctrl+C reaches only this process now: pass it on to the tests' group.
    const interrupt = () => {
      stop();
      process.exit(130);
    };
    process.once('SIGINT', interrupt);
    child.on('exit', (code) => {
      clearTimeout(timer);
      process.off('SIGINT', interrupt);
      resolve(stopped ? 'stopped' : code === 0 ? 'passed' : 'failed');
    });
  });
}

async function main({ merge = false } = {}) {
  const started = Date.now();
  const base = process.env.OGHAM_QUICK_BASE ?? diffBase();
  console.log(`check:quick: the files changed against ${base}`);
  const uncommitted = [
    gitLines(['diff', '--name-only', '--diff-filter=d', '--cached']),
    gitLines(['diff', '--name-only', '--diff-filter=d']),
    gitLines(['ls-files', '--others', '--exclude-standard']),
  ];
  const paths = changedPaths([gitLines(['diff', '--name-only', '--diff-filter=d', `${base}...HEAD`]), ...uncommitted]);
  // The paths lint and the unit tests read; every other step reads `paths`.
  const codePaths = merge ? changedPaths(uncommitted) : paths;
  if (merge) console.log(`check:quick: a merge: lint and the unit tests read the ${codePaths.length} files it brings, the other steps all ${paths.length}`);
  const { lint, related } = pickFiles(codePaths);
  const secs = () => Math.round((Date.now() - started) / 1000);
  const fail = (name) => {
    console.log(`\ncheck:quick: FAILED at ${name} after ${secs()} s. Fix what it names above, then run it again.`);
    process.exit(1);
  };

  if (!step('type check (npm run typecheck)', 'npm', ['run', 'typecheck'])) fail('the type check');
  console.log('\ncheck:quick: migration stamp order (scripts/migration-stamp-order.mjs)');
  if (stampOrder() !== 0) fail('the migration stamp order');
  console.log('\ncheck:quick: migration writes to realtime tables (scripts/migration-realtime-writes.mjs)');
  if (realtimeWrites() !== 0) fail('the migration writes to realtime tables');
  console.log('\ncheck:quick: one-argument btrim in new migrations (scripts/migration-btrim.mjs)');
  if (btrimCalls() !== 0) fail('one-argument btrim in a new migration');
  console.log('\ncheck:quick: private.place_chain in new migrations (scripts/migration-place-chain.mjs)');
  if (placeChainCalls() !== 0) fail('private.place_chain in a new migration');
  console.log('\ncheck:quick: lists with no fixed order in new migrations (scripts/migration-list-order.mjs)');
  if (listOrder() !== 0) fail('a list with no fixed order in a new migration');
  console.log('\ncheck:quick: new tables, columns and functions have a hidden-values row (scripts/migration-canary.mjs)');
  if (canaryRows(paths, { base }) !== 0) fail('a new migration with no hidden-values row');
  console.log('\ncheck:quick: frame marks on changed mockup pages (scripts/frame-marks.mjs)');
  if (frameMarks(paths) !== 0) fail('the mockup frame marks');
  console.log('\ncheck:quick: frame ids the changed specs name are marked on their pages (scripts/frame-ids.mjs)');
  if (frameIds(changedSpecTexts(gitLines(['merge-base', 'HEAD', base]).trim() || base, paths)) !== 0) fail('the frame ids in changed specs');
  console.log('\ncheck:quick: each frame on a layout-suite seam line has a layout check (scripts/layout-frames.mjs)');
  const branch = gitLines(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  const seamSpecs = specsFor(paths, branch).map((path) => ({ label: path, text: readFileSync(path, 'utf8') }));
  if (layoutFrames(seamSpecs, `docs/specs/${branch}.md`) !== 0) fail('the layout seam frames of the branch\'s own spec');
  console.log('\ncheck:quick: twins changed on one side only (scripts/twin-check.mjs; lists, never fails)');
  twinCheck([], { base: gitLines(['merge-base', 'HEAD', base]).trim() || base });
  const limit = argChars(process.env.OGHAM_QUICK_ARG_CHARS);
  const inParts = (name, list, chars) => {
    const parts = chunkPaths(list, chars);
    return parts.map((part, index) => ({ part, name: parts.length > 1 ? `${name}, part ${index + 1} of ${parts.length}` : name }));
  };
  if (lint.length === 0) console.log('\ncheck:quick: lint: no changed file to lint');
  // Group by group, each in its own process under the lint's 4 GB heap, as `npm run lint` does (scripts/lint.mjs).
  const lintArgs = ['eslint', '--no-warn-ignored'];
  for (const { group, paths: groupPaths } of byGroup(lint)) {
    const title = `lint (${groupPaths.length} of ${lint.length} changed files: ${group.name})`;
    for (const { part, name } of inParts(title, groupPaths, pathChars(limit, lintArgs))) {
      if (!step(name, 'npx', [...lintArgs, ...part], lintEnv(process.env))) fail('lint');
    }
  }
  const unitTests = [...filesWithText('src', UNIT_TEST), ...filesWithText('scripts', UNIT_TEST)];
  const direct = directTests(codePaths, unitTests);
  const { wide, importers } = widelyImported(codePaths, unitTests);
  // Only those not already run above are left to the budgeted step (review of #922: the count took them all).
  const deferred = importers.filter((path) => !direct.includes(path)).length;
  for (const path of wide) console.log(`\ncheck:quick: ${path} has more than ${WIDE_IMPORTERS} direct test importers: they go to the budgeted step`);
  const directArgs = ['vitest', 'run', '--maxWorkers=1'];
  const directName = `tests that import a changed file, or changed (${direct.length} files, no time limit)`;
  for (const { part, name } of inParts(directName, direct, pathChars(limit, directArgs))) {
    if (!step(name, 'npx', [...directArgs, ...part])) fail('the tests that import a changed file');
  }
  const scans = scanTests(unitTests).filter((path) => !direct.includes(path));
  for (const { part, name } of inParts(`tests that scan the code (${scans.length} files, no time limit)`, scans, pathChars(limit, directArgs))) {
    if (!step(name, 'npx', [...directArgs, ...part])) fail('the tests that scan the code');
  }
  let tests = 'passed';
  let missed = null;
  let unstarted = 0;
  const budget = testBudget(process.env.OGHAM_QUICK_TEST_SECS);
  if (related.length === 0) console.log('\ncheck:quick: tests: no changed source or test file');
  else {
    const scratch = mkdtempSync(join(tmpdir(), 'check-quick-'));
    // The config's reporters (the short one in an agent session, and the slow-test one), with ours added. A reporter
    // named on the command line replaces them all, so each is named again; relative, as the config names its own, so a
    // folder with a space in its path does not split the argument under Windows' shell.
    const reporters = [...vitestDefaults.reporters, './scripts/slow-tests.mjs', './scripts/check-quick-reporter.mjs'];
    // The tests already run are left out, as many as fill half a command line; the rest of them run again.
    const excluded = [...direct, ...scans].map((path) => `**/${path}`);
    const [fits = []] = chunkPaths(excluded, limit / 2);
    const skip = fits.flatMap((pattern) => ['--exclude', pattern]);
    const fixed = ['vitest', 'related', '--run', '--maxWorkers=1', '--passWithNoTests', ...reporters.map((r) => `--reporter=${r}`), ...skip];
    const parts = inParts(`the other tests related to ${related.length} changed files`, related, pathChars(limit, fixed));
    const testsStarted = Date.now();
    for (const [index, { part, name }] of parts.entries()) {
      const left = budget - Math.floor((Date.now() - testsStarted) / 1000);
      if (left <= 0) {
        tests = 'stopped';
        unstarted = parts.slice(index).reduce((sum, rest) => sum + rest.part.length, 0);
        break;
      }
      const progress = join(scratch, `progress-${index}.txt`);
      process.env.OGHAM_QUICK_PROGRESS = progress;
      tests = await timedStep(name, 'npx', [...fixed, ...part], left);
      if (tests === 'stopped') {
        missed = notRun(existsSync(progress) ? readFileSync(progress, 'utf8') : '');
        unstarted = parts.slice(index + 1).reduce((sum, rest) => sum + rest.part.length, 0);
      }
      if (tests !== 'passed') break;
    }
    rmSync(scratch, { recursive: true, force: true });
    if (tests === 'failed') fail('the related tests');
  }
  const covering = coveringDbTests(paths, filesWithText(DB_TESTS, CODE_EXT));
  if (covering.length > 0) {
    console.log('\nDatabase tests that cover your change (CI runs them; read their assertions):');
    for (const path of covering) console.log(`  ${path}`);
  }
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const wideWords = deferred > 0 ? `, ${plural(deferred, 'test file')} of ${plural(wide.length, 'widely imported file')} left to the budgeted step` : '';
  const done = `types, lint on ${lint.length} files, ${direct.length} test files that import a changed file${wideWords}, ${scans.length} that scan the code, tests related to ${related.length} files`;
  console.log(`\n${verdict({ tests, secs: secs(), done, missed, budget, unstarted })}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main({ merge: process.argv.includes('--merge') });
