// Which screens a change reaches (retro of encounter loop B, finding 2). A shared part (#799's PlacePickerBody) is
// drawn by more screens than the ticket names, and nobody took a picture of the others. This follows the imports up
// from each changed component or style sheet (.tsx, .css) under src/app/ and src/ui/ to the screens that draw it, and
// prints a section a builder pastes into pr-text.md. `npm run pr-text:scan` refuses each of its lines until it names
// a picture or says "no visible change"; the reviewer's brief takes the same list.
//
// Usage: npm run screens:affected [-- <base>] [--all]   (--all: list every screen; without it, more than FOLD_AT screens
// reached only through one shared file are one line with their count)
//   (base: default the merge base with origin/main; a ticket names its
// integration branch, origin/<spec-name>, so other tickets' screens stay out)
// A screen is a .tsx file under src/app/ (or a folder in it) whose name ends in Screen, Page, Sheet, Sheets, Tab,
// Card or Dialog, or a .tsx file the shell (App.tsx, SignedIn.tsx) imports directly: GmCampaign, Characters, TopRow
// and the like (review of #922: the GM's campaign screen was dropped). A changed screen is listed as it is. From any
// other changed file the walk goes up through every file that imports it (tests, src/gallery/ and src/testing/ left
// out), stops at the first screen on each path and never climbs into the shell; a path that ends at a file nothing
// imports lists that file, src/main.tsx aside. A changed .ts file (logic, words) starts no walk: it would list most
// screens; its builder names the screens it shows on. A changed file that reaches no screen (App.css) is listed
// itself. The list is a floor, not the whole truth.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';

/** The heading of the section pr-text:scan reads (it imports this). */
export const SECTION = 'Screens affected';

const SCREEN = /^src\/app\/(?:.+\/)?[^/]+(?:Screen|Page|Sheet|Sheets|Tab|Card|Dialog)\.tsx$/;
/** The shell: what it imports directly is a screen, and the walk never climbs into it. */
const SHELL = new Set(['src/app/App.tsx', 'src/app/SignedIn.tsx']);
const SOURCE = /\.(?:ts|tsx|css)$/;
const DRAWN = /\.(?:tsx|css)$/;
const ROOT_LEFT_OUT = 'src/main.tsx';
const TEST = /\.test\.(?:ts|tsx)$/;
const START = /^src\/(?:app|ui)\//;
const IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;

/** Whether a repo-relative path is a screen by its name. */
export const isScreen = (file) => SCREEN.test(file);

/** Whether a file is a screen: by its name, or a .tsx file the shell imports directly. `up` is importers(). */
const screenIn = (up) => (file) =>
  isScreen(file) || (file.endsWith('.tsx') && !SHELL.has(file) && [...(up.get(file) ?? [])].some((by) => SHELL.has(by)));

/** The path an import names, from the importing file, matched against the known files (with or without extension). */
function resolveImport(from, spec, known) {
  const joined = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
  if (known.has(joined)) return joined;
  const bare = joined.replace(/\.(?:js|mjs|ts|tsx)$/, '');
  for (const ext of ['.ts', '.tsx', '.css']) if (known.has(bare + ext)) return bare + ext;
  for (const ext of ['/index.ts', '/index.tsx']) if (known.has(bare + ext)) return bare + ext;
  return null;
}

/**
 * Who imports whom: a map from each file to the files that import it directly. `files` is { path: text } of the
 * source files under src/ (tests and src/gallery/ already left out).
 */
export function importers(files) {
  const known = new Set(Object.keys(files));
  const up = new Map();
  for (const [file, text] of Object.entries(files)) {
    for (const match of text.matchAll(IMPORT)) {
      const target = resolveImport(file, match[1], known);
      if (!target || target === file) continue;
      if (!up.has(target)) up.set(target, new Set());
      up.get(target).add(file);
    }
  }
  return up;
}

/**
 * The screens each changed file reaches: [{ screen, from: [changed files] }], sorted by screen. Only changed .tsx and
 * .css files under src/app/ or src/ui/ (not tests) start a walk.
 */
