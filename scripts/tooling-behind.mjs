// Which tooling commits `main` has that this branch lacks (retro of setting in play, finding 2b). The loop's
// integration branch was cut from `main` 8 minutes before the kindred retro fixes merged, and "merge main in only on
// a conflict" kept them out for the whole build: no ticket merge ran the merge hook, and a builder repeated a fault
// the new builder line forbids. A change to the hooks, the agents' files, the scripts or the CI workflows reaches a
// loop only when `main` is merged into its branch, so the driver runs this before each ticket thread, and a builder
// runs it first.
//
// Usage: npm run tooling:behind [-- <ref>]   (ref: default origin/main, fetched first)
// Prints each commit of <ref> that touches one of TOOLING and that HEAD does not hold, one per line, and exits 1;
// with none, one line and exit 0. A builder that sees a list stops and reports it: merging `main` into an
// integration branch is the driver's (.claude/agents/driver.md, Merging `main` into a spec's branch).
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';

/** The folders whose changes steer how a loop is built and checked. */
export const TOOLING = ['.claude/', '.githooks/', '.github/', 'scripts/'];

function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** The commits of `ref` that touch TOOLING and HEAD lacks, newest first: "<short sha> <subject>". */
export function toolingBehind(ref, cwd = process.cwd()) {
  const out = git(['log', '--no-merges', '--format=%h %s', `HEAD..${ref}`, '--', ...TOOLING], cwd);
  return out.split('\n').filter((line) => line.length > 0);
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log } = {}) {
  const ref = argv[0] ?? 'origin/main';
  if (argv[0] === undefined) {
    try {
      git(['fetch', '-q', 'origin', 'main'], cwd);
    } catch {
      log('tooling:behind: could not fetch origin main; comparing with the copy already here.');
    }
  }
  const behind = toolingBehind(ref, cwd);
  if (behind.length === 0) {
    log(`This branch holds every change ${ref} made to ${TOOLING.join(', ')}.`);
    return 0;
  }
  log(`${ref} has ${behind.length} change(s) to ${TOOLING.join(', ')} that this branch lacks. Merge ${ref} in before the next ticket (a builder stops and reports this):`);
  for (const line of behind) log(`  ${line}`);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
