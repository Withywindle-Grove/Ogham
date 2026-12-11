// Migrations on a remote branch that main lacks (retro of loop 7, specs B and C). A spec whose migration waits on an
// older one still on another branch (on the test project, not on main) waits for that one to reach main first; this
// list lets the driver plan the push order before sitting B.
//
// Usage: git fetch origin, then npm run migrations:pending [-- --before <timestamp or migration file name>]
// It fetches nothing itself: it reads the remote branches as the last fetch left them (refs/remotes/origin).
// Prints one line per migration file and branch, oldest first: "<file>  <branch>". Then the overlap report (retro of
// the performance loop, finding 4a): a pending migration stamped older than main's newest is applied out of order by
// `db:push -- --include-all`; for each, every function, table, view or trigger it creates, replaces or alters that a
// later-stamped migration on main also touches. An empty report means the out-of-order push changes no later work.
//
// npm run migrations:clash [-- <branch> ...] (retro of the takeover, 11 Dec 2026, finding 2): the overlap report
// above compares with main only, so two pending branches that each replace the same function passed every check
// (speed batch and keep pack gaps both changed the read path of public.campaign_library). This compares pending
// branches with each other: each pair of pending migrations, on different branches, that both touch one object
// (objectsTouched), or where one redefines a function the other calls, and that no single branch holds together
// (no branch "includes the other"). With no branch named it reads every remote branch, less each one whose pending
// files another branch also holds (a ticket branch already merged into its integration branch). Exit 0: no clash;
// exit 1: a clash is listed; exit 2: a bad argument or an unknown branch.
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

/** The SQL of one migration file on one ref. */
export function sqlOn(ref, file, cwd) {
  return git(['show', `${ref}:${MIGRATIONS}${file}`], cwd);
}

/**
 * The objects a migration's SQL creates, replaces, alters or drops, as lower-case names with their schema ("public."
 * when none is written): functions, tables and views; triggers and policies keyed by their table ("trigger log_change
 * on public.places"); and the grants on an object ("grants on public.places"), from grant and revoke. Comments are
 * dropped first. Not read: indexes, types, sequences, materialized views, and anything built in a DO block or by
 * dynamic SQL.
 */
