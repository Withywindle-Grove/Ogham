// Which tooling commits `main` has that this branch lacks (retro of setting in play, finding 2b). The loop's
// integration branch was cut from `main` 8 minutes before the kindred retro fixes merged, and "merge main in only on
// a conflict" kept them out for the whole build: no ticket merge ran the merge hook, and a builder repeated a fault
// the new builder line forbids. A change to the hooks, the agents' files, the scripts or the CI workflows reaches a
// loop only when `main` is merged into its branch, so the driver runs this before each ticket thread, and a builder
// runs it first.
//
// Usage: npm run tooling:behind [-- <ref>]   (ref: default origin/main, fetched first)
// Prints each commit of <ref> that touches one of TOOLING and that HEAD does not hold, one per line, and exits 1;
// with none, one line and exit 0. When it could not tell (the fetch failed, or the ref is not there), one line and
// exit 2: an old copy of origin/main would say "nothing missing" wrongly. A builder that sees a list or exit 2 stops
// and reports it: merging `main` into an integration branch is the driver's (.claude/agents/driver.md, Merging `main`
// into a spec's branch).
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** The folders whose changes steer how a loop is built and checked. */
export const TOOLING = ['.claude/', '.githooks/', '.github/', 'scripts/'];

/**
 * The variables that point git at a repository, as `.githooks/pre-commit` unsets them: inside a hook they would aim
 * this command at the hook's repository. The rest (a certificate, a proxy, credentials) stay, so the fetch works.
 */
const REPOSITORY_VARIABLES = ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GIT_PREFIX', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_ALTERNATE_OBJECT_DIRECTORIES'];

function git(args, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !REPOSITORY_VARIABLES.includes(name)));
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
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
      log('tooling:behind: not checked. Could not fetch origin main, and the copy here may be old.');
      return 2;
    }
  }
  let behind;
  try {
    behind = toolingBehind(ref, cwd);
  } catch {
    log(`tooling:behind: not checked. Git could not compare this branch with ${ref}.`);
    return 2;
  }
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
