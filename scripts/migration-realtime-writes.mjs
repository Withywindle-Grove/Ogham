// Migration writes to realtime tables (retro of the player-pack loop, #651, finding 1). A migration that updates or
// deletes rows of a table in the realtime publication sends every changed row to every listening device, and one
// that bumps the seen stamps makes every device fetch its pack cache again. On the main project, #619's push did both
// (a mass update of public.events and a seen-stamp bump) and slowed the app for everyone.
// It refuses, in a new migration, a statement that runs at migration time (top level or inside a `do` block, not a
// function body) and either updates or deletes from a table in the publication, or bumps the seen stamps (a call of
// private.bump_seen_revs, or a write to campaign_rules_revs); each statement is flagged once. A line
// `-- realtime-ok: <reason>` allows the next one such statement after it: the reason says why it is safe (few rows, a
// quiet hour, the devices must refetch). Not covered (docs/testing.md, Backups): a function the migration defines and
// then calls at the top level, and a mass insert into a publication table.
// "New" is a migration file on disk newer than the newest migration on origin/main and on no remote branch yet: a
// pushed file may be applied to the test project, and an applied migration is never edited (CLAUDE.md, Database
// changes). The publication's tables are read from every migration on disk (`alter publication supabase_realtime`).
// A migration named in migration-applied-exceptions.mjs is let through (Francis's ruling, once).
// Part of `npm run check` and `npm run check:quick` (docs/testing.md, Backups). It fetches nothing itself. Without
// origin/main (a fresh CI checkout of a pull request) it passes with a note.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { APPLIED_EXCEPTIONS, isExcepted } from './migration-applied-exceptions.mjs';
import { compareTimestamps, git, MIGRATIONS, migrationsOn, remoteBranches, timestampOf } from './migrations-pending.mjs';

const MAIN = 'refs/remotes/origin/main';
const MARKER = /--\s*realtime-ok:(.*)$/;

/** `text` with every `--` comment blanked, line breaks kept (so line numbers still match). */
function withoutComments(text) {
  return text.replace(/--[^\n]*/g, (comment) => ' '.repeat(comment.length));
}

/**
 * `text` (comments already blanked) with the body of every dollar-quoted block that is not a `do` block blanked, line
 * breaks kept: a function's body runs when the function is called, not when the migration runs.
 */
export function migrationTimeText(text) {
  const opener = /\$([A-Za-z_][A-Za-z0-9_]*)?\$/g;
  let out = '';
  let at = 0;
  for (let match = opener.exec(text); match; match = opener.exec(text)) {
    const close = text.indexOf(match[0], match.index + match[0].length);
    if (close < 0) break;
    const end = close + match[0].length;
    const isDo = /\bdo\s*$/i.test(text.slice(at, match.index));
    const body = text.slice(match.index, end);
    out += text.slice(at, match.index) + (isDo ? body : body.replace(/[^\n]/g, ' '));
    at = end;
    opener.lastIndex = end;
  }
  return out + text.slice(at);
}

