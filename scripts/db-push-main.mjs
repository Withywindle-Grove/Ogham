// One command for a push to the MAIN database, with one report to paste back (dungeon turn retro, finding 4: a push
// brief restated six commands, and the push session left out db:types and the advisors).
//
// Usage: npm run db:push:main -- <migration file> [<migration file> ...] [--include-all] [--accept-overlap=<file>:<later file> ...]
// Run it on Francis's PC only, typed as `npm run db:push:main -- …` in manual mode: scripts/guard-db-push.mjs blocks
// it (and `node scripts/db-push-main.mjs`) in any other mode, and without a backup from the last 30 minutes. Francis's
// approval of that prompt is the push's one yes (his ruling, 12 Dec 2026): the Supabase CLI refuses a hosted push
// without `--yes` in an agent's shell, so the push runs with `--yes` once the dry run lists exactly the named files.
// It runs, in order, and stops at the first step that fails:
//   1. the newest full `npm run db:backup` in backups/ is at most 30 minutes old (the guard's own check);
//   2. `npm run migrations:pending`: stops on an overlap pair that names a pushed file, unless that exact pair (the
//      pushed file and the later file on main) is named with `--accept-overlap=<file>:<later file>`, after the driver
//      has read it; every accepted pair is printed in the report;
//   3. `npm run db:dry-run` (with `-- --include-all` when given): stops unless its list is exactly the named files;
//   4. `npm run db:push -- [--include-all] --yes`;
//   5. `npm run db:types`, then `npx supabase db advisors --linked`, then `npx supabase migration list --remote` (MAIN's
//      applied migrations, one file name a line, for grimoire-notes memory/main-db.md: dungeon maps retro, finding 1);
//      each result is reported, a failure is not hidden;
//      The advisor findings are compared with the known list, supabase/advisors-known.json: only the new ones are
//      named, by name and object (dungeon maps retro, finding 7: 108 became 118 and nobody read the 10 new names);
//      while the list is empty, every finding is named;
//   6. one report block: each step's result, the advisor count and its new findings, and MAIN's list, to paste back.
// Exit 0: every step passed. Exit 1: a step stopped or failed (the report says which). Exit 2: bad arguments.
// No step runs a database command in a test: the runner is injected (scripts/db-push-main.test.mjs).
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { migrationListRows } from './db-push-test-lib.mjs';
import { ACCEPT_ARG, freshBackup, MIGRATION_ARG } from './guard-db-push.mjs';
import { MIGRATIONS, NO_OVERLAP, NOTHING_PENDING, OVERLAP, timestampOf } from './migrations-pending.mjs';


const USAGE = 'Usage: npm run db:push:main -- <migration file> [<migration file> ...] [--include-all] [--accept-overlap=<file>:<later file> ...]';

/** The named migration files (base names), --include-all and the accepted overlap pairs ("<file>:<later file>"), or { error }. */
export function parseArgs(argv) {
  const files = [];
  const accepted = [];
  let includeAll = false;
  for (const arg of argv) {
    if (arg === '--include-all') includeAll = true;
    else if (ACCEPT_ARG.test(arg)) accepted.push(arg.slice('--accept-overlap='.length));
    else if (arg.startsWith('-')) return { error: `db:push:main takes no option ${arg}. ${USAGE}` };
    else {
      const name = arg.replace(/^.*[\\/]/, '');
      if (!MIGRATION_ARG.test(name)) return { error: `${arg} is not a migration file name (<digits>_<name>.sql). ${USAGE}` };
      files.push(name);
    }
  }
  if (files.length === 0) return { error: `Name the migrations to push. ${USAGE}` };
  const stray = accepted.find((pair) => !files.includes(pair.split(':')[0]));
  if (stray) return { error: `--accept-overlap=${stray} names a file this push does not apply. ${USAGE}` };
  return { files, includeAll, accepted };
}

/** The files `npm run db:dry-run` says a push would apply; [] when main is up to date; null when unreadable. */
export function dryRunFiles(output) {
  if (/up to date/i.test(output)) return [];
  if (!/would apply \d+ migration/.test(output)) return null;
  return [...output.matchAll(/^\s+(\S+\.sql)\s*$/gm)].map((m) => m[1]);
}

/** The advisor findings, from the JSON line it prints on stdout (CLI 3.4.0: `{"results":[…],"message":"db advisors"}`), or null. */
export function advisorFindings(stdout) {
  for (const line of (stdout ?? '').split('\n').reverse()) {
    try {
      const data = JSON.parse(line);
      const list = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : undefined;
      if (list) return list;
    } catch {
      // not the JSON line
    }
  }
  return null;
}