export function objectsTouched(sql) {
  const text = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = new Set();
  const qualify = (raw) => {
    const name = raw.replace(/"/g, '').toLowerCase();
    return name.includes('.') ? name : `public.${name}`;
  };
  const add = (kind, raw) => names.add(`${kind} ${qualify(raw)}`);
  const create = /\bcreate\s+(?:or\s+replace\s+)?(function|view|table)\s+(?:if\s+not\s+exists\s+)?([\w."]+)/gi;
  for (const m of text.matchAll(create)) add(m[1].toLowerCase(), m[2]);
  const alter = /\balter\s+(function|view|table)\s+(?:if\s+exists\s+)?(?:only\s+)?([\w."]+)/gi;
  for (const m of text.matchAll(alter)) add(m[1].toLowerCase(), m[2]);
  const drop = /\bdrop\s+(function|view|table)\s+(?:if\s+exists\s+)?([\w."]+)/gi;
  for (const m of text.matchAll(drop)) add(m[1].toLowerCase(), m[2]);
  const onTable = (kind, name, table) =>
    names.add(`${kind} ${name.replace(/"/g, '').toLowerCase()} on ${qualify(table)}`);
  const trigger =
    /\b(?:create\s+(?:or\s+replace\s+)?(?:constraint\s+)?|drop\s+)trigger\s+(?:if\s+exists\s+)?([\w"]+)[^;]*?\bon\s+([\w."]+)/gi;
  for (const m of text.matchAll(trigger)) onTable('trigger', m[1], m[2]);
  const policy = /\b(?:create|alter|drop)\s+policy\s+(?:if\s+exists\s+)?("[^"]+"|\w+)\s+on\s+([\w."]+)/gi;
  for (const m of text.matchAll(policy)) onTable('policy', m[1], m[2]);
  const grant =
    /\b(?:grant|revoke)\s[^;]*?\bon\s+(?:(?:table|function|sequence|schema)\s+|all\s+\w+\s+in\s+schema\s+)?([\w."]+)/gi;
  for (const m of text.matchAll(grant)) names.add(`grants on ${qualify(m[1])}`);
  return [...names].sort();
}

/**
 * The overlap report: for each pending migration older than main's newest, the objects it touches that a migration
 * on main with a later stamp also touches. Returns [{ file, branch, object, later }] in the pending list's order.
 */
export function overlaps(pending, { cwd = process.cwd() } = {}) {
  const main = 'refs/remotes/origin/main';
  const onMain = migrationsOn(main, cwd).map((file) => ({ file, timestamp: timestampOf(file) }));
  const newest = onMain.reduce((top, m) => (compareTimestamps(m.timestamp, top) > 0 ? m.timestamp : top), '');
  const touchedOnMain = new Map();
  const touched = (file) => {
    if (!touchedOnMain.has(file)) touchedOnMain.set(file, objectsTouched(sqlOn(main, file, cwd)));
    return touchedOnMain.get(file);
  };
  const found = [];
  for (const { file, timestamp, branch } of pending) {
    if (compareTimestamps(timestamp, newest) >= 0) continue;
    const mine = objectsTouched(sqlOn(`refs/remotes/origin/${branch}`, file, cwd));
    for (const later of onMain.filter((m) => compareTimestamps(m.timestamp, timestamp) > 0)) {
      const theirs = new Set(touched(later.file));
      for (const object of mine) if (theirs.has(object)) found.push({ file, branch, object, later: later.file });
    }
  }
  return found;
}

/** The functions a migration's SQL creates or replaces, as lower-case names with their schema. */
export function functionsDefined(sql) {
  return objectsTouched(sql)
    .filter((name) => name.startsWith('function '))
    .map((name) => name.slice('function '.length));
}

/** Whether a migration's SQL calls the function (schema-qualified name or bare name, then "("), comments dropped. */
export function callsFunction(sql, qualified) {
  const text = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').toLowerCase();
  const [schema, name] = qualified.split('.');
  const escape = (s) => s.replace(/[^\w]/g, '\\$&');
  const call = new RegExp(`(?:\\b"?${escape(schema)}"?\\.|(?<![\\w."]))"?${escape(name)}"?\\s*\\(`);
  // A "create or replace function x(" or "drop function x(" is a definition, not a call; a trigger's
  // "execute function x(" is a call.
  const defined = new RegExp(
    `(?<!\\bexecute\\s+)\\b(?:function|procedure)\\s+(?:if\\s+exists\\s+)?(?:"?${escape(schema)}"?\\.)?"?${escape(name)}"?\\s*\\(`,
    'g',
  );
  return call.test(text.replace(defined, ' '));
}

/**
 * The branches to compare: the named ones, or every remote branch with a pending migration, less each whose pending
 * files another kept branch also holds (on a tie, the first by name is kept). Returns { branches } or { error }.
 */
export function clashBranches(pending, named = []) {
  const files = new Map();
  for (const { file, branch } of pending) {
    if (!files.has(branch)) files.set(branch, new Set());
    files.get(branch).add(file);
  }
  if (named.length > 0) {
    const unknown = named.filter((b) => !files.has(b));
    if (unknown.length > 0) return { error: `No pending migration on origin/${unknown.join(', origin/')}.` };
    return { branches: [...new Set(named)], dropped: [] };
  }
  const all = [...files.keys()].sort();
  const covered = (a, b) => [...files.get(a)].every((f) => files.get(b).has(f));
  const kept = all.filter(
    (a) => !all.some((b) => b !== a && covered(a, b) && (!covered(b, a) || b < a)),
  );
  const dropped = all
    .filter((a) => !kept.includes(a))
    .map((a) => ({ branch: a, heldBy: kept.find((b) => covered(a, b)) }));
  return { branches: kept, dropped };
}

/**
 * The clash report: [{ object, a: { file, branches }, b: { file, branches } }], one entry per object and pair of
 * files, where file a and file b are pending on the compared branches, no compared branch holds both, and both touch
 * the object ("table public.lanterns") or one defines a function the other calls ("function private.fuel, called").
 * `branches` of each file names every remote branch that holds it, compared or not. Sorted by object, then file.
 * `sqlOf(branch, file)` reads a file's SQL (for tests); it defaults to git show.
 */
export function clashes(pending, branches, { cwd = process.cwd(), sqlOf } = {}) {
  const read = sqlOf ?? ((branch, file) => sqlOn(`refs/remotes/origin/${branch}`, file, cwd));
  // Every remote branch that holds a file is named in the report; only the compared ones decide a clash.
  const holders = new Map();
  for (const { file, branch } of pending) {
    if (!holders.has(file)) holders.set(file, { compared: [], all: [] });
    holders.get(file).all.push(branch);
    if (branches.includes(branch)) holders.get(file).compared.push(branch);
  }
  const files = [...holders.keys()].filter((file) => holders.get(file).compared.length > 0).sort();
  const info = new Map(
    files.map((file) => {
      const sql = read(holders.get(file).compared[0], file);
      return [file, { sql, touched: new Set(objectsTouched(sql)), defines: functionsDefined(sql) }];
    }),
  );
  const found = [];
  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      const [fa, fb] = [files[i], files[j]];
      if (holders.get(fa).compared.some((b) => holders.get(fb).compared.includes(b))) continue;
      const [ha, hb] = [holders.get(fa).all, holders.get(fb).all];
      const [ia, ib] = [info.get(fa), info.get(fb)];
      const objects = new Set([...ia.touched].filter((o) => ib.touched.has(o)));
      for (const fn of ia.defines) if (!ib.touched.has(`function ${fn}`) && callsFunction(ib.sql, fn)) objects.add(`function ${fn}, called`);
      for (const fn of ib.defines) if (!ia.touched.has(`function ${fn}`) && callsFunction(ia.sql, fn)) objects.add(`function ${fn}, called`);
      for (const object of objects) found.push({ object, a: { file: fa, branches: ha }, b: { file: fb, branches: hb } });
    }
  }
  const order = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  return found.sort((x, y) => order(x.object, y.object) || order(x.a.file, y.a.file) || order(x.b.file, y.b.file));
}

/** Runs npm run migrations:clash; returns the exit code (0 no clash, 1 clash, 2 bad argument). */
export function runClash(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
  if (argv.some((a) => a.startsWith('-'))) {
    error('Usage: npm run migrations:clash [-- <branch> ...]');
    return 2;
  }
  const pending = pendingMigrations({ cwd });
  const picked = clashBranches(pending, argv);
  if (picked.error) {
    error(picked.error);
    return 2;
  }
  const { branches, dropped } = picked;
  log(`Compared ${branches.length} branch(es) with pending migrations: ${branches.join(', ') || 'none'}.`);
  // A branch left out, or two files held together on one branch, silences a pair: say which, so a stale branch
  // (not pruned, or an abandoned trial merge) that hides a clash can be seen.
  for (const { branch, heldBy } of dropped) log(`Left out: ${branch} (its pending files are all on ${heldBy}).`);
  const found = clashes(pending, branches, { cwd });
  if (found.length === 0) {
    log('Clash: none. No two pending migrations on different branches touch the same object.');
    return 0;
  }
  log('Clash: two pending migrations on different branches touch the same object, and no branch holds both.');
  log('Whichever reaches the database second wins. Read each pair; merge one branch into the other or rule an order:');
  for (const { object, a, b } of found) {
    log(`${object}\n  ${a.file}  ${a.branches.join(', ')}\n  ${b.file}  ${b.branches.join(', ')}`);
  }
  return 1;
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
  const overlap = overlaps(pending, { cwd });
  log('');
  if (overlap.length === 0) {
    log("Overlap: none. No pending migration older than main's newest touches what a later migration on main touches.");
    return 0;
  }
  log("Overlap: a pending migration older than main's newest touches what a later migration on main touches.");
  log('Pushing it with --include-all applies it after that later one. Read each pair before the push:');
  for (const { file, branch, object, later } of overlap) log(`${file}  ${branch}  ${object}  later on main: ${later}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  process.exitCode = argv[0] === '--clash' ? runClash(argv.slice(1)) : run(argv);
}
