// Migrations on a remote branch that main lacks (retro of loop 7, specs B and C). A spec whose migration waits on an
// older one still on another branch (on the test project, not on main) waits for that one to reach main first; this
// list lets the driver plan the push order before sitting B.
//
// Usage: git fetch origin, then npm run migrations:pending [-- --before <timestamp or migration file name>]
//        npm run migrations:pending -- --touches <object>   the pending files that touch one object (see touching)
//        npm run migrations:pending -- --main <file> [--before …]   marks each pending line "on MAIN" or "not on MAIN"
// --main reads MAIN's applied list (one migration a line, as db:push:main's report gives it; the driver keeps it in
// grimoire-notes memory/main-db.md), matched by timestamp (dungeon maps retro, finding 1: DM-C was taken to be on MAIN).
// It fetches nothing itself: it reads the remote branches as the last fetch left them (refs/remotes/origin).
// Prints one line per migration file and branch, oldest first: "<file>  <branch>". Then the overlap report (retro of
// the performance loop, finding 4a): a pending migration stamped older than main's newest is applied out of order by
// `db:push -- --include-all`; for each, every function, table, view or trigger it creates, replaces or alters that a
// later-stamped migration on main also touches. An empty report means the out-of-order push changes no later work.
// Then the shared report (retro of the keep pack gaps loop, finding 2): each function, table, view, trigger or policy
// that two different pending migrations both create, replace, alter or drop, unless the later file was written on top of
// the earlier one (its commit descends from the earlier one's).
// Speed batch SB-3 replaced a function from main's copy after keep pack gaps' KG-2 had changed it on another branch;
// loops:overlap compares files, so it missed it. The driver reads this after a builder's first push and before the TEST
// and MAIN pushes, and runs --touches before a migration brief. It never fails.
// The clash check of pending branches against each other is scripts/migrations-clash.mjs (npm run migrations:clash).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { catFile, sqlFilesByRef } from './git-objects.mjs';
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

/**
 * The objects touched (objectsTouched) by the migrations of [ref, file] pairs, read in two git calls: a function of ref
 * and file, for those pairs. A file many branches hold with the same words is read and parsed once.
 */
function touchedReader(pairs, cwd) {
  const nameOf = (ref, file) => `${ref}:${MIGRATIONS}${file}`;
  const names = [...new Set(pairs.map(([ref, file]) => nameOf(ref, file)))];
  const found = catFile('--batch-check', names, cwd);
  const idOf = new Map(names.map((name, i) => [name, found[i]?.oid]));
  const ids = [...new Set([...idOf.values()].filter(Boolean))];
  const touched = new Map(catFile('--batch', ids, cwd).map(({ oid, content }) => [oid, objectsTouched(content.toString('utf8'))]));
  return (ref, file) => {
    const objects = touched.get(idOf.get(nameOf(ref, file)));
    if (!objects) throw new Error(`cannot read ${file} on ${ref}`);
    return objects;
  };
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
  const main = 'refs/remotes/origin/main';
  git(['rev-parse', '--verify', '--quiet', main], cwd); // stops here with no main: every migration would read as pending
  const held = sqlFilesByRef([main, ...refs], MIGRATIONS, cwd);
  const onMain = held.get(main);
  const limit = before === undefined ? undefined : timestampOf(before);
  const pending = [];
  for (const ref of refs) {
    const branch = ref.slice('refs/remotes/origin/'.length);
    for (const file of held.get(ref).keys()) {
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
  const older = pending.filter(({ timestamp }) => compareTimestamps(timestamp, newest) < 0);
  const oldest = older.reduce((low, m) => (compareTimestamps(m.timestamp, low) < 0 ? m.timestamp : low), newest);
  const laterOnMain = onMain.filter((m) => compareTimestamps(m.timestamp, oldest) > 0);
  const refOf = (branch) => `refs/remotes/origin/${branch}`;
  const touched = touchedReader([...older.map(({ branch, file }) => [refOf(branch), file]), ...laterOnMain.map(({ file }) => [main, file])], cwd);
  const onMainTouched = new Map(laterOnMain.map(({ file }) => [file, new Set(touched(main, file))]));
  const found = [];
  for (const { file, timestamp, branch } of older) {
    const mine = touched(refOf(branch), file);
    for (const later of laterOnMain.filter((m) => compareTimestamps(m.timestamp, timestamp) > 0)) {
      const theirs = onMainTouched.get(later.file);
      for (const object of mine) if (theirs.has(object)) found.push({ file, branch, object, later: later.file });
    }
  }
  return found;
}

/** The kinds the shared report reads: grants are left out, as every new function has them. */
const SHARED_KINDS = /^(function|table|view|trigger|policy) /;

/** The commit that added `file` on `ref`, or null. */
function addedIn(ref, file, cwd) {
  try {
    return git(['log', '--diff-filter=A', '--format=%H', '-1', ref, '--', `${MIGRATIONS}${file}`], cwd).trim() || null;
  } catch {
    return null;
  }
}

/** Whether commit `a` is an ancestor of commit `b` (or the same). */
function isAncestor(a, b, cwd) {
  try {
    git(['merge-base', '--is-ancestor', a, b], cwd);
    return true;
  } catch {
    return false;
  }
}

/**
 * The shared report: each object that two different pending migration files both touch, unless the later file was
 * written on top of the earlier one (the commit that added it has the commit that added the earlier one as an
 * ancestor: one line of work, in its own order). Two files that met only by a merge after both were written are
 * reported, even when one branch now holds both (review of PR 1277, Important 1). Returns [{ object, first, second }]
 * sorted by object, each side { file, branches } with the older file first.
 */
export function sharedObjects(pending, { cwd = process.cwd() } = {}) {
  const files = new Map();
  for (const { file, branch } of pending) {
    if (!files.has(file)) files.set(file, { file, branches: [] });
    files.get(file).branches.push(branch);
  }
  const byObject = new Map();
  const refOf = (entry) => `refs/remotes/origin/${entry.branches[0]}`;
  const touched = touchedReader([...files.values()].map((entry) => [refOf(entry), entry.file]), cwd);
  for (const entry of files.values()) {
    for (const object of touched(refOf(entry), entry.file).filter((name) => SHARED_KINDS.test(name))) {
      if (!byObject.has(object)) byObject.set(object, []);
      byObject.get(object).push(entry);
    }
  }
  const found = [];
  const onTop = new Map();
  const ask = askedOnce(cwd);
  for (const [object, entries] of [...byObject].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const sorted = entries.sort((a, b) => compareTimestamps(timestampOf(a.file), timestampOf(b.file)) || (a.file < b.file ? -1 : 1));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const [first, second] = [sorted[i], sorted[j]];
        const pair = `${first.file} ${second.file}`;
        if (!onTop.has(pair)) onTop.set(pair, writtenOnTop(first, second, ask));
        if (onTop.get(pair)) continue;
        found.push({ object, first, second });
      }
    }
  }
  return found;
}

