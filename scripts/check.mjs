// The full check (npm run check; docs/testing.md). It runs in two steps, to save time without dropping anything:
//   1. side by side: types, lint, build, the Python tools' tests, the docs check, the function-lineage check, the
//      migration stamp order, and in new migrations the writes to realtime tables, one-argument btrim,
//      private.place_chain and lists with no fixed order;
//   2. on their own: the unit tests, then the slow-test report. The tests never share the machine with step 1: on a
//      busy machine the long screen tests run out of time.
// Every part of step 1 finishes even when one fails, so one run names every fault; a failure there skips the tests.
// Each part's output is printed whole when it ends. The last line names what failed.
//
// Usage:
//   node scripts/check.mjs            both steps
//   node scripts/check.mjs --static   step 1 only (GitHub splits the tests over machines of their own, check.yml)
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/**
 * Step 1. The build part is `npm run build` without its type check, which the types part already does. Lint keeps to
 * one thread: each more (eslint --concurrency) takes about 2.7 GB, and the PC's seats share its memory. One `eslint .`
 * outgrew Node's usual 4 GB heap (19 Dec 2026), so `npm run lint` (scripts/lint.mjs) lints in groups, one process at a
 * time, each under 4 GB, and prints each group's memory. The type check does the same (scripts/typecheck.mjs).
 */
export const STATIC_PARTS = [
  { name: 'types', command: 'npm run typecheck' },
  { name: 'lint', command: 'npm run lint' },
  { name: 'build', command: 'npx vite build' },
  { name: 'Python tests', command: 'npm run test:python' },
  { name: 'docs check', command: 'npm run docs:check' },
  { name: 'function lineage', command: 'node scripts/check-function-lineage.mjs' },
  { name: 'migration stamp order', command: 'node scripts/migration-stamp-order.mjs' },
  { name: 'migration realtime writes', command: 'node scripts/migration-realtime-writes.mjs' },
  { name: 'migration btrim', command: 'node scripts/migration-btrim.mjs' },
  { name: 'migration place chain', command: 'node scripts/migration-place-chain.mjs' },
  { name: 'migration list order', command: 'node scripts/migration-list-order.mjs' },
];

const seconds = (since) => Math.round((Date.now() - since) / 1000);

/**
 * Runs every part at once, prints each one's output as it ends, and resolves the names of those that failed. Lines
 * that start `lint: WARNING` or `types: WARNING` (a group near its heap cap) are also added to `warnings`, for the check
 * to repeat by its last line.
 */
export async function runTogether(parts, print = (text) => process.stdout.write(text), warnings = []) {
  const results = await Promise.all(
    parts.map(
      ({ name, command }) =>
        new Promise((resolve) => {
          const started = Date.now();
          const output = [];
          let ended = false;
          const end = (ok, why) => {
            if (ended) return;
            ended = true;
            const text = Buffer.concat(output).toString();
            warnings.push(...text.split(/\r?\n/).filter((line) => /^(lint|types): WARNING/.test(line)));
            print(`\n== ${name}: ${ok ? 'passed' : `FAILED (${why})`} after ${seconds(started)} s\n${text}`);
            resolve(ok ? null : name);
          };
          const child = spawn(command, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
          child.stdout.on('data', (data) => output.push(data));
          child.stderr.on('data', (data) => output.push(data));
          child.on('error', (error) => end(false, error.message));
          // A part stopped by a signal has no exit code: that is a failure too.
          child.on('close', (code, signal) => end(code === 0, signal ?? `exit code ${code}`));
        }),
    ),
  );
  return results.filter(Boolean);
}

/** Runs one command with its output shown as it comes; resolves true when it passed. */
function runAlone(command) {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: 'inherit' });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
  });
}

async function main(args) {
  const started = Date.now();
  const warnings = [];
  // A lint or type check group near its heap cap, repeated by the last line so it is read on a passing check too (lint prints it
  // twice).
  const repeatWarnings = () => {
    for (const warning of new Set(warnings)) console.log(`\n${warning}`);
  };
  const fail = (names) => {
    repeatWarnings();
    console.error(`\ncheck: FAILED after ${seconds(started)} s: ${names}.`);
    return 1;
  };
  const unknown = args.filter((arg) => arg !== '--static');
  if (unknown.length > 0) return fail(`unknown option ${unknown.join(' ')}`);
  const staticOnly = args.includes('--static');

  const failed = await runTogether(STATIC_PARTS, undefined, warnings);
  if (failed.length > 0) return fail(`${failed.join(', ')}${staticOnly ? '' : ' (the unit tests were not run)'}`);
  if (!staticOnly) {
    if (!(await runAlone('npm test'))) return fail('unit tests');
    await runAlone('node scripts/slow-tests.mjs');
  }
  repeatWarnings();
  console.log(`\ncheck: passed after ${seconds(started)} s.`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = await main(process.argv.slice(2));
