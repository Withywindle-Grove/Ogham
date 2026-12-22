// Which layout specs still name something this branch removed or renamed (retro of fixes loop 2, finding 4). A
// layout spec finds a screen by its class, its test id or the words on it; when a diff takes one away, the specs that
// name it fail in CI, and a cloud builder runs only the specs it picked. This lists them so they run here first.
//
// Usage: npm run layout:affected [-- <base>]   (base: default the merge base with the remote branch HEAD was cut
// from, else origin/main: scripts/diff-base.mjs, menu put-away retro, change 9)
// It reads the diff of src/ from the base to the working tree, takes the classes, test ids and quoted words on its
// removed lines, keeps those no file under src/ still holds, and prints each tests/layout spec, and each speed script
// (every scripts/perf-*.mjs and scripts/bench*.mjs), that names one: "<file>  <name>, <name>". Run those specs in
// Chromium (docs/testing.md, In a cloud container); read a listed speed script's names by hand.
// Retro of the Notices loop, finding 1: a template string's literal head, before its first `${`, is a name too
// (`Made the reminder ${label}` gives "Made the reminder"), and the words of a removed toast, `show({ text: … })`,
// are kept even when src/ still holds them (a log sentence often does), and are listed with "(toast)". Only a literal
// name is seen: a name that starts with a variable (`${PLACE}, turn 2`), or a change made through an argument, is not
// listed; for the speed scripts, `perf:count` in CI's database shard 1 stays the check.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { diffBase } from './diff-base.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** A name too short or too common to point at one screen is left out. */
const MIN_LENGTH = 4;

/**
 * The names a unified diff's removed lines hold, minus those its added lines hold again: CSS classes (from a CSS
 * selector or a className), test ids, and quoted words a person reads (a string with a letter and a space, or a
 * capital first letter).
 */
export function tokensFromDiff(diff) {
  const removed = new Set();
  const added = new Set();
  let file = '';
  for (const line of diff.split('\n')) {
    // The file's name: from "--- a/…", then "+++ b/…" unless the file was deleted ("+++ /dev/null").
    if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      const name = line.slice(4);
      if (name !== '/dev/null') file = name.replace(/^[ab]\//, '');
      continue;
    }
    const sign = line[0];
    if (sign !== '-' && sign !== '+') continue;
    const target = sign === '-' ? removed : added;
    for (const name of namesOn(line.slice(1), file)) target.add(name);
  }
  return [...removed].filter((name) => !added.has(name)).sort();
}

/**
 * The words of the toasts a unified diff's removed lines show, `show({ text: … })` on one line or over several,
 * minus the toast words its added lines show again (retro of the Notices loop, finding 1c). They are kept even when
 * src/ still holds them elsewhere: a toast's words often stay in a log sentence after the toast goes.
 */
export function toastWordsFromDiff(diff) {
  const removed = new Set();
  const added = new Set();
  const open = { '-': false, '+': false };
  let file = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      const name = line.slice(4);
      if (name !== '/dev/null') file = name.replace(/^[ab]\//, '');
      continue;
    }
    if (line.startsWith('@@')) {
      open['-'] = open['+'] = false;
      continue;
    }
    const sign = line[0];
    if (sign !== '-' && sign !== '+') continue;
    const text = line.slice(1);
    const at = text.search(/\bshow\(\{/);
    let part = '';
    if (at >= 0) {
      part = text.slice(at);
      open[sign] = !/\}\)/.test(part);
    } else if (open[sign]) {
      part = text;
      if (/\}\)/.test(text)) open[sign] = false;
    }
    if (part === '') continue;
    const target = sign === '-' ? removed : added;
    for (const name of namesOn(part, file)) target.add(name);
  }
  return [...removed].filter((name) => !added.has(name)).sort();
}

