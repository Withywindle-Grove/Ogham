// A list with no fixed order in a new migration (#2868; retro of the shared look and the big test repairs, finding 3).
// Postgres gives the rows of a list in any order when the call names none: at least seven checks went red by chance for
// it between 27 Dec 2026 and 2 Jan 2027, and an order can tell a secret (#2458: that somebody had moved).
// It refuses, in a new migration, a call of jsonb_agg, json_agg, array_agg or string_agg with no `order by` of its own
// inside its brackets. An order in a subquery does not count: Postgres does not promise it after a join. A comment
// `-- any order: <reason>` at the end of the call's line, or on the comment lines just above it, allows that one call.
// Not covered: whether the order is a full one (two rows that tie still come in any order; `order by 1` in a call sorts
// by nothing), a list made another way (`array(select …)`, a function's rows, `limit 1`, other aggregates), SQL in '…'
// quotes or put together at run time, and a file that a remote branch already holds. A call with a window
// (`over (order by …)`) is refused too: its reason says that the window sets the order.
// "New" is as in scripts/migration-realtime-writes.mjs (newer than main's newest, on no remote branch, not excepted).
// Part of `npm run check` (so of the pre-commit hook) and `npm run check:quick`. It fetches nothing itself. Without
// origin/main (a fresh CI checkout of a pull request) it passes with a note.
// Usage: node scripts/migration-list-order.mjs [<file> …]   with files it reads those, new or not.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lineOf, markerLines, withoutComments } from './migration-btrim.mjs';
import { newMigrations } from './migration-realtime-writes.mjs';
import { MIGRATIONS } from './migrations-pending.mjs';

const MARKER = /--\s*any order:(.*)$/;
const CALL = /\b(jsonb_agg|json_agg|array_agg|string_agg)\s*\(/gi;

/** Whether the call whose `(` is at `open` in `code` has an `order by` at its own depth. */
function hasOwnOrder(code, open) {
  let depth = 0;
  let own = '';
  for (let i = open; i < code.length; i++) {
    if (code[i] === ')') depth -= 1;
    if (depth === 0 && i > open) break;
    if (depth === 1) own += code[i];
    if (code[i] === '(') depth += 1;
  }
  return /\border\s+by\b/i.test(own);
}

/** The list calls with no order of their own in a migration's text: { line, name } each, in order. */
export function unorderedCalls(text) {
  const code = withoutComments(text, { blankQuoted: true });
  const named = withoutComments(text); // the same places, with the quoted names readable
  return [...code.matchAll(CALL)]
    .filter((match) => {
      const before = named.slice(0, match.index);
      // Another schema's own function of that name is not the built-in; pg_catalog's is.
      return !/\.\s*$/.test(before) || /\bpg_catalog"?\s*\.\s*$/i.test(before);
    })
    .filter((match) => !hasOwnOrder(code, match.index + match[0].length - 1))
    .map((match) => ({ line: lineOf(code, match.index), name: match[1].toLowerCase() }));
}

/** The problems of one migration (`file`, its `text`), one plain line each. */
export function fileProblems(file, text) {
  const sql = text.replace(/\r\n/g, '\n');
  const { open, bare } = markerLines(sql, MARKER);
  const problems = bare.map((line) => ({ line, text: `${file}:${line}: "-- any order:" needs a reason after it.` }));
  for (const { line, name } of unorderedCalls(sql)) {
    const index = open.indexOf(line);
    if (index >= 0) {
      open.splice(index, 1);
      continue;
    }
    problems.push({
      line,
      text:
        `${file}:${line}: ${name}() names no order, so Postgres may give this list in a different order each time. ` +
        `Put the order inside the call, for example ${name}(… order by x.name, x.id); an order in a subquery does not ` +
        `count. Or, when the order changes nothing (or a window sets it), add "-- any order: <why>" at the end of its line or on the line ` +
        `above it. A call copied from an older migration counts too: repair it now.`,
    });
  }
  return problems.sort((a, b) => a.line - b.line).map((problem) => problem.text);
}

/** Runs the check, on `files` when any are named, else on the new migrations; returns the exit code. */
export function run({ cwd = process.cwd(), files = [], log = console.log, error = console.error, exceptions } = {}) {
  let texts = files.map((file) => [file, readFileSync(resolve(cwd, file), 'utf8')]);
  if (files.length === 0) {
    const found = newMigrations({ cwd, exceptions });
    if (found === null) {
      log('List order in new migrations: no origin/main here (run git fetch origin), so nothing to compare with.');
      return 0;
    }
    texts = found.fresh.map((file) => [`${MIGRATIONS}${file}`, found.texts.get(file)]);
  }
  const problems = texts.flatMap(([file, text]) => fileProblems(file, text));
  for (const problem of problems) error(problem);
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run({ files: process.argv.slice(2) });
}
