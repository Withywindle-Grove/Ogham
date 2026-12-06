// Posts a pull request's or an issue's text after the pull request text scan (retro of 6 Dec): one command in place
// of scan-then-post, so a text that fails the scan never reaches GitHub. Ogham is public (scripts/pr-text-scan.mjs).
//
// Usage: npm run pr-text:post -- <number> <file> [--append <heading>]
// - Plain: the file becomes the body.
// - --append <heading>: the current body is fetched, "## <heading>" and the file are added at its end, and every
//   "Gallery pictures expected to change:" line is joined into one on the first one's place (the CI reads one;
//   scripts/ci-redraws.mjs). The section goes before the body's first footer line, and the file's own footer is
//   dropped (the harness adds one after each post). A gallery line with words that are neither picture names nor
//   "none" is refused, never joined into "none". The joined body above its footer lines is scanned (the footer
//   lines are already on GitHub, and there are two of them: the attribution and the harness's), then all is posted.
// A missing private names list refuses too, in a cloud session or not: a post must not go out unchecked.
// It refuses, printing the scan's findings and exiting 1, when any finding remains. It posts through `gh api` (REST,
// the issues endpoint, which holds a pull request's body too); GraphQL is refused in this project's sessions.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ANNOUNCE_LINE, PICTURE, announcedPictures } from './ci-redraws.mjs';
import { formatProblem, isFooterLine, loadNames, scanText } from './pr-text-scan.mjs';

const USAGE = 'Usage: npm run pr-text:post -- <number> <file> [--append <heading>]   (the file must exist)';

/** The one place this script calls `gh`: its arguments, and text for its standard input. Returns its output. */
function realGh(args, input) {
  return execFileSync('gh', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

const isAnnouncing = (line) => line.toLowerCase().includes(ANNOUNCE_LINE.toLowerCase());

/**
 * The gallery lines holding a word that is neither a picture name nor "none" (marks such as `, **, a list's "-" or a
 * closing full stop aside). The CI could not read such a word, and a join would lose it.
 */
export function unreadGalleryLines(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .filter(isAnnouncing)
    .filter((line) => {
      const rest = line.slice(line.toLowerCase().indexOf(ANNOUNCE_LINE.toLowerCase()) + ANNOUNCE_LINE.length);
      return rest
        .split(/[\s,;]+/)
        .map((word) => word.replace(/^[`'"([*]+/, '').replace(/[`'")\]*:.]+$/, ''))
        .some((word) => word !== '' && word.toLowerCase() !== 'none' && !PICTURE.test(word));
    });
}

/**
 * Joins every gallery line into one, on the first one's place, keeping what stood before the words there: the union
 * of the picture names in the order first seen, or "none" when there are none. One line, or none, is left as it is.
 */
export function joinGalleryLines(text) {
  const lines = text.split('\n');
  const found = lines.filter(isAnnouncing);
  if (found.length <= 1) return text;
  const unread = unreadGalleryLines(found.join('\n'));
  if (unread.length > 0) throw new Error(`a gallery line has words that are neither picture names nor "none": ${unread[0].trim()}`);
  const names = [...announcedPictures(found.join('\n'))];
  const first = found[0];
  const at = first.toLowerCase().indexOf(ANNOUNCE_LINE.toLowerCase());
  const before = first.slice(0, at);
  const bold = first.slice(at + ANNOUNCE_LINE.length).startsWith('**') ? '**' : '';
  const joined = `${before}${ANNOUNCE_LINE}${bold} ${names.length > 0 ? names.join(', ') : 'none'}`;
  let placed = false;
  return lines
    .flatMap((line) => {
      if (!isAnnouncing(line)) return [line];
      if (placed) return [];
      placed = true;
      return [joined];
    })
    .join('\n');
}

/** A text cut at its first footer line: { main, footer } (footer '' when it has none). */
function splitFooter(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex(isFooterLine);
  if (at < 0) return { main: lines.join('\n'), footer: '' };
  return { main: lines.slice(0, at).join('\n'), footer: lines.slice(at).join('\n') };
}

/**
 * The appended body in two parts: `main`, everything above the body's first footer line with "## <heading>" and the
 * file's text (its own footer dropped) added and the gallery lines joined into one, which is what gets scanned; and
 * `footer`, the body's footer lines as GitHub holds them, kept at the end (the harness adds one after each post).
 */
function appendParts(body, heading, text) {
  const { main, footer } = splitFooter(String(body ?? ''));
  const top = main.replace(/\n+$/, '');
  const own = splitFooter(text).main.replace(/\n+$/, '');
  return { main: joinGalleryLines(`${top ? `${top}\n\n` : ''}## ${heading}\n\n${own}\n`), footer };
}

/** The body with "## <heading>" and the file's text added before its first footer line (at its end with none). */
export function appendSection(body, heading, text) {
  const { main, footer } = appendParts(body, heading, text);
  return footer ? `${main}\n${footer}` : main;
}

/** Reads the arguments: { number, file, heading } (heading undefined without --append), or null on a wrong call. */
function parseArgs(argv) {
  const [number, file, flag, heading, ...rest] = argv;
  if (!/^\d+$/.test(number ?? '') || !file || !existsSync(file) || rest.length > 0) return null;
  if (flag === undefined) return { number, file };
  if (flag !== '--append' || !heading?.trim()) return null;
  return { number, file, heading: heading.trim() };
}

/**
 * Runs the command. `deps` stand in for the world in tests: gh(args, input), names() as loadNames returns, log and
 * error. Returns the exit code: 0 posted, 1 refused or gh failed, 2 a wrong call.
 */
export function run(argv, deps = {}) {
  const { gh = realGh, names: getNames = loadNames, log = console.log, error = console.error } = deps;
  const args = parseArgs(argv);
  if (!args) {
    error(USAGE);
    return 2;
  }
  const { names, error: namesError, warning } = getNames();
  if (namesError) {
    error(namesError);
    return 1;
  }
  if (warning) {
    error(`${warning} pr-text:post posts only a checked text: put the private names list in place (GRIMOIRE_NAMES or the denylist file) and run it again; nothing was posted.`);
    return 1;
  }
  const endpoint = `repos/{owner}/{repo}/issues/${args.number}`;
  try {
    const text = readFileSync(args.file, 'utf8');
    let body = text;
    let scanned = text;
    if (args.heading !== undefined) {
      const current = gh(['api', endpoint, '--jq', '.body // ""']);
      const unread = unreadGalleryLines(`${current}\n${text}`);
      if (unread.length > 0) {
        for (const line of unread) error(`pr-text:post: a gallery line has words that are neither picture names nor "none": ${line.trim()}`);
        error('Write the line as picture names or "none"; nothing was posted.');
        return 1;
      }
      const { main, footer } = appendParts(current, args.heading, text);
      scanned = main;
      body = footer ? `${main}\n${footer}` : main;
    }
    const problems = scanText(scanned, names);
    if (problems.length > 0) {
      const label = args.heading === undefined ? args.file : `the joined body of #${args.number}`;
      for (const problem of problems) error(formatProblem(label, problem));
      error('Fix these before posting; nothing was posted.');
      return 1;
    }
    gh(['api', '-X', 'PATCH', endpoint, '--input', '-'], JSON.stringify({ body }));
    log(`pr-text:post: clean, posted to #${args.number}.`);
    return 0;
  } catch (failure) {
    error(`pr-text:post: gh failed, so nothing more was posted: ${String(failure?.stderr || failure?.message || failure).trim()}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(run(process.argv.slice(2)));