/** The names on one line of a file. */
export function namesOn(text, file) {
  const names = [];
  if (file.endsWith('.css')) {
    for (const m of text.matchAll(/\.([a-z][\w-]*[\w])/g)) names.push(m[1]);
    return names.filter((n) => n.length >= MIN_LENGTH);
  }
  for (const m of text.matchAll(/className=(?:"([^"]+)"|'([^']+)'|\{`([^`]+)`\})/g)) {
    for (const part of (m[1] ?? m[2] ?? m[3]).split(/\s+/)) if (/^[a-z][\w-]+$/.test(part)) names.push(part);
  }
  // A class chosen in code: className={open ? 'sheet--open' : 'sheet'} or {cx('a', b && 'b')}.
  const inClassName = [];
  for (const m of text.matchAll(/className=\{([^}]*)\}/g)) {
    inClassName.push([m.index, m.index + m[0].length]);
    for (const q of m[1].matchAll(/["']([^"']+)["']/g)) {
      for (const part of q[1].split(/\s+/)) if (/^[a-z][\w-]+$/.test(part)) names.push(part);
    }
  }
  for (const m of text.matchAll(/data-testid=["'{`]+([\w-]+)/g)) names.push(m[1]);
  const readable = (words) => /[A-Za-z]/.test(words) && (/\s/.test(words) || /^[A-Z]/.test(words)) && !/[{}<>=;]/.test(words);
  const inCode = (index) =>
    /(?:className|data-testid)=\{?$/.test(text.slice(0, index)) || inClassName.some(([from, to]) => index > from && index < to);
  for (const m of text.matchAll(/(["'`])((?:(?!\1)[^\\$])+)\1/g)) {
    if (inCode(m.index)) continue;
    const words = m[2].trim();
    if (readable(words)) names.push(words);
  }
  // A template string's literal head, before its first `${` (retro of the Notices loop, finding 1a): most toasts are
  // template strings. Only an opening backtick starts one: an even count of backticks stands before it.
  for (const m of text.matchAll(/`([^`$\\]*)\$\{/g)) {
    if ((text.slice(0, m.index).match(/`/g) ?? []).length % 2 !== 0) continue;
    if (inCode(m.index)) continue;
    const words = m[1].trim();
    if (readable(words)) names.push(words);
  }
  // JSX text between tags: words a person reads.
  for (const m of text.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) names.push(m[1].trim());
  return names.filter((n) => n.length >= MIN_LENGTH);
}

/** A spec line that waits for a toast or a status, or finds a screen by its text. */
const TOAST_LINE = /\.toast\b|getByRole\(\s*['"]status['"]|getByText\(|toHaveText\(|toContainText\(/;

/**
 * The specs that name a removed name no source file still holds.
 * @param {{tokens: string[], stillHeld: (name: string) => boolean, specs: Record<string, string>}} input
 * @returns {{spec: string, names: string[]}[]} sorted by spec
 */
export function affectedSpecs({ tokens, stillHeld, specs, toasts = [] }) {
  // Only a name some spec holds is looked up in src/ (one git grep each).
  const texts = Object.values(specs);
  const gone = tokens.filter((name) => texts.some((text) => text.includes(name))).filter((name) => !stillHeld(name));
  // A removed toast's words count even when src/ still holds them (finding 1c), but only words of two or more, on a
  // line that waits for a toast or a status, or finds text: such words alone ("Open") are on many lines that never
  // wait for a toast. "(toast)" says why it is listed.
  const kept = toasts.filter((name) => !gone.includes(name) && /\S\s+\S/.test(name));
  const found = [];
  for (const spec of Object.keys(specs).sort()) {
    const names = gone.filter((name) => specs[spec].includes(name));
    const lines = specs[spec].split('\n').filter((line) => TOAST_LINE.test(line));
    for (const name of kept) if (lines.some((line) => line.includes(name))) names.push(`${name} (toast)`);
    if (names.length > 0) found.push({ spec, names });
  }
  return found;
}

/**
 * The speed scripts that also find a screen by its words or classes, from the names in scripts/: every perf-*.mjs
 * and every bench*.mjs, their tests left out (retro of the look of the app loop, finding 1: `perf:count` broke the
 * database shard when #902 removed the place name from the band heading, and this list did not read it; retro of the
 * Notices loop, finding 1b: the step that broke was in perf-encounter.mjs, which the list left out).
 */
export function speedScripts(names) {
  return names.filter((name) => /^(?:perf-|bench).*\.mjs$/.test(name) && !name.endsWith('.test.mjs')).sort();
}

/** The layout spec files and helpers under tests/layout, and the speed scripts, with their text. */
function layoutSpecs(cwd) {
  const specs = {};
  const dir = path.join(cwd, 'tests/layout');
  for (const name of readdirSync(dir)) {
    if (!/\.(ts|tsx|mjs)$/.test(name)) continue;
    specs[`tests/layout/${name}`] = readFileSync(path.join(dir, name), 'utf8');
  }
  for (const name of speedScripts(readdirSync(path.join(cwd, 'scripts')))) {
    specs[`scripts/${name}`] = readFileSync(path.join(cwd, 'scripts', name), 'utf8');
  }
  return specs;
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log } = {}) {
  const from = argv[0] ?? diffBase({ cwd });
  const base = argv[0] ?? git(['merge-base', 'HEAD', from], cwd).trim();
  log(`layout:affected: compared with ${from}${argv[0] ? '' : ` (where HEAD left it, ${base.slice(0, 8)})`}`);
  const diff = git(['diff', '--unified=0', base, '--', 'src/'], cwd);
  const tokens = tokensFromDiff(diff);
  const stillHeld = (name) => {
    try {
      git(['grep', '-q', '-F', '--untracked', '-e', name, '--', 'src/'], cwd);
      return true;
    } catch {
      return false;
    }
  };
  const found = affectedSpecs({ tokens, stillHeld, specs: layoutSpecs(cwd), toasts: toastWordsFromDiff(diff) });
  if (found.length === 0) {
    log(`No layout spec or speed script names a class, test id or word this branch removed from src/ (since ${base.slice(0, 8)}).`);
    return 0;
  }
  for (const { spec, names } of found) log(`${spec}  ${names.join(', ')}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
