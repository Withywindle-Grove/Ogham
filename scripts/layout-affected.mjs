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
// Visual reworks retro, finding 4 (#1576): words that went behind an ⓘ still stand in src/, so both PR 1436 and 1439
// got "none". Now comments and `*.test.*` files count neither in the diff nor in the "still holds" search; each
// sentence of a longer text is a name of its own; a sentence of three words or more that the diff removes in one place
// and adds in another is listed with "(moved)"; and a spec that holds only a part of the words as a pattern
// (`/^Nothing waiting\. XP from foes/`) matches. Within one hunk, only words that go from
// JSX text to a quoted value count as moved (`<p>…</p>` to `words="…"`): any other form looks like an edit around them.
// A component moved whole to another file looks like moved words, so it is listed.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { diffBase } from './diff-base.mjs';
import { withoutGitVariables } from './git-test-env.mjs';
import { diffWithoutComments, withoutComments } from './source-comments.mjs';

function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** A name too short or too common to point at one screen is left out. */
const MIN_LENGTH = 4;

/** The files under src/ that can hold a screen's words or classes; a picture or a font is not read. */
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|css|html|json|svg)$/;

/** A `*.test.*` file: its words are never on a screen. */
export const isTestFile = (file) => /\.test\.[^/]+$/.test(file);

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

/** Words of three or more: fewer ("Edit", "Start time") stand on many screens, so a move says nothing. */
const MOVED_WORDS = /\S\s+\S+\s+\S/;

/** Whether a line shows a name as JSX text, `<p>words</p>`. */
const asText = (line, name) => [...line.matchAll(/>([^<>{}]*)</g)].some((m) => m[1].includes(name));

