// npm run docs:fold: folds the waiting decision lines into the decisions log (retro of loop 7b, adventure-format,
// change 1). A pull request writes its new 09 lines in its own file, docs/09-new/<branch-name>.md, never at the end of
// docs/09-decisions-log.md: GitHub ignores .gitattributes' merge=union, so every merge that added a line at 09's end made
// every other open pull request that did the same conflict with main. A docs-sync pull request runs this script: it
// puts every waiting line into 09 under its date's heading (the log reads newest first, one "## <date>" heading per
// date; a date with no heading gets one, above the first older date, so a new day opens at the top of the dated log),
// deletes the files and writes a new stamp as 09's last line (docs clean-up, D5, 2026-12-07).
//
// The stamp is a checksum of 09's dated log (from its first "## <date>" heading to the stamp). npm run docs:check
// (scripts/docs-check.mjs) fails when it no longer matches, so a line written straight into the log, anywhere, is
// caught by the commit hook and on GitHub, from the files alone (no git history, no branch name: the GitHub check job
// has neither). The Standing rulings above the log stay free to edit. The fold and the check also refuse a waiting line
// already in the dated log word for word (folded before: its file's deletion was not committed, or a merge kept it),
// and one quoting the stamp's text.
//
//   node scripts/fold-09.mjs            fold docs/09-new/*.md into 09 (refused if the stamp is stale)
//   node scripts/fold-09.mjs --restamp  write a fresh stamp without folding, after a reviewed fix to an old log line
//                                        (docs-sync only; .claude/README.md, Saving CI minutes)
// Node built-ins only: the docs-only lane on GitHub runs docs:check with no npm ci.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const LOG = 'docs/09-decisions-log.md';
export const NEW_DIR = 'docs/09-new';
/** The folder's own note, never folded. */
export const NEW_DIR_README = 'README.md';

const STAMP_TEXT = '<!-- docs:fold stamp';
const STAMP = /^<!-- docs:fold stamp ([0-9a-f]{12})\b.*-->\s*$/;
/** A stamp line starts with the stamp's text; a line quoting it further along is not one. */
const STAMP_FIND = /^<!-- docs:fold stamp\b/;
const LOG_START = /^## \d{4}-\d{2}-\d{2}\b/;
const DATE_HEADING = /^## (\d{4}-\d{2}-\d{2})\b/;
const NEW_LINE = /^- (\d{4}-\d{2}-\d{2}) — \[[a-z-]+\] \S.* — \S/;
const FILE_NAME = /^[a-z0-9][a-z0-9._-]*\.md$/;
/** Litter a computer or an editor leaves in a folder (a dotfile such as .DS_Store or .x.md.swp, Thumbs.db, desktop.ini, an x.md~ backup). */
const LITTER = /^\.|~$|^(thumbs\.db|desktop\.ini)$/i;
const FIX = `put new lines in ${NEW_DIR}/<branch-name>.md, never in the log itself (npm run docs:fold adds them)`;

/** The stamp line for a checksum. */
export const stampLine = (sum) => `<!-- docs:fold stamp ${sum}. New lines go in ${NEW_DIR}/<branch-name>.md, never here: npm run docs:fold adds them. -->`;

/** 09's lines, each with its own ending ('' for a last line with none), trailing blank lines dropped. */
function segments(text) {
  const segs = (text.match(/[^\n]*\n|[^\n]+$/g) ?? []).map((part) => {
    const eol = part.endsWith('\r\n') ? '\r\n' : part.endsWith('\n') ? '\n' : '';
    return { line: part.slice(0, part.length - eol.length), eol };
  });
  while (segs.length && segs[segs.length - 1].line.trim() === '') segs.pop();
  return segs;
}

/** 09's lines without their endings, trailing blank lines dropped. */
const split = (text) => segments(text).map((seg) => seg.line);

/** A waiting file's non-blank lines with their line numbers: byte-order mark, CR and trailing spaces dropped. */
function waitingLines(text) {
  return text
    .replace(/^﻿/, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line, i) => ({ line: line.replace(/\s+$/, ''), number: i + 1 }))
    .filter((entry) => entry.line.trim() !== '');
}

