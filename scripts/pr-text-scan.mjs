// The pull request text scan (retro loop 6). Ogham is public, so a pull request text or a ticket comment must hold no
// local path and no name on the private list. Reads one file; exits 1 naming each line that holds a local path or a
// listed name (the line number and the kind, never the name itself, so the output can be pasted anywhere).
// It also fails on two paperwork errors (retro of loop 7, specs B and C): a line that says a piece has no picture
// (outside a quoted ticket line, one starting with >), and more than one "Gallery pictures expected to change:" line
// (the CI reads one; scripts/ci-redraws.mjs).
//
// Usage: npm run pr-text:scan -- <file>
// The list is the private-names scan's own (scripts/check-names.mjs): GRIMOIRE_NAMES, else the denylist file.
// With no list at hand, the path check still runs and a warning says the names were not checked; in a cloud session
// (CLAUDE_CODE_REMOTE set) it fails instead, since the notes repository can be cloned beside Ogham there.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findDenylist, findNames, parseDenylist } from './check-names.mjs';
import { ANNOUNCE_LINE } from './ci-redraws.mjs';

/** What counts as a local path: a Linux home or temp folder, a Windows drive path, a Windows user folder. */
const LOCAL_PATH = /\/home\/|\/tmp\/|[A-Za-z]:\\|\\Users\\/;

/** Finds the lines of a text that hold a local path. Returns { line } entries (line numbers start at 1). */
export function findLocalPaths(text) {
  const hits = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (LOCAL_PATH.test(line)) hits.push({ line: index + 1 });
  });
  return hits;
}

/**
 * "No picture" said of a piece: the words as a whole, singular, then of, was, is, taken, yet, punctuation or the
 * line's end. So "no pictures to set" (a piece with no screen) and "no picture limit" (a database rule) pass.
 */
const NO_PICTURE = /\bno picture(?=\s+(?:of|was|is|taken|yet)\b|\s*[.,;:)]|\s*$)/i;

/** The advice each paperwork error prints after its line. */
export const ADVICE = {
  'no picture': 'take the picture into layout-screens/ or ask the driver',
  'second gallery line': `keep one "${ANNOUNCE_LINE}" line, with every picture on it; the CI reads one`,
};

/** Finds the paperwork errors of a text. Returns { line, kind } entries, kind "no picture" or "second gallery line". */
export function findPaperworkErrors(text) {
  const hits = [];
  let galleryLines = 0;
  text.split(/\r?\n/).forEach((line, index) => {
    if (/^\s*>/.test(line)) return;
    if (NO_PICTURE.test(line)) hits.push({ line: index + 1, kind: 'no picture' });
    if (line.toLowerCase().includes(ANNOUNCE_LINE.toLowerCase()) && ++galleryLines > 1) {
      hits.push({ line: index + 1, kind: 'second gallery line' });
    }
  });
  return hits;
}

/**
 * Scans a text. Returns the problems as { line, kind } entries in line order: "local path", "private name", "no
 * picture" or "second gallery line".
 */
export function scanText(text, names) {
  const problems = [
    ...findLocalPaths(text).map(({ line }) => ({ line, kind: 'local path' })),
    ...findNames(text, names).map(({ line }) => ({ line, kind: 'private name' })),
    ...findPaperworkErrors(text),
  ];
  return problems.sort((a, b) => a.line - b.line);
}

function main(argv) {
  const file = argv[0];
  if (!file || !existsSync(file)) {
    console.error('Usage: npm run pr-text:scan -- <file>   (the file must exist)');
    return 2;
  }
  const listPath = findDenylist();
  const listText = process.env.GRIMOIRE_NAMES || (listPath ? readFileSync(listPath, 'utf8') : '');
  const names = parseDenylist(listText);
  if (names.length === 0) {
    if (process.env.CLAUDE_CODE_REMOTE) {
      console.error('no private names list: in a cloud session, clone the notes repository beside Ogham');
      return 1;
    }
    console.warn('WARNING: no private list here, so names were not checked; only local paths were.');
  }
  const problems = scanText(readFileSync(file, 'utf8'), names);
  for (const { line, kind } of problems) {
    console.error(`${file}:${line}: ${kind}${ADVICE[kind] ? `: ${ADVICE[kind]}` : ''}`);
  }
  if (problems.length > 0) {
    console.error('Fix these before posting.');
    return 1;
  }
  console.log('pr-text:scan: clean.');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(main(process.argv.slice(2)));