/** addedIn and isAncestor with each answer kept, so a file or a pair of commits met again asks git nothing. */
function askedOnce(cwd) {
  const answers = new Map();
  const once = (fn) => (a, b) => {
    const key = `${fn.name} ${a} ${b}`;
    if (!answers.has(key)) answers.set(key, fn(a, b, cwd));
    return answers.get(key);
  };
  return { addedIn: once(addedIn), isAncestor: once(isAncestor) };
}

/** Whether `second` was written on top of `first`: on some branch holding both, its commit descends from first's. */
function writtenOnTop(first, second, ask) {
  for (const branch of second.branches) {
    if (!first.branches.includes(branch)) continue;
    const ref = `refs/remotes/origin/${branch}`;
    const earlier = ask.addedIn(ref, first.file);
    const later = ask.addedIn(ref, second.file);
    if (earlier && later && ask.isAncestor(earlier, later)) return true;
  }
  return false;
}

/** Whether a dotted name matches a wanted one: the same name, and the same schema when the wanted one names one. */
const sameName = (have, want) => (want.includes('.') ? have === want : have.replace(/^[^.]+\./, '') === want);

/**
 * The pending migration files that touch `object`: a function, table or view (`private.campaign_library`, a signature
 * such as `(uuid)` dropped), or a trigger or policy as `<name> on <table>`; a kind word in front is optional. With no
 * schema, any schema matches, since over-listing costs nothing here (review of PR 1277, delta Important 1). Returns
 * [{ file, branches, touched }]. The driver runs it before a migration brief, for each object the new migration will
 * replace, when the new file is not written yet (review of PR 1277, Important 1).
 */
export function touching(pending, object, { cwd = process.cwd() } = {}) {
  const want = object
    .toLowerCase()
    .replace(/"/g, '')
    .replace(/\([^)]*\)\s*$/, '')
    .replace(/^(?:function|table|view|trigger|policy)\s+/, '')
    .trim();
  const on = /^(.+?) on (.+)$/.exec(want);
  const matches = (touched) => {
    const kindless = touched.replace(/^(?:function|table|view|trigger|policy) /, '');
    if (touched.startsWith('grants on ')) return false;
    const other = /^(.+?) on (.+)$/.exec(kindless);
    if (on) return Boolean(other) && other[1] === on[1] && sameName(other[2], on[2]);
    return !other && sameName(kindless, want);
  };
  const files = new Map();
  for (const { file, branch } of pending) {
    if (!files.has(file)) files.set(file, { file, branches: [] });
    files.get(file).branches.push(branch);
  }
  const found = [];
  const refOf = (entry) => `refs/remotes/origin/${entry.branches[0]}`;
  const read = touchedReader([...files.values()].map((entry) => [refOf(entry), entry.file]), cwd);
  for (const entry of files.values()) {
    const touched = read(refOf(entry), entry.file).filter(matches);
    if (touched.length > 0) found.push({ ...entry, touched });
  }
  return found;
}