/** The checksum of the dated log: its lines from the first "## <date>" heading, line endings and trailing blanks ignored. */
export function logSum(lines) {
  const start = lines.findIndex((line) => LOG_START.test(line));
  const log = (start < 0 ? [] : lines.slice(start)).map((line) => line.replace(/\s+$/, ''));
  while (log.length && log[log.length - 1] === '') log.pop();
  return createHash('sha256').update(log.join('\n')).digest('hex').slice(0, 12);
}

/** The dated log's lines (from its first "## <date>" heading; stamp left out), trimmed as the checksum trims them. */
export function loggedLines(text) {
  const lines = split(text);
  const start = lines.findIndex((line) => LOG_START.test(line));
  return new Set((start < 0 ? [] : lines.slice(start)).filter((line) => !STAMP_FIND.test(line)).map((line) => line.replace(/\s+$/, '')));
}

/** Problems with 09's stamp (an empty list when the log is as the last fold left it). */
export function stampProblems(text) {
  const lines = split(text);
  const at = lines.map((line, i) => (STAMP_FIND.test(line) ? i : -1)).filter((i) => i >= 0);
  if (at.length === 0) return [`it has no stamp line at its end (run npm run docs:fold -- --restamp on a docs-sync branch)`];
  if (at.length > 1) return [`it has ${at.length} stamp lines; keep only the last one, at the end (a merge may have kept both sides)`];
  if (at[0] !== lines.length - 1) return [`it has lines after its stamp: ${FIX}`];
  const m = STAMP.exec(lines[at[0]]);
  if (!m) return ['its stamp line is malformed (run npm run docs:fold -- --restamp on a docs-sync branch)'];
  if (m[1] !== logSum(lines.slice(0, at[0]))) return [`its dated log changed outside the fold: ${FIX}`];
  return [];
}

/**
 * Problems with one waiting file of new lines (an empty list when it can be folded). logged: the dated log's lines
 * (loggedLines), so a line folded before is refused rather than logged twice.
 */
export function newFileProblems(name, text, logged = new Set()) {
  if (name === NEW_DIR_README) return [];
  const problems = [];
  if (!FILE_NAME.test(name)) problems.push('its name must be the branch name in lower case with "-" for "/", ending in .md');
  const lines = waitingLines(text);
  for (const { line, number } of lines) {
    const m = NEW_LINE.exec(line);
    if (line.includes(STAMP_TEXT)) problems.push(`line ${number} quotes the stamp's text ("${STAMP_TEXT}"): reword it, or the log could end with two stamps`);
    else if (!m) problems.push(`line ${number} isn't a 09 line ("- YYYY-MM-DD — [topic] Decision — Why")`);
    else if (Number.isNaN(Date.parse(`${m[1]}T00:00:00Z`)) || new Date(`${m[1]}T00:00:00Z`).toISOString().slice(0, 10) !== m[1])
      problems.push(`line ${number}: ${m[1]} isn't a real date`);
    else if (logged.has(line)) problems.push(`line ${number} is already in the dated log of ${LOG}, word for word: it was folded before, so delete it here`);
  }
  if (lines.length === 0) problems.push('it has no lines (delete it)');
  return problems;
}

/**
 * Folds waiting files into 09's text. files: [{ name, text }]. Returns { text, problems }: with problems, text is null.
 * Each new line goes under its date's "## <date>" heading, after the lines already there (same-day lines by file name,
 * then their order in the file). A date with no heading gets one above the first heading of an older date, or at the
 * log's end when none is older: in a log kept newest first, a new day opens at the top. The lines already in the log
 * keep their order and their bytes, each line its own ending (new lines take the ending most of the log uses). With
 * restamp, a stale stamp is replaced instead of refused.
 */