/** The committed list of advisor findings already read and accepted: [{ name, object }]. */
export const KNOWN_ADVISORS = 'supabase/advisors-known.json';

/**
 * A finding's name and object, as the known list keeps them: the object is `schema.name` from its metadata, else its
 * metadata's entity, else its detail (a finding on the project, such as leaked-password protection, has no table).
 */
export function findingKey(item) {
  const meta = item?.metadata ?? {};
  const object = [meta.schema, meta.name].filter(Boolean).join('.') || meta.entity || item?.detail || '';
  return { name: String(item?.name ?? ''), object: String(object) };
}

/** The findings not on the known list, in the advisor's order. */
export function newFindings(findings, known) {
  const seen = new Set(known.map(({ name, object }) => `${name}\u0000${object}`));
  return findings.filter((item) => {
    const { name, object } = findingKey(item);
    return !seen.has(`${name}\u0000${object}`);
  });
}

/** One indented report line for a finding: its level, name and object. */
const findingLine = (item) => {
  const { name, object } = findingKey(item);
  return `    ${String(item?.level ?? 'UNKNOWN').toUpperCase()} ${name}${object ? ` ${object}` : ''}`;
};

function knownAdvisors() {
  const list = JSON.parse(readFileSync(KNOWN_ADVISORS, 'utf8'));
  if (!Array.isArray(list)) throw new Error('it is not a JSON list');
  return list;
}

/** The advisor findings counted by level, or null when no JSON line is there. */
export function advisorCount(stdout) {
  const list = advisorFindings(stdout);
  if (!list) return null;
  const count = { total: list.length };
  for (const item of list) {
    const level = String(item?.level ?? 'UNKNOWN').toUpperCase();
    count[level] = (count[level] ?? 0) + 1;
  }
  return count;
}

/**
 * The versions MAIN holds, from `supabase migration list` (its table, backticked or not, or its JSON line; the shared
 * reader in db-push-test-lib.mjs), in order. Null when it cannot be read, or when it lacks a file this push just
 * applied: that proves a misread, and an empty or partial list must never be saved as MAIN's (review of PR 1434, 1).
 */
export function appliedVersions(output, pushed = []) {
  let rows;
  try {
    rows = migrationListRows(output ?? '');
  } catch {
    return null;
  }
  const versions = rows.filter(({ remote }) => remote !== '').map(({ remote }) => remote);
  if (versions.length === 0 || pushed.some((file) => !versions.includes(timestampOf(file)))) return null;
  return versions;
}

/**
 * The report lines naming the advisor findings not on the known list (all of them while it is empty, or when it cannot
 * be read: a finding is never hidden on a guess). The driver reads each, then adds the accepted ones to the list.
 */
export function newFindingLines(findings, readKnown) {
  let known;
  try {
    known = readKnown();
  } catch (error) {
    return [`    The known list (${KNOWN_ADVISORS}) was not read (${error.message}): all ${findings.length} below.`, ...findings.map(findingLine)];
  }
  if (known.length === 0) {
    return [`    The known list (${KNOWN_ADVISORS}) is empty: all ${findings.length} below. Add the accepted ones after reading them.`, ...findings.map(findingLine)];
  }
  const fresh = newFindings(findings, known);
  if (fresh.length === 0) return ['    New since the known list: none.'];
  return [`    New since the known list: ${fresh.length}. Read each; add the accepted ones to ${KNOWN_ADVISORS}:`, ...fresh.map(findingLine)];
}

/** "3 (ERROR 1, WARN 2)" */
const countWords = (c) => {
  const levels = Object.keys(c).filter((k) => k !== 'total').sort();
  return levels.length ? `${c.total} (${levels.map((k) => `${k} ${c[k]}`).join(', ')})` : `${c.total}`;
};

/** The last lines of a command's output, for the report. */
const tail = (output, n = 3) => (output ?? '').trim().split('\n').slice(-n).join(' | ');

/** Runs a command; an interactive one shares the terminal, so the push's own output shows as it runs. */
function runCommand(words, { interactive = false } = {}) {
  const res = spawnSync(words[0], words.slice(1), {
    shell: process.platform === 'win32',
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: interactive ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  });
  if (res.error) return { status: 1, stdout: '', output: `did not start (${res.error.code})` };
  return { status: res.status ?? 1, stdout: res.stdout ?? '', output: `${res.stdout ?? ''}${res.stderr ? `\n${res.stderr}` : ''}` };
}

function migrationFiles() {
  try {
    return readdirSync(MIGRATIONS).filter((name) => name.endsWith('.sql'));
  } catch {
    return [];
  }
}

