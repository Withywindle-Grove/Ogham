// Migrations on a remote branch that main lacks (retro of loop 7, specs B and C). A spec whose migration waits on an
// older one still on another branch (on the test project, not on main) waits for that one to reach main first; this
// list lets the driver plan the push order before sitting B.
//
// Usage: git fetch origin, then npm run migrations:pending [-- --before <timestamp or migration file name>]
// It fetches nothing itself: it reads the remote branches as the last fetch left them (refs/remotes/origin).
// Prints one line per migration file and branch, oldest first: "<file>  <branch>".
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';

export const MIGRATIONS = 'supabase/migrations/';

export function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** The leading digits of a migration file name or a timestamp ("20261203100000_x.sql" gives "20261203100000"). */
export function timestampOf(name) {
  const match = /^(\d+)/.exec(name.replace(/^.*\//, ''));
  return match ? match[1] : '';
}

/** Compares two timestamps as numbers, so a shorter one sorts first. */
export function compareTimestamps(a, b) {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

/** The migration file names one ref holds. */
export function migrationsOn(ref, cwd) {
  const out = git(['ls-tree', '--name-only', ref, MIGRATIONS], cwd);
  return out
    .split('\n')
    .filter((line) => line.endsWith('.sql'))
    .map((line) => line.slice(MIGRATIONS.length));
}

/** The remote branches as the last fetch left them (refs/remotes/origin/*, origin/HEAD left out), as full ref names. */
export function remoteBranches(cwd) {
  return git(['for-each-ref', '--format=%(refname)', 'refs/remotes/origin'], cwd)
    .split('\n')
    .filter(Boolean)
    .filter((ref) => ref !== 'refs/remotes/origin/HEAD');
}

/**
 * The migrations each remote branch has and origin/main lacks, as { file, timestamp, branch } entries sorted by
 * timestamp, then file, then branch. With `before`, only those whose timestamp is older than it.
 */
export function pendingMigrations({ cwd = process.cwd(), before } = {}) {
  const refs = remoteBranches(cwd).filter((ref) => ref !== 'refs/remotes/origin/main');
  const onMain = new Set(migrationsOn('refs/remotes/origin/main', cwd));
  const limit = before === undefined ? undefined : timestampOf(before);
  const pending = [];
  for (const ref of refs) {
    const branch = ref.slice('refs/remotes/origin/'.length);
    for (const file of migrationsOn(ref, cwd)) {
      if (onMain.has(file)) continue;
      const timestamp = timestampOf(file);
      if (limit !== undefined && compareTimestamps(timestamp, limit) >= 0) continue;
      pending.push({ file, timestamp, branch });
    }
  }
  return pending.sort(
    (a, b) =>
      compareTimestamps(a.timestamp, b.timestamp) ||
      (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) ||
      (a.branch < b.branch ? -1 : a.branch > b.branch ? 1 : 0),
  );
}

/** Reads the arguments: an optional --before <value>. Returns { before } or { error }. */
export function parseArgs(argv) {
  if (argv.length === 0) return {};
  if (argv[0] === '--before' && argv.length === 2 && timestampOf(argv[1])) return { before: argv[1] };
  return { error: 'Usage: npm run migrations:pending [-- --before <timestamp or migration file name>]' };
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
  const args = parseArgs(argv);
  if (args.error) {
    error(args.error);
    return 2;
  }
  const pending = pendingMigrations({ cwd, before: args.before });
  if (pending.length === 0) {
    log('No migration on a remote branch that origin/main lacks' + (args.before ? ` before ${timestampOf(args.before)}.` : '.'));
    return 0;
  }
  for (const { file, branch } of pending) log(`${file}  ${branch}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
