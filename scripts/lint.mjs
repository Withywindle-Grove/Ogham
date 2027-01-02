// The lint (npm run lint; docs/testing.md). ESLint with type-aware rules on every file, in groups: each group is its
// own Node process with a 4 GB heap, run one after another, so the lint never needs more than one group's memory.
// One `eslint .` needed about 5 GB by 19 Dec 2026 and ran out of memory on GitHub (docs/09-new/lint-heap.md).
//
// After each group it prints the group's live heap and peak memory (scripts/lint-peak.mjs), and a warning when the live
// heap passes WARN_MB, so growth shows before a group runs out of memory. Then split that group in LINT_GROUPS.
//
// Usage (from any folder; each group runs at the top of the repository):
//   node scripts/lint.mjs              every file, group by group
//   node scripts/lint.mjs <options>    the same, with ESLint options added to each group (for example --fix, or
//                                      --prune-suppressions after fixing a known case: docs/testing.md). An option's
//                                      value goes after `=` (--suppress-rule=<rule>): a word on its own is taken for
//                                      a path and refused. An output file (--output-file=…) would hold only the last
//                                      group's results.
// It takes no paths: to lint a few files, use `npx eslint <files>`. scripts/check-quick.mjs lints changed files group by
// group (`byGroup`), each under HEAP_MB.
import { spawn } from 'node:child_process';
import { join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The top of the repository: each group runs there, where ESLint finds its config and suppressions file. */
const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The heap cap of each group's process, in MB: Node's usual 4 GB, set so every machine stops at the same size. */
export const HEAP_MB = 4096;
/** A group whose live heap passes this many MB is near the cap: the lint warns, and the group should be split. */
export const WARN_MB = 3072;

const APP_TESTS = 'src/app/**/*.test.{ts,tsx}';
/** The one file with a lint run of its own: the React rules take over 1 GB to read its 4,000 lines. */
const LARGEST_SCREEN = 'src/app/SceneTime.tsx';

/**
 * The groups, in order. Each file ESLint lints falls in exactly one: the first group whose `has` takes it. `args`
 * names the same files for the ESLint command line. The last group is everything the others leave, so a new folder
 * is linted without a change here. Measured on 19 Dec 2026 in a cloud container (live heap from
 * scripts/lint-peak.mjs, under the 4 GB cap): src/app's code 2.7 GB, src/app's tests 1.9 GB, src/modules 2.0 GB, the
 * test folders 2.1 GB, the rest 1.8 GB. With the test folders still in the rest, the rest
 * read 3.1 GB once by an older, rougher measure, and the warning fired; so the test folders became a group.
 * On 2 Jan 2027 src/app's code needed 3.7 GB and ran out of memory on GitHub. Apart, SceneTime.tsx takes 3.3 GB and
 * the other files 2.6 GB. SceneTime.tsx still warns: only a smaller file brings it down. When it is split, this group
 * goes.
 */
export const LINT_GROUPS = [
  { name: "src/app's largest screen", args: [LARGEST_SCREEN], has: (path) => path === LARGEST_SCREEN },
  {
    name: "src/app's code",
    args: ['src/app', '--ignore-pattern', APP_TESTS, '--ignore-pattern', LARGEST_SCREEN],
    has: (path) => path.startsWith('src/app/') && !/\.test\.tsx?$/.test(path),
  },
  { name: "src/app's tests", args: [APP_TESTS], has: (path) => path.startsWith('src/app/') },
  { name: 'src/modules', args: ['src/modules'], has: (path) => path.startsWith('src/modules/') },
  {
    name: 'the test folders',
    args: ['tests', 'supabase/tests'],
    has: (path) => path.startsWith('tests/') || path.startsWith('supabase/tests/'),
  },
  {
    name: 'the rest',
    args: ['.', ...['src/app/', 'src/modules/', 'tests/', 'supabase/tests/'].flatMap((folder) => ['--ignore-pattern', folder])],
    has: () => true,
  },
];

/** The group a repository path (either slash) falls in. */
export function groupOf(path) {
  const forward = posix.normalize(path.replaceAll('\\', '/')).replace(/^\.\//, '');
  return LINT_GROUPS.find((group) => group.has(forward));
}

/** The Node arguments that lint `targets` (ESLint arguments) in one process under HEAP_MB, its memory printed at its end. */
export function lintCommand(targets) {
  // --import takes a URL: a bare Windows path (C:\…) is refused.
  const peak = pathToFileURL(join(ROOT, 'scripts', 'lint-peak.mjs')).href;
  return [`--max-old-space-size=${HEAP_MB}`, '--import', peak, join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js'), ...targets];
}

/** The options the lint takes: ESLint options only. A path would be linted once per group, on top of every file. */
export function badOptions(options) {
  return options.filter((option) => !option.startsWith('-'));
}

/** Paths sorted into their groups, in group order, leaving out empty groups: one lint process per group. */
export function byGroup(paths) {
  return LINT_GROUPS.map((group) => ({ group, paths: paths.filter((path) => groupOf(path) === group) })).filter(
    ({ paths: list }) => list.length > 0,
  );
}

/** The live heap and peak memory, in MB, from the line scripts/lint-peak.mjs prints; null when there is none. */
export function readPeak(text) {
  const match = /^LINT_PEAK live=(\d+) rss=(\d+)/m.exec(text);
  return match ? { live: Number(match[1]), rss: Number(match[2]) } : null;
}

/**
 * The line printed after a group: how it ended, its time and memory, and a warning when its live heap passes WARN_MB.
 * The type check prints the same line under its own `tool` name and group `list` (scripts/typecheck.mjs).
 */
export function groupLine(name, ok, secs, peak, { tool = 'lint', list = 'LINT_GROUPS (scripts/lint.mjs)' } = {}) {
  const memory = peak ? `, live heap ${peak.live} MB, peak memory ${peak.rss} MB` : ', memory not read';
  const line = `${tool}: ${name}: ${ok ? 'passed' : 'FAILED'} after ${secs} s${memory} (heap cap ${HEAP_MB} MB)`;
  if (!peak || peak.live <= WARN_MB) return line;
  return `${line}\n${tool}: WARNING: ${name}'s live heap passed ${WARN_MB} MB, near the cap: split it in ${list}.`;
}

/**
 * Runs one Node process at the top of the repository, its standard output shown as it comes and its errors passed to
 * `write` line by line. Resolves whether it passed and its memory. The memory line is kept out of what is written: the
 * caller prints it in words. A line may arrive in pieces, so the unfinished end waits for the rest.
 */
export function runGroup(nodeArgs, write = (text) => process.stderr.write(text)) {
  return new Promise((resolve) => {
    let peak = null;
    let pending = '';
    const pass = (line) => {
      const read = readPeak(line);
      if (read) peak = read;
      else write(line);
    };
    const child = spawn(process.execPath, nodeArgs, { cwd: ROOT, stdio: ['ignore', 'inherit', 'pipe'] });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (text) => {
      const lines = (pending + text).split(/(?<=\n)/);
      pending = lines.at(-1)?.endsWith('\n') ? '' : (lines.pop() ?? '');
      for (const line of lines) pass(line);
    });
    child.on('error', (error) => {
      write(`${error.message}\n`);
      resolve({ ok: false, peak });
    });
    child.on('close', (code) => {
      if (pending) pass(pending);
      resolve({ ok: code === 0, peak });
    });
  });
}

async function main(options) {
  const bad = badOptions(options);
  if (bad.length > 0) {
    console.error(
      `lint: takes no paths (${bad.join(' ')}); give an option's value after = (--suppress-rule=<rule>), and lint a few files with npx eslint <files>.`,
    );
    return 1;
  }
  const failed = [];
  const warnings = [];
  for (const group of LINT_GROUPS) {
    console.log(`lint: ${group.name}`);
    const started = Date.now();
    const { ok, peak } = await runGroup(lintCommand([...group.args, ...options]));
    const line = groupLine(group.name, ok, Math.round((Date.now() - started) / 1000), peak);
    console.log(line);
    warnings.push(...line.split('\n').filter((text) => text.startsWith('lint: WARNING')));
    if (!ok) failed.push(group.name);
  }
  // Again at the end, where a reader of the output looks (scripts/check.mjs also repeats them below its last part).
  for (const warning of warnings) console.log(warning);
  if (failed.length > 0) {
    console.error(`lint: FAILED in ${failed.join(', ')}.`);
    return 1;
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = await main(process.argv.slice(2));
