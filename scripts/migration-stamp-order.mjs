// Migration stamp order (retro of the magic loop, #670, change 4). A migration new to this branch must carry a stamp
// newer than every migration on any remote branch (refs/remotes/origin/*, origin/main included, as the last fetch
// left them): one older than a migration another branch has already pushed (and maybe applied to the test project)
// would run out of order there, and the push to the test project refuses it.
// "New" is a file on disk in supabase/migrations/ that no remote branch has yet. Once pushed it may be applied to the
// test project and is never renamed (CLAUDE.md, Database changes), so a pushed file is not checked again.
// Part of `npm run check` (the commit hook) and `npm run check:quick` (docs/testing.md). It fetches nothing itself.
// A migration named in migration-applied-exceptions.mjs is let through (Francis's ruling, once).
// Without origin/main (a fresh CI checkout of a pull request) it has nothing to compare with and passes with a note.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { APPLIED_EXCEPTIONS, isExcepted } from './migration-applied-exceptions.mjs';
import { compareTimestamps, git, MIGRATIONS, migrationsOn, remoteBranches, timestampOf } from './migrations-pending.mjs';

const MAIN = 'refs/remotes/origin/main';

/** Whether the ref exists in the repository at cwd. */
function hasRef(ref, cwd) {
  try {
    git(['rev-parse', '--verify', '--quiet', ref], cwd);
    return true;
  } catch {
    return false;
  }
}

/**
 * The problems, one plain line each (empty when every new migration is newer than every remote one). Returns null
 * when there is no origin/main to compare with.
 */
function stampProblems({ cwd = process.cwd(), exceptions = APPLIED_EXCEPTIONS } = {}) {
  if (!hasRef(MAIN, cwd)) return null;
  const folder = join(cwd, MIGRATIONS);
  const onDisk = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.sql')) : [];
  const remote = new Map(); // file -> the first branch that has it
  for (const ref of remoteBranches(cwd)) {
    const branch = ref.slice('refs/remotes/'.length);
    for (const file of migrationsOn(ref, cwd)) if (!remote.has(file)) remote.set(file, branch);
  }
  let newest = null;
  for (const [file, branch] of remote) {
    const stamp = timestampOf(file);
    if (!newest || compareTimestamps(stamp, newest.stamp) > 0) newest = { file, stamp, branch };
  }
  if (!newest) return [];
  return onDisk
    .filter((file) => !remote.has(file) && !isExcepted(file, exceptions))
    .sort()
    .filter((file) => compareTimestamps(timestampOf(file), newest.stamp) <= 0)
    .map(
      (file) =>
        `${MIGRATIONS}${file}: its stamp ${timestampOf(file)} is not newer than ${newest.stamp} (${newest.file} on ${newest.branch}). ` +
        `Give it a stamp newer than ${newest.stamp} before you push it.`,
    );
}

/** Runs the check; returns the exit code. */
export function run({ cwd = process.cwd(), log = console.log, error = console.error, exceptions } = {}) {
  const problems = stampProblems({ cwd, exceptions });
  if (problems === null) {
    log('Migration stamp order: no origin/main here (run git fetch origin), so nothing to compare with.');
    return 0;
  }
  for (const problem of problems) error(problem);
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run();
}