function backupFiles() {
  try {
    return readdirSync('backups');
  } catch {
    return [];
  }
}

/** Runs the push; returns the exit code. */
export function run(
  argv,
  {
    runner = runCommand,
    listBackups = backupFiles,
    listMigrations = migrationFiles,
    readKnown = knownAdvisors,
    now = new Date(),
    log = console.log,
    lifecycle = process.env.npm_lifecycle_event,
  } = {},
) {
  // Only `npm run db:push:main` may push: the push guard sees that command wherever it is typed, while a direct run of
  // this file can hide behind a launcher it does not know (third review of #1220).
  if (lifecycle !== 'db:push:main') {
    log('db:push:main runs only as `npm run db:push:main -- <migration file> …`, in manual mode. Nothing was run.');
    return 2;
  }
  const args = parseArgs(argv);
  if (args.error) {
    log(args.error);
    return 2;
  }
  const report = [];
  let failed = false;
  /** A failed step's whole output, above the report (the last lines alone can hide the cause). */
  const show = (label, res) => {
    log(`--- ${label} output ---`);
    log((res.output ?? '').trim() || '(none)');
  };
  const finish = (stopped) => {
    log('');
    log('--- db:push:main report ---');
    log(`Migrations: ${args.files.join(', ')}${args.includeAll ? ' (--include-all)' : ''}`);
    for (const line of report) log(line);
    if (stopped) log(stopped);
    log('--- end of report ---');
    return stopped || failed ? 1 : 0;
  };

  // 1. The backup.
  const backup = freshBackup(listBackups(), now);
  if (!backup) {
    report.push('1. Backup: none from the last 30 minutes in backups/.');
    return finish('Stopped at step 1: run `npm run db:backup` first, then this command again. Nothing was pushed.');
  }
  report.push(`1. Backup: main-${backup} (structure and data).`);

  // 2. Pending migrations and their overlap.
  const pending = runner(['npm', 'run', '--silent', 'migrations:pending']);
  if (pending.status !== 0) {
    show('migrations:pending', pending);
    report.push(`2. migrations:pending: FAILED (exit ${pending.status}), output above.`);
    return finish('Stopped at step 2. Nothing was pushed.');
  }
  // An overlap stops the push when one of its pairs names a file this push applies, or when no pair can be read. Pairs
  // only in other branches' files (another loop's migration, pushed later by its own driver) are reported, not
  // stopped on: they are not applied by this push (keep pack gaps, 13 Dec 2026: LR-10's pair stopped MAIN push 1).
  // A pair that names a pushed file goes on only when the driver has read it and named that exact pair with
  // --accept-overlap (Pack 10a's push 4, 16 Dec 2026); the accepted pairs are printed in the report.
  const otherOverlap = new Set();
  const acceptedSeen = new Set();
  if (pending.output.includes(OVERLAP)) {
    const pairs = [...pending.output.matchAll(/^(\S+\.sql) {2}\S+ {2}.+ {2}later on main: (\S+)\s*$/gm)].map((m) => ({ file: m[1], later: m[2] }));
    const open = pairs.filter(({ file, later }) => args.files.includes(file) && !args.accepted.includes(`${file}:${later}`));
    // Every pair line must be read: one the pattern misses could hide a pair of a pushed file (review of #1053's push 4).
    const lines = pending.output.split('\n').filter((line) => line.includes('  later on main: ')).length;
    if (pairs.length === 0 || pairs.length !== lines || open.length > 0) {
      show('migrations:pending', pending);
      report.push('2. migrations:pending: OVERLAP reported (output above).');
      const named = [...new Set(open.map(({ file, later }) => `${file}:${later}`))];
      if (named.length > 0) report.push(`   Pairs not accepted: ${named.join(', ')}.`);
      return finish('Stopped at step 2: read each overlap pair with the driver before any push. Nothing was pushed.');
    }
    for (const { file, later } of pairs) {
      if (args.files.includes(file)) acceptedSeen.add(`${file}:${later}`);
      else otherOverlap.add(file);
    }
  }
  if (acceptedSeen.size > 0) {
    report.push(`2. migrations:pending: overlap pairs read and accepted: ${[...acceptedSeen].join(', ')}.`);
  }
  const unseen = args.accepted.filter((pair) => !acceptedSeen.has(pair));
  if (unseen.length > 0) report.push(`   Accepted on the command but not in the report: ${unseen.join(', ')}.`);
  if (otherOverlap.size > 0) {
    report.push(`2. migrations:pending: overlap only in files this push does not apply: ${[...otherOverlap].join(', ')} (their loop's driver reads them before its push).`);
  } else if (acceptedSeen.size === 0) {
    // Only a known "none" line passes: a reworded report must not read as no overlap.
    if (!pending.output.includes(NO_OVERLAP) && !pending.output.includes(NOTHING_PENDING)) {
      show('migrations:pending', pending);
      report.push('2. migrations:pending: its report was not read (no "Overlap: none" line), output above.');
      return finish('Stopped at step 2. Nothing was pushed.');
    }
    report.push(
      pending.output.includes(NOTHING_PENDING)
        ? '2. migrations:pending: no migration on a remote branch that origin/main lacks.'
        : '2. migrations:pending: no overlap among the migrations origin/main lacks.',
    );
  }

  // 3. The dry run lists exactly the named files.
  const includeAll = args.includeAll ? ['--', '--include-all'] : [];
  const dry = runner(['npm', 'run', '--silent', 'db:dry-run', ...includeAll]);
  const listed = dry.status === 0 ? dryRunFiles(dry.output) : null;
  if (listed === null) {
    show('db:dry-run', dry);
    report.push(`3. db:dry-run: FAILED or unreadable (exit ${dry.status}), output above.`);
    return finish('Stopped at step 3. Nothing was pushed.');
  }
  const same = listed.length === args.files.length && [...listed].sort().join() === [...args.files].sort().join();
  if (!same) {
    report.push(`3. db:dry-run: lists ${listed.length ? listed.join(', ') : 'nothing (main is up to date)'}, not the named files.`);
    return finish('Stopped at step 3: the dry run must list exactly the named migrations. Nothing was pushed.');
  }
  report.push(`3. db:dry-run: lists exactly the ${listed.length} named file(s).`);

  // 4. The push. Francis's approval of this command's prompt is its yes (his ruling, 12 Dec 2026).
  const push = runner(['npm', 'run', 'db:push', '--', ...(args.includeAll ? ['--include-all'] : []), '--yes'], { interactive: true });
  if (push.status !== 0) {
    report.push(`4. db:push: FAILED (exit ${push.status}); its output is above.`);
    return finish('Stopped at step 4. Run `npm run db:dry-run` to see what main lacks now, and tell the driver.');
  }
  report.push('4. db:push: done. The migrations are on main.');

  // 5. The types and the advisors: both run, and a failure is reported.
  const types = runner(['npm', 'run', '--silent', 'db:types']);
  if (types.status !== 0) {
    failed = true;
    show('db:types', types);
    report.push(`5a. db:types: FAILED (exit ${types.status}), output above. Put the file back: git checkout -- src/core/database.types.ts`);
  } else {
    report.push('5a. db:types: wrote src/core/database.types.ts. Next: npm run typecheck (CLI 3.4.0 fails it, #1180: then put the file back with git checkout -- src/core/database.types.ts).');
  }
  const advisors = runner(['npx', 'supabase', 'db', 'advisors', '--linked', '--output-format', 'json']);
  if (advisors.status !== 0) {
    failed = true;
    show('advisors', advisors);
    report.push(`5b. Advisors: FAILED (exit ${advisors.status}), output above.`);
  } else {
    const count = advisorCount(advisors.stdout ?? advisors.output);
    report.push(count ? `5b. Advisors (warn and above): ${countWords(count)}` : `5b. Advisors: ran, count not read: ${tail(advisors.output)}`);
    if (count) report.push(...newFindingLines(advisorFindings(advisors.stdout ?? advisors.output), readKnown));
  }
  // MAIN's applied list, named by the local files: no cloud thread can read it (dungeon maps retro, finding 1).
  const list = runner(['npx', 'supabase', 'migration', 'list', '--remote']);
  const versions = list.status === 0 ? appliedVersions(list.stdout ?? list.output, args.files) : null;
  if (versions === null) {
    failed = true;
    show('migration list', list);
    const why = list.status === 0 ? 'not read (or it lacks a file this push applied)' : `FAILED (exit ${list.status})`;
    report.push(`5c. MAIN's applied migrations: ${why}, output above. Re-run: npx supabase migration list --remote`);
  } else {
    // Indented, not fenced: the report is pasted back inside a code block, which a fence would close.
    const names = new Map(listMigrations().map((name) => [timestampOf(name), name]));
    report.push(`5c. MAIN's applied migrations: ${versions.length}, one a line below. Save them to grimoire-notes memory/main-db.md:`);
    for (const v of versions) report.push(`    ${names.get(v) ?? v}`);
  }
  // The push itself is done: a failure here is in what follows it, not in the push.
  return finish(failed ? 'The push is done. Re-run only the failed step above, never this command (its dry run now lists nothing).' : undefined);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
