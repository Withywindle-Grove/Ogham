// npm run docs:fold: folds the waiting decision lines into the decisions log (retro of loop 7b, adventure-format,
// change 1). A pull request writes its new 09 lines in its own file, docs/09-new/<branch-name>.md, never at the end of
// docs/09-decisions-log.md: GitHub ignores .gitattributes' merge=union, so every merge that added a line at 09's end made
// every other open pull request that did the same conflict with main. A docs-sync pull request runs this script: it
// appends every waiting line to 09 in date order, deletes the files and writes a new stamp as 09's last line.
//
// The stamp is a checksum of 09's dated log (from its first "## <date>" heading to the stamp). npm run docs:check
// (scripts/docs-check.mjs) fails when it no longer matches, so a line written straight into the log, anywhere, is
// caught by the commit hook and on GitHub, from the files alone (no git history, no branch name: the GitHub check job
// has neither). The Standing rulings above the log stay free to edit.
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

const STAMP = /^<!-- docs:fold stamp ([0-9a-f]{12})\b.*-->\s*$/;
const STAMP_FIND = /<!-- docs:fold stamp\b/;
const LOG_START = /^## \d{4}-\d{2}-\d{2}\b/;
const NEW_LINE = /^- (\d{4}-\d{2}-\d{2}) — \[[a-z-]+\] \S.* — \S/;
const FILE_NAME = /^[a-z0-9][a-z0-9._-]*\.md$/;
const FIX = `put new lines in ${NEW_DIR}/<branch-name>.md, never in the log itself (npm run docs:fold adds them)`;

/** The stamp line for a checksum. */
export const stampLine = (sum) => `<!-- docs:fold stamp ${sum}. New lines go in ${NEW_DIR}/<branch-name>.md, never here: npm run docs:fold adds them. -->`;

/** Splits 09 into lines with the end-of-line it uses (CRLF on a Windows checkout, LF on GitHub). */
function split(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  return { eol, lines };
}

/** The checksum of the dated log: its lines from the first "## <date>" heading, line endings and trailing blanks ignored. */
export function logSum(lines) {
  const start = lines.findIndex((line) => LOG_START.test(line));
  const log = (start < 0 ? [] : lines.slice(start)).map((line) => line.replace(/\s+$/, ''));
  while (log.length && log[log.length - 1] === '') log.pop();
  return createHash('sha256').update(log.join('\n')).digest('hex').slice(0, 12);
}

/** Problems with 09's stamp (an empty list when the log is as the last fold left it). */
export function stampProblems(text) {
  const { lines } = split(text);
  const at = lines.map((line, i) => (STAMP_FIND.test(line) ? i : -1)).filter((i) => i >= 0);
  if (at.length === 0) return [`it has no stamp line at its end (run npm run docs:fold -- --restamp on a docs-sync branch)`];
  if (at.length > 1) return [`it has ${at.length} stamp lines; keep only the last one, at the end (a merge may have kept both sides)`];
  if (at[0] !== lines.length - 1) return [`it has lines after its stamp: ${FIX}`];
  const m = STAMP.exec(lines[at[0]]);
  if (!m) return ['its stamp line is malformed (run npm run docs:fold -- --restamp on a docs-sync branch)'];
  if (m[1] !== logSum(lines.slice(0, at[0]))) return [`its dated log changed outside the fold: ${FIX}`];
  return [];
}

/** Problems with one waiting file of new lines (an empty list when it can be folded). */
export function newFileProblems(name, text) {
  if (name === NEW_DIR_README) return [];
  const problems = [];
  if (!FILE_NAME.test(name)) problems.push('its name must be the branch name in lower case with "-" for "/", ending in .md');
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let count = 0;
  lines.forEach((line, i) => {
    if (line.trim() === '') return;
    count++;
    const m = NEW_LINE.exec(line);
    if (!m) problems.push(`line ${i + 1} isn't a 09 line ("- YYYY-MM-DD — [topic] Decision — Why")`);
    else if (Number.isNaN(Date.parse(`${m[1]}T00:00:00Z`)) || new Date(`${m[1]}T00:00:00Z`).toISOString().slice(0, 10) !== m[1])
      problems.push(`line ${i + 1}: ${m[1]} isn't a real date`);
  });
  if (count === 0) problems.push('it has no lines (delete it)');
  return problems;
}

/**
 * Folds waiting files into 09's text. files: [{ name, text }]. Returns { text, problems }: with problems, text is null.
 * Only the new lines are sorted (by date, then file name, then their order in the file); the log above keeps its order
 * and its bytes. With restamp, a stale stamp is replaced instead of refused.
 */
export function fold(logText, files, { restamp = false } = {}) {
  const problems = [];
  // A restamp replaces a missing, malformed or stale stamp, but never blesses lines below it or a doubled stamp.
  const stamp = stampProblems(logText).filter((p) => !restamp || /stamp lines|lines after/.test(p));
  problems.push(...stamp.map((p) => `${LOG}: ${p}`));
  for (const file of files) for (const p of newFileProblems(file.name, file.text)) problems.push(`${NEW_DIR}/${file.name}: ${p}`);
  if (problems.length) return { text: null, problems };
  const { eol, lines } = split(logText);
  const body = STAMP_FIND.test(lines[lines.length - 1] ?? '') ? lines.slice(0, -1) : lines;
  const waiting = files
    .filter((file) => file.name !== NEW_DIR_README)
    .flatMap((file) =>
      file.text
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line, order) => ({ line: line.replace(/\s+$/, ''), date: NEW_LINE.exec(line)?.[1], file: file.name, order }))
        .filter((entry) => entry.line !== ''),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.file.localeCompare(b.file) || a.order - b.order)
    .map((entry) => entry.line);
  const folded = [...body, ...waiting];
  return { text: [...folded, stampLine(logSum(folded))].join(eol) + eol, problems: [] };
}

/** Entries of the folder that neither the fold nor the check would read (a folder, or a file not ending in .md): their lines would never reach 09. */
export function strayEntries(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || !entry.name.endsWith('.md'))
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
  out.log(restamp ? `Restamped ${LOG}.` : `Folded ${files.length} file(s) into ${LOG}; deleted them from ${NEW_DIR}/.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main('.', process.argv.slice(2)));
}