const USAGE =
  'Usage: npm run migrations:pending [-- [--before <timestamp or migration file name>] [--main <file of MAIN\'s applied migrations>]] [-- --touches <function, table or view, or "<trigger or policy> on <table>">]';

/**
 * Reads the arguments: --before <value> and --main <file>, each at most once, or --touches <object> alone. Returns
 * { before, main, touches } (those given) or { error }.
 */
export function parseArgs(argv) {
  if (argv[0] === '--touches') return argv.length === 2 && argv[1].trim() ? { touches: argv[1].trim() } : { error: USAGE };
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    const key = new Map([['--before', 'before'], ['--main', 'main']]).get(flag);
    if (!key || Object.hasOwn(args, key) || value === undefined) return { error: USAGE };
    if (key === 'before' ? !timestampOf(value) : !value.trim()) return { error: USAGE };
    args[key] = value;
  }
  return args;
}

/**
 * The timestamps in MAIN's applied list: only lines that are wholly a stamp or `<stamp>_<name>.sql` (indent allowed),
 * so a prose line naming a file not yet pushed never marks it "on MAIN" (review of PR 1434, nit 2).
 */
export function mainStamps(text) {
  return new Set(text.split(/\r?\n/).flatMap((line) => /^\s*(\d{14})(?:_\S+\.sql)?\s*$/.exec(line)?.[1] ?? []));
}

/** The report's lines that scripts/db-push-main.mjs reads: an overlap stops a push; only a "none" line lets it on. */
export const OVERLAP = "Overlap: a pending migration older than main's newest touches what a later migration on main touches.";
export const NO_OVERLAP = "Overlap: none. No pending migration older than main's newest touches what a later migration on main touches.";
export const NOTHING_PENDING = 'No migration on a remote branch that origin/main lacks';
export const SHARED = 'Shared: two pending migrations, neither written on top of the other, touch the same object; a later function or view replaces the earlier one.';
export const NO_SHARED = 'Shared: none. No two pending migrations, neither written on top of the other, touch the same object.';

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
  const args = parseArgs(argv);
  if (args.error) {
    error(args.error);
    return 2;
  }
  let onMain;
  if (args.main) {
    const file = path.resolve(cwd, args.main);
    try {
      onMain = mainStamps(readFileSync(file, 'utf8'));
    } catch {
      error(`--main ${file}: cannot read it. ${USAGE}`);
      return 2;
    }
    if (onMain.size === 0) {
      error(`--main ${file}: names no migration (one <timestamp>_<name>.sql a line). ${USAGE}`);
      return 2;
    }
  }
  const pending = pendingMigrations({ cwd, before: args.before });
  if (pending.length === 0) {
    log(NOTHING_PENDING + (args.before ? ` before ${timestampOf(args.before)}.` : '.'));
    return 0;
  }
  if (args.touches) {
    const found = touching(pending, args.touches, { cwd });
    if (found.length === 0) {
      log(`Touches ${args.touches}: none. No pending migration on a remote branch touches it.`);
      return 0;
    }
    log(`Touches ${args.touches}: these pending migrations touch it; the brief names each, and the new migration starts from the newest.`);
    for (const { file, branches, touched } of found) log(`  ${file} (${branches.join(', ')}): ${touched.join(', ')}`);
    return 0;
  }
  const mark = (file) => (onMain ? (onMain.has(timestampOf(file)) ? '  on MAIN' : '  not on MAIN') : '');
  for (const { file, branch } of pending) log(`${file}  ${branch}${mark(file)}`);
  if (onMain) log(`Read against MAIN's list in ${path.resolve(cwd, args.main)} (${onMain.size} applied).`);
  const overlap = overlaps(pending, { cwd });
  log('');
  if (overlap.length === 0) {
    log(NO_OVERLAP);
  } else {
    log(OVERLAP);
    log('Pushing it with --include-all applies it after that later one. Read each pair before the push:');
    for (const { file, branch, object, later } of overlap) log(`${file}  ${branch}  ${object}  later on main: ${later}`);
  }
  const shared = sharedObjects(pending, { cwd });
  log('');
  if (shared.length === 0) {
    log(NO_SHARED);
    return 0;
  }
  log(SHARED);
  log('Read each pair before the later migration is briefed or pushed: it must carry the earlier one\'s change.');
  const side = ({ file, branches }) => `${file} (${branches.join(', ')})`;
  for (const { object, first, second } of shared) log(`  ${object}: ${side(first)} and ${side(second)}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
