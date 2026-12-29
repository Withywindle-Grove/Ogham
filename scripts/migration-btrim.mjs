// One-argument btrim in a new migration (retro of the keep pack gaps loop, finding 1a). SQL's btrim(x) takes spaces
// only; the app's .trim() also takes tab, line feed, carriage return, no-break space and the other Unicode blanks (25
// in all). A secret filter that compares ids trimmed one way with ids trimmed the other let padded ids through: two of
// the loop's five review rounds were this fault, each in a sibling of the last fix. private.stock_trim (migration
// 20261115110000) trims what the app trims.
// It refuses, in a new migration, a call of btrim (or pg_catalog.btrim) with one argument, outside comments (a call
// written inside quoted text is read too). `-- btrim-ok: <reason>` at the end of the call's line, or on the comment
// lines just above it, allows that one call: the reason says why spaces only is right. A call with two arguments names
// its own set and passes. Not covered: no trim at all, trim(x), ltrim(x), rtrim(x), and SQL put together at run time
// (CLAUDE.md, Things Claude gets wrong, keeps that duty).
// "New" is as in scripts/migration-realtime-writes.mjs (newer than main's newest, on no remote branch, not excepted).
// Part of `npm run check` (so of the pre-commit hook) and `npm run check:quick`. It fetches nothing itself. Without
// origin/main (a fresh CI checkout of a pull request) it passes with a note.
import { pathToFileURL } from 'node:url';
import { newMigrations } from './migration-realtime-writes.mjs';
import { MIGRATIONS } from './migrations-pending.mjs';

const MARKER = /--\s*btrim-ok:(.*?)\r?$/;
const CALL = /\bbtrim\s*\(/gi;

/**
 * `text` with every `--` and block comment blanked, line breaks kept (so line numbers still match). One pass that
 * knows quoted text: a `--` or `/*` inside '…' or "…" is text, and a `/*` inside a `--` comment opens nothing (review
 * of PR 1277, nit 1). Block comments nest, as in Postgres.
 */
export function withoutComments(text) {
  let out = '';
  let i = 0;
  const blank = (piece) => piece.replace(/[^\n]/g, ' ');
  while (i < text.length) {
    if (text.startsWith('--', i)) {
      const end = text.indexOf('\n', i);
      const stop = end < 0 ? text.length : end;
      out += blank(text.slice(i, stop));
      i = stop;
    } else if (text.startsWith('/*', i)) {
      let depth = 0;
      let j = i;
      while (j < text.length) {
        if (text.startsWith('/*', j)) {
          depth += 1;
          j += 2;
        } else if (text.startsWith('*/', j)) {
          depth -= 1;
          j += 2;
          if (depth === 0) break;
        } else j += 1;
      }
      out += blank(text.slice(i, j));
      i = j;
    } else if (text[i] === "'" || text[i] === '"') {
      const quote = text[i];
      const escapes = quote === "'" && /(?:^|[^\w])[eE]$/.test(text.slice(Math.max(0, i - 2), i));
      let j = i + 1;
      while (j < text.length) {
        if (escapes && text[j] === '\\') j += 2;
        else if (text[j] === quote && text[j + 1] === quote) j += 2;
        else if (text[j] === quote) break;
        else j += 1;
      }
      out += text.slice(i, j + 1);
      i = j + 1;
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out;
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

/** The line of `text` that holds `index`, from 1. */
export const lineOf = (text, index) => text.slice(0, index).split('\n').length;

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
 * The problems of one new migration (`file`, its `text`), one plain line each. `calls` gives the lines of the text's
 * refused calls, `words` say what is wrong with one, and `marker` reads the comment `-- <markerName> <reason>`, the
 * reason as its first group. Shared with scripts/migration-place-chain.mjs. A marker with a reason allows one flagged call on its own line, or on the first line of code after it when only comment or blank lines stand between
 * (review of PR 1277, nit 3: a marker left at the top pardoned any later call). A marker with no reason allows nothing
 * and is a problem itself. Line ends may be CRLF (nit 2).
 */
export function markedProblems(file, text, { calls, words, marker, markerName }) {
  const problems = [];
  const open = [];
  const lines = text.split(/\r?\n/);
  const codeOf = withoutComments(lines.join('\n')).split('\n');
  lines.forEach((line, index) => {
    const match = marker.exec(line);
    if (!match) return;
    if (!match[1].trim()) {
      problems.push({ line: index + 1, text: `${file}:${index + 1}: "-- ${markerName}" needs a reason after it.` });
      return;
    }
    // The marker's reach: its own line, else the next line that holds code.
    let reach = index;
    if (codeOf[index].trim() === '') {
      reach = index + 1;
      while (reach < lines.length && codeOf[reach].trim() === '') reach += 1;
    }
    open.push(reach + 1);
  });
  for (const line of calls(lines.join('\n'))) {
    const index = open.indexOf(line);
    if (index >= 0) {
      open.splice(index, 1);
      continue;
    }
    problems.push({ line, text: `${file}:${line}: ${words}` });
  }
  return problems.sort((a, b) => a.line - b.line).map((problem) => problem.text);
}

/** The one-argument btrim calls of one new migration that no marker allows, one plain line each. */
export const fileProblems = (file, text) =>
  markedProblems(file, text, {
    calls: oneArgumentCalls,
    marker: MARKER,
    markerName: 'btrim-ok:',
    words:
      `btrim() with one argument trims spaces only, but the app's .trim() also trims tab, line ` +
      `break, no-break space and the other Unicode blanks. Use private.stock_trim(x), which trims what the app ` +
      `trims (it gives '' for null, where btrim gives null, and runs for signed-in users and the service role only), ` +
      `or add "-- btrim-ok: <why spaces only is right>" at the end of its line or on the line above it.`,
  });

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
