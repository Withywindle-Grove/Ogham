// One-argument btrim in a new migration (retro of the keep pack gaps loop, finding 1a). SQL's btrim(x) takes spaces
// only; the app's .trim() also takes tab, line feed, carriage return, no-break space and the other Unicode blanks (25
// in all). A secret filter that compares ids trimmed one way with ids trimmed the other let padded ids through: two of
// the loop's five review rounds were this fault, each in a sibling of the last fix. private.stock_trim (migration
// 20261115110000) trims what the app trims.
// It refuses, in a new migration, a call of btrim (or pg_catalog.btrim) with one argument, outside comments. A line
// `-- btrim-ok: <reason>` allows the next one such call on or after its line: the reason says why spaces only is right.
// A call with two arguments names its own set and passes. Not covered: trim(x), ltrim(x), rtrim(x), and SQL built in a
// string at run time.
// "New" is as in scripts/migration-realtime-writes.mjs (newer than main's newest, on no remote branch, not excepted).
// Part of `npm run check` (so of the pre-commit hook) and `npm run check:quick`. It fetches nothing itself. Without
// origin/main (a fresh CI checkout of a pull request) it passes with a note.
import { pathToFileURL } from 'node:url';
import { newMigrations } from './migration-realtime-writes.mjs';
import { MIGRATIONS } from './migrations-pending.mjs';

const MARKER = /--\s*btrim-ok:(.*)$/;
const CALL = /\bbtrim\s*\(/gi;

/** `text` with every `--` and block comment blanked, line breaks kept (so line numbers still match). */
export function withoutComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    .replace(/--[^\n]*/g, (comment) => ' '.repeat(comment.length));
}

/**
 * How many arguments the call whose `(` is at `open` in `text` has: commas at its own depth, outside quoted text,
 * plus one (0 for an empty call). Null when the call is not closed.
 */
export function argumentCount(text, open) {
  let depth = 0;
  let commas = 0;
  let content = false;
  for (let i = open; i < text.length; i++) {
    const char = text[i];
    if (char === "'" || char === '"') {
      // E'…' takes a backslash escape; '' (or "") inside quotes is one quote.
      const escapes = char === "'" && /[eE]$/.test(text.slice(0, i)) && !/\w[eE]$/.test(text.slice(0, i));
      let j = i + 1;
      while (j < text.length) {
        if (escapes && text[j] === '\\') j += 2;
        else if (text[j] === char && text[j + 1] === char) j += 2;
        else if (text[j] === char) break;
        else j += 1;
      }
      i = j;
      content = true;
    } else if (char === '(') {
      depth += 1;
      if (depth > 1) content = true;
    } else if (char === ')') {
      depth -= 1;
      if (depth === 0) return content ? commas + 1 : 0;
    } else if (char === ',' && depth === 1) {
      commas += 1;
    } else if (!/\s/.test(char)) {
      content = true;
    }
  }
  return null;
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** The one-argument btrim calls in a migration's text: their line numbers, in order. */
export function oneArgumentCalls(text) {
  const live = withoutComments(text);
  const lines = [];
  for (const match of live.matchAll(CALL)) {
    const before = live.slice(0, match.index);
    // Another schema's own btrim (x.btrim) is not the built-in; pg_catalog.btrim is.
    if (/\.\s*$/.test(before) && !/\bpg_catalog\s*\.\s*$/i.test(before)) continue;
    if (argumentCount(live, match.index + match[0].length - 1) === 1) lines.push(lineOf(live, match.index));
  }
  return lines;
}

/**
 * The problems of one new migration (`file`, its `text`), one plain line each. A marker with a reason allows the next
 * flagged call on or after its line; a marker with no reason allows nothing and is a problem itself.
 */
export function fileProblems(file, text) {
  const problems = [];
  const open = [];
  text.split('\n').forEach((line, index) => {
    const match = MARKER.exec(line);
    if (!match) return;
    if (match[1].trim()) open.push(index + 1);
    else problems.push({ line: index + 1, text: `${file}:${index + 1}: "-- btrim-ok:" needs a reason after it.` });
  });
  for (const line of oneArgumentCalls(text)) {
    const index = open.findIndex((marker) => marker <= line);
    if (index >= 0) {
      open.splice(index, 1);
      continue;
    }
    problems.push({
      line,
      text:
        `${file}:${line}: btrim() with one argument trims spaces only, but the app's .trim() also trims tab, line ` +
        `break, no-break space and the other Unicode blanks. Use private.stock_trim(x), which trims what the app ` +
        `trims, or add "-- btrim-ok: <why spaces only is right>" on a line above it.`,
    });
  }
  return problems.sort((a, b) => a.line - b.line).map((problem) => problem.text);
}

/** Runs the check; returns the exit code. */
export function run({ cwd = process.cwd(), log = console.log, error = console.error, exceptions } = {}) {
  const found = newMigrations({ cwd, exceptions });
  if (found === null) {
    log('One-argument btrim in new migrations: no origin/main here (run git fetch origin), so nothing to compare with.');
    return 0;
  }
  const problems = found.fresh.flatMap((file) => fileProblems(`${MIGRATIONS}${file}`, found.texts.get(file)));
  for (const problem of problems) error(problem);
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run();
}