/** The tables in the realtime publication after the migrations' texts, in order: a Set of bare table names. */
export function realtimeTables(texts) {
  const tables = new Set();
  const statement = /alter\s+publication\s+supabase_realtime\s+(add|drop|set)\s+table\s+([^;]+);/gi;
  for (const text of texts) {
    for (const [, verb, list] of withoutComments(text).matchAll(statement)) {
      const names = list.split(',').map((name) => name.trim().replace(/^only\s+/i, '').replace(/^public\./i, '').toLowerCase());
      if (verb.toLowerCase() === 'set') tables.clear();
      for (const name of names) {
        if (verb.toLowerCase() === 'drop') tables.delete(name);
        else tables.add(name);
      }
    }
  }
  return tables;
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** The statements in one migration's text that write to a realtime table or bump the seen stamps: { line, what }. */
export function realtimeWrites(text, tables) {
  const live = migrationTimeText(withoutComments(text));
  const found = [];
  const write = /\b(update|delete\s+from)\s+(?:only\s+)?(?:public\.)?([a-z_][a-z0-9_]*)/gi;
  for (const match of live.matchAll(write)) {
    const table = match[2].toLowerCase();
    if (!tables.has(table)) continue;
    const verb = match[1].toLowerCase().startsWith('update') ? 'update' : 'delete';
    found.push({ index: match.index, what: `${verb} on public.${table}, a table in the realtime publication` });
  }
  // A call of the bump function (not its name after `function`: create, drop, alter, grant), or a write to the stamps'
  // table. A bare `seen_rev =` is not one: a policy reads it, and a write to the table is caught by its name.
  const bump = /\b(?<!function\s+(?:if\s+exists\s+)?(?:private\.)?)bump_seen_revs\s*\(|\b(?:update|insert\s+into)\s+(?:public\.)?campaign_rules_revs\b/gi;
  for (const match of live.matchAll(bump)) {
    found.push({ index: match.index, what: 'a bump of the seen stamps (every device fetches its pack cache again)' });
  }
  // One flag per statement, the first in it, so one marker allows one statement (review of #710, finding 2).
  const statements = new Set();
  return found
    .sort((a, b) => a.index - b.index)
    .filter(({ index }) => {
      const statement = live.lastIndexOf(';', index);
      if (statements.has(statement)) return false;
      statements.add(statement);
      return true;
    })
    .map(({ index, what }) => ({ line: lineOf(live, index), what }));
}

/** The markers in one migration's text: { line, reason } each, the reason trimmed (empty when none). */
function markers(text) {
  return text
    .split('\n')
    .map((line, index) => ({ match: MARKER.exec(line), line: index + 1 }))
    .filter(({ match }) => match)
    .map(({ match, line }) => ({ line, reason: match[1].trim() }));
}

/**
 * The problems of one new migration (`file`, its `text`), one plain line each. A marker with a reason allows the next
 * flagged statement on or after its line; a marker with no reason allows nothing and is a problem itself.
 */
export function fileProblems(file, text, tables) {
  const problems = [];
  const open = [];
  for (const marker of markers(text)) {
    if (marker.reason) open.push(marker);
    else problems.push({ line: marker.line, text: `${file}:${marker.line}: "-- realtime-ok:" needs a reason after it.` });
  }
  for (const write of realtimeWrites(text, tables)) {
    const index = open.findIndex((marker) => marker.line <= write.line);
    if (index >= 0) {
      open.splice(index, 1);
      continue;
    }
    problems.push({
      line: write.line,
      text:
        `${file}:${write.line}: ${write.what}, when the migration runs. On the main project every listening device ` +
        `gets each changed row. Leave it out, or add "-- realtime-ok: <why it is safe>" on a line above it.`,
    });
  }
  return problems.sort((a, b) => a.line - b.line).map((problem) => problem.text);
}

/** Whether the ref exists in the repository at cwd. */
export function hasRef(ref, cwd) {
  try {
    git(['rev-parse', '--verify', '--quiet', ref], cwd);
    return true;
  } catch {
    return false;
  }
}

/**
 * The migrations on disk: { texts, fresh }. `texts` maps every file name to its SQL; `fresh` lists the new ones (newer
 * than main's newest, on no remote branch, not excepted), sorted. Null when there is no origin/main to compare with.
 * With `pushedToo`, `fresh` is every migration that main lacks and no exception names, so a later edit of a pushed file
 * is read as well (#1730). Shared with scripts/migration-btrim.mjs and scripts/migration-list-order.mjs.
 */
export function newMigrations({ cwd = process.cwd(), exceptions = APPLIED_EXCEPTIONS, pushedToo = false } = {}) {
  if (!hasRef(MAIN, cwd)) return null;
  const folder = join(cwd, MIGRATIONS);
  const onDisk = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.sql')).sort() : [];
  const onMain = migrationsOn(MAIN, cwd);
  const texts = new Map(onDisk.map((file) => [file, readFileSync(join(folder, file), 'utf8')]));
  const candidates = onDisk.filter((file) => !isExcepted(file, exceptions));
  if (pushedToo) return { texts, fresh: candidates.filter((file) => !onMain.includes(file)) };
  const newestOnMain = onMain.map(timestampOf).sort(compareTimestamps).pop();
  const pushed = new Set(remoteBranches(cwd).flatMap((ref) => migrationsOn(ref, cwd)));
  const fresh = candidates
    .filter((file) => !pushed.has(file) && (!newestOnMain || compareTimestamps(timestampOf(file), newestOnMain) > 0));
  return { texts, fresh };
}

/** The problems, one plain line each; null when there is no origin/main to compare with. */
function problems({ cwd = process.cwd(), exceptions = APPLIED_EXCEPTIONS } = {}) {
  const found = newMigrations({ cwd, exceptions });
  if (found === null) return null;
  const tables = realtimeTables([...found.texts.values()]);
  return found.fresh.flatMap((file) => fileProblems(`${MIGRATIONS}${file}`, found.texts.get(file), tables));
}

/** Runs the check; returns the exit code. */
export function run({ cwd = process.cwd(), log = console.log, error = console.error, exceptions } = {}) {
  const found = problems({ cwd, exceptions });
  if (found === null) {
    log('Migration writes to realtime tables: no origin/main here (run git fetch origin), so nothing to compare with.');
    return 0;
  }
  for (const problem of found) error(problem);
  return found.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run();
}
