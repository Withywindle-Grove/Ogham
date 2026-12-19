// The lint (npm run lint; docs/testing.md). ESLint with type-aware rules on every file, in groups: each group is its
// own Node process with a 4 GB heap, run one after another, so the lint never needs more than one group's memory.
// One `eslint .` needed about 5 GB by 19 Dec 2026 and ran out of memory on GitHub (docs/09-new/lint-heap.md).
//
// After each group it prints the group's live heap and peak memory (scripts/lint-peak.mjs), and a warning when the live
// heap passes WARN_MB, so growth shows before a group runs out of memory. Then split that group in LINT_GROUPS.
//
// Usage:
//   node scripts/lint.mjs              every file, group by group
//   node scripts/lint.mjs <options>    the same, with ESLint options added to each group (for example --fix)
// To lint a few files, use `npx eslint <files>`; scripts/check-quick.mjs lints changed files group by group (`byGroup`), each under HEAP_MB.
import { spawn } from 'node:child_process';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The heap cap of each group's process, in MB: Node's usual 4 GB, set so every machine stops at the same size. */
export const HEAP_MB = 4096;
/** A group whose live heap passes this many MB is near the cap: the lint warns, and the group should be split. */
export const WARN_MB = 3072;

const APP_TESTS = 'src/app/**/*.test.{ts,tsx}';

/**
 * The groups, in order. Each file ESLint lints falls in exactly one: the first group whose `has` takes it. `args`
 * names the same files for the ESLint command line. The last group is everything the others leave, so a new folder
 * is linted without a change here. Measured on 19 Dec 2026 in a cloud container, each passed with a 3 GB heap, and
 * their live heaps were 1.8 GB (src/app's code), 2.0 GB (src/app's tests), 1.9 GB (src/modules) and 2.4 GB (the rest).
 */
export const LINT_GROUPS = [
  {
    name: "src/app's code",
    args: ['src/app', '--ignore-pattern', APP_TESTS],
    has: (path) => path.startsWith('src/app/') && !/\.test\.tsx?$/.test(path),
  },
  { name: "src/app's tests", args: [APP_TESTS], has: (path) => path.startsWith('src/app/') },
  { name: 'src/modules', args: ['src/modules'], has: (path) => path.startsWith('src/modules/') },
  {
    name: 'the rest',
    args: ['.', '--ignore-pattern', 'src/app/', '--ignore-pattern', 'src/modules/'],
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
  return [`--max-old-space-size=${HEAP_MB}`, '--import', './scripts/lint-peak.mjs', 'node_modules/eslint/bin/eslint.js', ...targets];
}

/** Paths sorted into their groups, in group order, leaving out empty groups: one lint process per group. */
export function byGroup(paths) {
  return LINT_GROUPS.map((group) => ({ group, paths: paths.filter((path) => groupOf(path) === group) })).filter(
    ({ paths: list }) => list.length > 0,
  );
}

/** The live heap and peak memory, in MB, from the line scripts/lint-peak.mjs prints; null when there is none. */
export function readPeak(text) {
  const match = /LINT_PEAK live=(\d+) rss=(\d+)/.exec(text);
  return match ? { live: Number(match[1]), rss: Number(match[2]) } : null;
}

/** The line printed after a group: how it ended, its time and memory, and a warning when its live heap passes WARN_MB. */
export function groupLine(name, ok, secs, peak) {
  const memory = peak ? `, live heap ${peak.live} MB, peak memory ${peak.rss} MB` : ', memory not read';
  const line = `lint: ${name}: ${ok ? 'passed' : 'FAILED'} after ${secs} s${memory} (heap cap ${HEAP_MB} MB)`;
  if (!peak || peak.live <= WARN_MB) return line;
  return `${line}\nlint: WARNING: ${name}'s live heap passed ${WARN_MB} MB, near the cap: split it in LINT_GROUPS (scripts/lint.mjs).`;
}

/**
 * Runs one lint process with its output shown as it comes. Resolves whether it passed and its memory. The memory
 * line is taken out of what is shown, and printed in words by the caller.
 */
export function runGroup(nodeArgs) {
  return new Promise((resolve) => {
    let peak = null;
    const child = spawn(process.execPath, nodeArgs, { stdio: ['ignore', 'inherit', 'pipe'] });
    child.stderr.on('data', (data) => {
      const text = String(data);
      peak = readPeak(text) ?? peak;
      const shown = text.replace(/^LINT_PEAK .*\r?\n?/m, '');
      if (shown) process.stderr.write(shown);
    });
    child.on('error', (error) => {
      process.stderr.write(`${error.message}\n`);
      resolve({ ok: false, peak });
    });
    child.on('close', (code) => resolve({ ok: code === 0, peak }));
  });
}

async function main(options) {
  const failed = [];
  for (const group of LINT_GROUPS) {
    console.log(`lint: ${group.name}`);
    const started = Date.now();
    const { ok, peak } = await runGroup(lintCommand([...group.args, ...options]));
    console.log(groupLine(group.name, ok, Math.round((Date.now() - started) / 1000), peak));
    if (!ok) failed.push(group.name);
  }
  if (failed.length > 0) {
    console.error(`lint: FAILED in ${failed.join(', ')}.`);
    return 1;
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = await main(process.argv.slice(2));
