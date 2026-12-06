// Posts a pull request's or an issue's text after the pull request text scan (retro of 6 Dec): one command in place
// of scan-then-post, so a text that fails the scan never reaches GitHub. Ogham is public (scripts/pr-text-scan.mjs).
//
// Usage: npm run pr-text:post -- <number> <file> [--append <heading>]
// - Plain: the file becomes the body.
// - --append <heading>: the current body is fetched, "## <heading>" and the file are added at its end, and every
//   "Gallery pictures expected to change:" line is joined into one on the first one's place (the CI reads one;
//   scripts/ci-redraws.mjs). The joined body is what is scanned and posted.
// It refuses, printing the scan's findings and exiting 1, when any finding remains. It posts through `gh api` (REST,
// the issues endpoint, which holds a pull request's body too); GraphQL is refused in this project's sessions.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ANNOUNCE_LINE, announcedPictures } from './ci-redraws.mjs';
import { formatProblem, loadNames, scanText } from './pr-text-scan.mjs';

const USAGE = 'Usage: npm run pr-text:post -- <number> <file> [--append <heading>]   (the file must exist)';

/** The one place this script calls `gh`: its arguments, and text for its standard input. Returns its output. */
function realGh(args, input) {
  return execFileSync('gh', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

const isAnnouncing = (line) => line.toLowerCase().includes(ANNOUNCE_LINE.toLowerCase());

/**
 * Joins every gallery line into one, on the first one's place, keeping what stood before the words there: the union
 * of the picture names in the order first seen, or "none" when there are none. One line, or none, is left as it is.
 */
export function joinGalleryLines(text) {
  const lines = text.split('\n');
  const found = lines.filter(isAnnouncing);
  if (found.length <= 1) return text;
  const names = [...announcedPictures(found.join('\n'))];
  const first = found[0];
  const before = first.slice(0, first.toLowerCase().indexOf(ANNOUNCE_LINE.toLowerCase()));
  const joined = `${before}${ANNOUNCE_LINE} ${names.length > 0 ? names.join(', ') : 'none'}`;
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

/** The body with "## <heading>" and the file's text added at its end, its gallery lines joined into one. */
export function appendSection(body, heading, text) {
  const top = String(body ?? '').replace(/\r\n/g, '\n').replace(/\n+$/, '');
  const section = `## ${heading}\n\n${text.replace(/\r\n/g, '\n')}`;
  return joinGalleryLines(top ? `${top}\n\n${section}` : section);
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
  if (warning) error(warning);
  const endpoint = `repos/{owner}/{repo}/issues/${args.number}`;
  try {
    const text = readFileSync(args.file, 'utf8');
    const body = args.heading === undefined ? text : appendSection(gh(['api', endpoint, '--jq', '.body // ""']), args.heading, text);
    const problems = scanText(body, names);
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