export function fold(logText, files, { restamp = false } = {}) {
  const problems = [];
  // A restamp replaces a missing, malformed or stale stamp, but never blesses lines below it or a doubled stamp.
  const stamp = stampProblems(logText).filter((p) => !restamp || /stamp lines|lines after/.test(p));
  problems.push(...stamp.map((p) => `${LOG}: ${p}`));
  const logged = loggedLines(logText);
  for (const file of files) for (const p of newFileProblems(file.name, file.text, logged)) problems.push(`${NEW_DIR}/${file.name}: ${p}`);
  if (problems.length) return { text: null, problems };
  const segs = segments(logText);
  const body = STAMP_FIND.test(segs[segs.length - 1]?.line ?? '') ? segs.slice(0, -1) : segs;
  const crlf = segs.filter((seg) => seg.eol === '\r\n').length;
  const eol = crlf > segs.filter((seg) => seg.eol === '\n').length ? '\r\n' : '\n';
  const waiting = files
    .filter((file) => file.name !== NEW_DIR_README)
    .flatMap((file) => waitingLines(file.text).map(({ line, number }) => ({ line, date: NEW_LINE.exec(line)[1], file: file.name, number })))
    .sort((a, b) => a.date.localeCompare(b.date) || a.file.localeCompare(b.file) || a.number - b.number);
  const out = body.map((seg) => ({ line: seg.line, eol: seg.eol || eol }));
  const add = (at, lines) => out.splice(at, 0, ...lines.map((line) => ({ line, eol })));
  for (const date of [...new Set(waiting.map((entry) => entry.date))]) {
    const lines = waiting.filter((entry) => entry.date === date).map((entry) => entry.line);
    const headings = out.flatMap((seg, i) => (DATE_HEADING.test(seg.line) ? [{ at: i, date: DATE_HEADING.exec(seg.line)[1] }] : []));
    const own = headings.findIndex((heading) => heading.date === date);
    if (own >= 0) {
      // Under its date's heading: after the block's last line, before the blank line that ends it.
      let end = own + 1 < headings.length ? headings[own + 1].at : out.length;
      while (end > headings[own].at + 1 && out[end - 1].line.trim() === '') end -= 1;
      add(end, lines);
      continue;
    }
    const older = headings.find((heading) => heading.date < date);
    if (older) add(older.at, [`## ${date}`, ...lines, '']);
    else add(out.length, [...(out.length && out[out.length - 1].line.trim() !== '' ? [''] : []), `## ${date}`, ...lines]);
  }
  const sum = logSum(out.map((seg) => seg.line));
  return { text: [...out, { line: stampLine(sum), eol }].map((seg) => seg.line + seg.eol).join(''), problems: [] };
}

/**
 * Entries of the folder that neither the fold nor the check would read (a folder, or a file not ending in .md): their
 * lines would never reach 09. Litter (LITTER) holds no lines and is left out, so it cannot fail every commit on the
 * machine that made it. Read from the folder, not from git, so a new file not yet added is checked too.
 */
export function strayEntries(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !LITTER.test(entry.name) && (entry.isDirectory() || !entry.name.endsWith('.md')))
    .map((entry) => `${NEW_DIR}/${entry.name}: only .md files of 09 lines belong here (a branch name's "/" becomes "-")`);
}

/** The waiting files in a folder (README.md left out); none when the folder is missing. */
export function waitingFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md') && name !== NEW_DIR_README && statSync(join(dir, name)).isFile())
    .sort()
    .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }));
}

/** Runs the fold in a repository folder: writes 09, deletes the folded files. Returns the exit code. */
export function main(root = '.', args = [], out = console) {
  const restamp = args.includes('--restamp');
  const logPath = join(root, LOG);
  const dir = join(root, NEW_DIR);
  const files = restamp ? [] : waitingFiles(dir);
  const result = fold(readFileSync(logPath, 'utf8'), files, { restamp });
  if (!restamp) result.problems.push(...strayEntries(dir));
  if (result.problems.length) {
    out.error(`Nothing was folded: ${result.problems.length} problem(s). Fix the file named at the start of each line:\n`);
    for (const p of result.problems) out.error(`- ${p}`);
    return 1;
  }
  writeFileSync(logPath, result.text);
  for (const file of files) rmSync(join(dir, file.name));
  out.log(
    restamp
      ? `Restamped ${LOG}.`
      : `Folded ${files.length} file(s) into ${LOG}; deleted them from ${NEW_DIR}/. Commit their deletions with the log, or the check refuses their lines as folded twice.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main('.', process.argv.slice(2)));
}