export function affectedScreens(changed, files) {
  const up = importers(files);
  const isScreenHere = screenIn(up);
  const found = new Map();
  const add = (screen, from) => {
    if (!found.has(screen)) found.set(screen, new Set());
    found.get(screen).add(from);
  };
  for (const start of changed.filter((f) => START.test(f) && DRAWN.test(f) && !TEST.test(f) && f in files)) {
    if (isScreenHere(start)) {
      add(start, start);
      continue;
    }
    let reached = false;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      const file = queue.shift();
      const above = [...(up.get(file) ?? [])];
      if (above.length === 0 && file !== start && file !== ROOT_LEFT_OUT) {
        add(file, start);
        reached = true;
      }
      for (const next of above) {
        if (seen.has(next) || SHELL.has(next)) continue;
        seen.add(next);
        if (isScreenHere(next)) {
          add(next, start);
          reached = true;
        } else queue.push(next);
      }
    }
    // A file that reaches no screen (App.css, drawn everywhere) is listed itself, never left out.
    if (!reached) add(start, start);
  }
  return [...found.keys()].sort().map((screen) => ({ screen, from: [...found.get(screen)].sort() }));
}

/**
 * More screens than this, reached only through one shared file, are folded into one line (retro of speed at the table,
 * finding 5: #1201's text listed 50 screens "through parts.css", about 25k tokens in the spec pull request).
 */
export const FOLD_AT = 8;

/**
 * The section to paste into pr-text.md: each line waits for a picture name or "no visible change" in place of "?".
 * A shared file that reaches more than FOLD_AT screens, and no other changed file reaches them, is one line with the
 * count; `all` (the `--all` flag) lists every screen.
 */
export function section(screens, { all = false } = {}) {
  const name = (file) => path.posix.basename(file).replace(/\.tsx?$/, '');
  const only = new Map();
  if (!all) {
    for (const { screen, from } of screens) {
      if (from.length === 1 && from[0] !== screen) only.set(from[0], [...(only.get(from[0]) ?? []), screen]);
    }
  }
  const folded = new Set([...only].filter(([, list]) => list.length > FOLD_AT).map(([file]) => file));
  const lines = screens
    .filter(({ screen, from }) => !(from.length === 1 && from[0] !== screen && folded.has(from[0])))
    .map(({ screen, from }) => {
      const via = from.filter((f) => f !== screen).map(name);
      return `- ${name(screen)}${via.length > 0 ? ` (through ${via.join(', ')})` : ''}: ?`;
    });
  for (const file of [...folded].sort()) {
    lines.push(`- ${only.get(file).length} screens through ${name(file)} alone (\`npm run screens:affected -- <base> --all\` names them): ?`);
  }
  return [`### ${SECTION}`, '', ...lines].join('\n');
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8' });
}

/** The source files under src/, tests, src/gallery/ and src/testing/ left out, with their text. */
function sourceFiles(cwd) {
  const files = {};
  for (const name of readdirSync(path.join(cwd, 'src'), { recursive: true })) {
    const file = `src/${String(name).split('\\').join('/')}`;
    if (!SOURCE.test(file) || TEST.test(file) || /^src\/(?:gallery|testing)\//.test(file)) continue;
    files[file] = readFileSync(path.join(cwd, file), 'utf8');
  }
  return files;
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log } = {}) {
  const all = argv.includes('--all');
  const args = argv.filter((a) => a !== '--all');
  const base = args[0] ?? git(['merge-base', 'HEAD', 'origin/main'], cwd).trim();
  const changed = [
    ...git(['diff', '--name-only', base, '--', 'src/'], cwd).split('\n'),
    ...git(['ls-files', '--others', '--exclude-standard', '--', 'src/'], cwd).split('\n'),
  ].filter((f) => f && existsSync(path.join(cwd, f)));
  const screens = affectedScreens([...new Set(changed)], sourceFiles(cwd));
  if (screens.length === 0) {
    log(`### ${SECTION}\n\nNone: no changed .tsx or .css file under src/app/ or src/ui/ reaches a screen (since ${base}).`);
    return 0;
  }
  log(section(screens, { all }));
  log(`\nReplace each "?" with the picture's name (layout-screens/<name>.png) or "no visible change". pr-text:scan refuses a line with neither.`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