/** Whether a line gives a name as a quoted value, `words="…"`, `const SAY = '…'` or `say: '…'`. */
const asValue = (line, name) => [...line.matchAll(/\w(?:\s*=\s*\{?|:)\s*(["'`])((?:\\.|(?!\1).)*)\1/g)].some((m) => unescaped(m[2]).includes(name));

/**
 * The sentences a unified diff removes in one place and adds in another (#1576): a hunk that removes them and does not
 * add them, and another that adds them and does not remove them. Words that stay in their hunk are an edit around them,
 * unless they went there from JSX text to a quoted value: that is how a line goes behind an ⓘ in place.
 */
export function movedWordsFromDiff(diff) {
  const removed = new Map();
  const added = new Map();
  // The hunks that remove a name as JSX text, and those that add it as anything but a quoted value.
  const text = new Map();
  const shown = new Map();
  const note = (target, name, at) => target.set(name, (target.get(name) ?? new Set()).add(at));
  let file = '';
  let hunk = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      const name = line.slice(4);
      if (name !== '/dev/null') file = name.replace(/^[ab]\//, '');
      continue;
    }
    if (line.startsWith('@@')) hunk++;
    const sign = line[0];
    if (sign !== '-' && sign !== '+') continue;
    const target = sign === '-' ? removed : added;
    for (const name of namesOn(line.slice(1), file)) {
      // Code between two strings on a line (`'a' ? null : 'b'`) reads as words too; it starts with a mark, not a letter.
      if (!MOVED_WORDS.test(name) || /^[?:,.;)&|+*/-]/.test(name)) continue;
      note(target, name, hunk);
      if (sign === '-' && asText(line, name)) note(text, name, hunk);
      if (sign === '+' && (!asValue(line, name) || asText(line, name))) note(shown, name, hunk);
    }
  }
  const only = (from, other) => [...from].some((at) => !other.has(at));
  const behind = (name) => [...(text.get(name) ?? [])].some((at) => added.get(name).has(at) && !shown.get(name)?.has(at));
  const apart = (name) => only(removed.get(name), added.get(name)) && only(added.get(name), removed.get(name));
  return [...removed.keys()].filter((name) => added.has(name) && (apart(name) || behind(name))).sort();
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
  for (const m of text.matchAll(/(["'`])((?:\\["'`]|(?!\1)[^\\$])+)\1/g)) {
    if (inCode(m.index)) continue;
    const words = unescaped(m[2]).trim();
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
  // Each sentence of a longer text is a name too: a rework often keeps one and moves the next (#1576).
  const sentences = names.flatMap((name) => {
    const parts = name.split(/(?<=[.!?])\s+/);
    return parts.length > 1 ? parts.filter((part) => /\S\s+\S/.test(part)) : [];
  });
  return [...names, ...sentences].filter((n) => n.length >= MIN_LENGTH);
}

/** A text as it reads on the screen: `\'` in a string and `\.` in a pattern are the bare character. */
const unescaped = (text) => text.replace(/\\([^\w\s])/g, '$1');

/**
 * The plain words, two or more, inside a spec's patterns: `/^Nothing waiting\. XP from [a-z]+/` holds
 * "Nothing waiting. XP from". A character that may be missing (`s?`) ends the words before it.
 */
export function patternWords(text) {
  const words = new Set();
  for (const m of text.matchAll(/(?<=[(,:=[|&?]\s*)\/(?![/*])((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+)\//g)) {
    const parts = m[1]
      .replace(/\[(?:\\.|[^\]\\])*\]/g, '\n')
      .replace(/(?:\\.|[^\\\n])(?:[?*]|\{[^}]*\})/g, '\n')
      .replace(/\\\w/g, '\n')
      .replace(/(?<!\\)[\^$.+()|{}*?]/g, '\n');
    for (const part of unescaped(parts).split('\n')) if (/\S\s+\S/.test(part.trim())) words.add(part.trim());
  }
  return [...words];
}

/** A spec line that waits for a toast or a status, or finds a screen by its text. */
const TOAST_LINE = /\.toast\b|getByRole\(\s*['"]status['"]|getByText\(|toHaveText\(|toContainText\(/;

/**
 * The specs that name a removed name no source file still holds.
 * @param {{tokens: string[], stillHeld: (name: string) => boolean, specs: Record<string, string>, toasts?: string[], moved?: string[]}} input
 * @returns {{spec: string, names: string[]}[]} sorted by spec
 */
export function affectedSpecs({ tokens, stillHeld, specs, toasts = [], moved = [] }) {
  // Only a name some spec holds is looked up in src/, once.
  const looked = new Map();
  const held = (name) => {
    if (!looked.has(name)) looked.set(name, stillHeld(name));
    return looked.get(name);
  };
  // A removed toast's words count even when src/ still holds them (finding 1c), but only words of two or more, on a
  // line that waits for a toast or a status, or finds text: such words alone ("Open") are on many lines that never
  // wait for a toast. "(toast)" says why it is listed.
  const kept = toasts.filter((name) => /\S\s+\S/.test(name));
  const found = [];
  for (const spec of Object.keys(specs).sort()) {
    const text = unescaped(specs[spec]);
    const patterns = patternWords(specs[spec]);
    // The spec holds the whole name, or a pattern of its own holds a part of it that src/ no longer has.
    const gone = tokens.filter((name) => (text.includes(name) && !held(name)) || patterns.some((part) => name.includes(part) && !held(part)));
    const lines = text.split('\n').filter((line) => TOAST_LINE.test(line));
    const toast = kept.filter((name) => !gone.includes(name) && lines.some((line) => line.includes(name)));
    const away = moved.filter(
      (name) =>
        !gone.includes(name) && !toast.includes(name) && (text.includes(name) || patterns.some((part) => MOVED_WORDS.test(part) && name.includes(part))),
    );
    // A sentence is not listed again beside the longer text that holds it.
    const all = [...gone, ...toast, ...away];
    const whole = (name) => !/\s/.test(name) || !all.some((other) => other !== name && other.includes(name));
    const names = [...gone.filter(whole), ...toast.filter(whole).map((name) => `${name} (toast)`), ...away.filter(whole).map((name) => `${name} (moved)`)];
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

/** Says whether a file under src/, its comments and the `*.test.*` files left out, still holds a name. */
function sourceSearch(cwd) {
  const files = readdirSync(path.join(cwd, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && SOURCE_FILE.test(entry.name) && !isTestFile(entry.name))
    .map((entry) => {
      const file = path.join(entry.parentPath, entry.name);
      return { file, text: unescaped(readFileSync(file, 'utf8')), live: undefined };
    });
  // Only a file that holds the name is parsed for its comments, once.
  return (name) =>
    files.some((entry) => {
      if (!entry.text.includes(name)) return false;
      entry.live ??= unescaped(withoutComments(readFileSync(entry.file, 'utf8'), entry.file));
      return entry.live.includes(name);
    });
}

/** The files under src/ that git does not track yet, as a diff that adds them: `git diff` leaves them out. */
function newFilesDiff(cwd) {
  const files = git(['ls-files', '-z', '--others', '--exclude-standard', '--', 'src/'], cwd).split('\0');
  return files
    .filter((file) => SOURCE_FILE.test(file) && !isTestFile(file))
    .map((file) => {
      const lines = readFileSync(path.join(cwd, file), 'utf8').split('\n');
      return [`diff --git a/${file} b/${file}`, '--- /dev/null', `+++ b/${file}`, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((line) => `+${line}`)].join('\n');
    })
    .join('\n');
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log } = {}) {
  const from = argv[0] ?? diffBase({ cwd });
  const base = argv[0] ?? git(['merge-base', 'HEAD', from], cwd).trim();
  log(`layout:affected: compared with ${from}${argv[0] ? '' : ` (where HEAD left it, ${base.slice(0, 8)})`}`);
  // The form is fixed here, whatever the person's git settings: the paths are read from it.
  const form = ['-c', 'core.quotepath=off', 'diff', '--no-ext-diff', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', '--unified=0'];
  const raw = git([...form, base, '--', 'src/', ':(exclude,glob)src/**/*.test.*'], cwd).replace(/\n$/, '');
  const diff = diffWithoutComments(`${raw}\n${newFilesDiff(cwd)}`, (side, file) => (side === 'old' ? git(['show', `${base}:${file}`], cwd) : readFileSync(path.join(cwd, file), 'utf8')));
  const found = affectedSpecs({
    tokens: tokensFromDiff(diff),
    stillHeld: sourceSearch(cwd),
    specs: layoutSpecs(cwd),
    toasts: toastWordsFromDiff(diff),
    moved: movedWordsFromDiff(diff),
  });
  if (found.length === 0) {
    log(`No layout spec or speed script names a class, test id or word this branch removed from src/ or moved in it (since ${base.slice(0, 8)}).`);
    return 0;
  }
  for (const { spec, names } of found) log(`${spec}  ${names.join(', ')}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
