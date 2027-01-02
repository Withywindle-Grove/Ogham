// Which added lines no layout test draws (#1574; retro of the visual reworks, finding 1: in 11 of 14 pull requests the
// first review found, by hand, a changed screen nobody had pictured). `npm run screens:affected` lists screens, so one
// picture passes a screen that has nine other changes; this lists the lines.
//
// Usage: scripts/check-slot.sh npm run layout:undrawn [-- [<base>] [<spec> …]]
//   (base: default the remote branch HEAD was cut from, scripts/diff-base.mjs; specs: default the layout specs the
//   branch adds or changes. A first argument that is no .spec.ts file is the base. Where the branch changes a big spec
//   (layout.spec.ts holds 500 tests), name the ones to run, <spec>:<line> for one test.)
// It runs the specs in Chromium (playwright.chromium.config.ts; PW_CHROMIUM names another one), records which code ran
// on each page (scripts/layout-undrawn-record.mjs), and prints each added line of a .tsx file under src/ that never
// ran. Tests, src/testing/ and src/gallery/ are left out: no player sees them. So are lines git finds moved from
// another place: they are counted, not listed. It is a warning: it exits 0 with lines listed, 2 when it could not look.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { diffBase } from './diff-base.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const RECORDER = new URL('./layout-undrawn-record.mjs', import.meta.url).href;
const SPEC = /\.spec\.ts(?::\d+)?$/;
/** The files whose lines count: a .tsx file under src/ that a player's or the GM's screen draws (pr-text:scan reads it too). */
export const DRAWN = /^src\/(?!testing\/|gallery\/).*(?<!\.test)\.tsx$/;
/** A line that draws nothing by itself: blank, a comment, an import, or brackets and closing tags alone. */
const NOTHING = /^\s*(?:\/\/|\/\*|\*|\{\/\*|import\b|(?:<\/[\w.]*>|[\s()[\]{}<>/;,])*$)/;

/** Git's own search for moved blocks, moved lines in blue; its other marks off, so blue means only that. */
const MOVED = '\x1b[34m';
const DIFF_ARGS = [
  ...['-c', 'core.quotePath=false', '-c', 'color.diff.new=green', '-c', 'color.diff.newMoved=blue'],
  ...['diff', '-U0', '--inter-hunk-context=0', '-M', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', '--color=always'],
  ...['--ws-error-highlight=none', '--color-moved=blocks', '--color-moved-ws=allow-indentation-change'],
];

/** The added lines of a coloured `-U0` diff (DIFF_ARGS), drawn files only: { file: { line number: { text, moved } } }. */
function addedLines(diff) {
  const added = {};
  let file = null;
  let next = 0;
  let header = true;
  for (const coloured of diff.split('\n')) {
    const line = coloured.replace(/\x1b\[[\d;]*[mK]/g, '');
    if (line.startsWith('diff --git ')) header = true;
    else if (header && line.startsWith('+++ ')) file = line.startsWith('+++ b/') ? line.slice(6).replace(/\t$/, '') : null;
    else if (line.startsWith('@@ ')) {
      header = false;
      next = Number(/\+(\d+)/.exec(line)[1]);
    } else if (!header && line.startsWith('+')) {
      if (file && DRAWN.test(file)) (added[file] ??= {})[next] = { text: line.slice(1), moved: coloured.startsWith(MOVED) };
      next += 1;
    }
  }
  return added;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** The numbers of one source map segment (base64 VLQ). */
function numbersOf(segment) {
  const numbers = [];
  let value = 0;
  let shift = 0;
  for (const char of segment) {
    const digit = BASE64.indexOf(char);
    value += (digit & 31) << shift;
    if (digit & 32) shift += 5;
    else {
      numbers.push(value & 1 ? -(value >> 1) : value >> 1);
      value = 0;
      shift = 0;
    }
  }
  return numbers;
}

/** The places in served code each line of its source became: { source line: [offsets] }, from the map inside the code. */
function placesByLine(code) {
  const inline = /\/\/# sourceMappingURL=data:application\/json;(?:charset=[\w-]+;)?base64,([\w+/=]+)\s*$/.exec(code);
  if (!inline) return null;
  const { mappings } = JSON.parse(Buffer.from(inline[1], 'base64').toString('utf8'));
  const places = {};
  let lineStart = 0;
  let sourceLine = 1;
  for (const generated of mappings.split(';')) {
    let column = 0;
    for (const segment of generated.split(',').filter(Boolean)) {
      const [columns, , lines] = numbersOf(segment);
      column += columns;
      if (lines === undefined) continue;
      sourceLine += lines;
      (places[sourceLine] ??= []).push(lineStart + column);
    }
    lineStart = code.indexOf('\n', lineStart) + 1;
  }
  return places;
}

/** Whether the code at `offset` ran: the count of the smallest recorded range around it. */
function ranAt(ranges, offset) {
  let inner = null;
  for (const range of ranges) {
    if (range.startOffset > offset || offset >= range.endOffset) continue;
    if (!inner || range.endOffset - range.startOffset <= inner.endOffset - inner.startOffset) inner = range;
  }
  return inner !== null && inner.count > 0;
}

/**
 * The added lines that never ran on any page: { undrawn: [{ file, line, text, loaded }], total, moved: { file: count } }.
 * `records` are Playwright's JS coverage entries, one per file and page. `total` is the added lines that could run,
 * moved ones aside; `moved` counts the moved ones that never ran.
 */
function undrawnLines(added, records) {
  const undrawn = [];
  const moved = {};
  let total = 0;
  for (const file of Object.keys(added).sort()) {
    const pages = records.filter(({ url }) => new URL(url).pathname.slice(1) === file);
    const places = pages.length > 0 ? placesByLine(pages[0].source) : null;
    const rangesOf = pages.map(({ functions }) => functions.flatMap(({ ranges }) => ranges));
    for (const [line, { text, moved: isMoved }] of Object.entries(added[file])) {
      if (NOTHING.test(text) || (places && !places[line])) continue;
      if (!isMoved) total += 1;
      if (places && rangesOf.some((ranges) => places[line].some((offset) => ranAt(ranges, offset)))) continue;
      if (isMoved) moved[file] = (moved[file] ?? 0) + 1;
      else undrawn.push({ file, line: Number(line), text: text.trim(), loaded: pages.length > 0 });
    }
  }
  return { undrawn, total, moved };
}

/** What the list cannot show, printed under it every time. */
export const CANNOT_SEE = [
  'This list cannot see:',
  '- a change in a style sheet (.css) alone, or in a .ts file;',
  '- a line that was only removed;',
  '- a line that holds only words: read each changed sentence yourself;',
  '- a line that ran only in part, such as a condition and what it shows on one line;',
  '- whether a line that ran is in a picture: a test may run it and save no screenshot of it.',
].join('\n');

/** How each listed line is answered; pr-text:scan refuses any other answer (#2291). */
const ANSWERS =
  'Under "### Undrawn lines" in pr-text.md, answer each line "drawn: layout-screens/<name>.png" or "not visible: <reason>". A failed read, a refusal and an empty state are visible.';

/** The printed list. */
function report({ undrawn, total, moved }) {
  const lines = undrawn.map(({ file, line, text, loaded }) => {
    const short = text.length > 110 ? `${text.slice(0, 110)}…` : text;
    return `${file}:${line} ${loaded ? '' : '(no page loaded this file) '}${short}`;
  });
  if (lines.length > 0) lines.push('', ANSWERS, '');
  lines.push(`${undrawn.length} of ${total} added lines never ran in these layout specs.`);
  const counts = Object.entries(moved).map(([file, count]) => `${file} ${count}`);
  if (counts.length > 0) lines.push(`Moved lines that never ran, not listed (look for one on another screen, or behind a new condition): ${counts.join(', ')}.`);
  return [...lines, '', CANNOT_SEE].join('\n');
}

function git(args, cwd, extra = {}) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env, extra), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

/** The diff of src/ from `base` to the working tree; files not yet added to git count too, through a copy of the index. */
function sourceDiff(base, cwd, scratch) {
  const index = path.join(scratch, 'index');
  copyFileSync(path.resolve(cwd, git(['rev-parse', '--git-path', 'index'], cwd).trim()), index);
  git(['add', '--intent-to-add', '--', 'src'], cwd, { GIT_INDEX_FILE: index });
  return git([...DIFF_ARGS, base, '--', 'src'], cwd, { GIT_INDEX_FILE: index });
}

/** The layout specs the branch adds or changes, uncommitted ones included. */
function changedSpecs(base, cwd) {
  const names = [
    ...git(['diff', '--name-only', '--diff-filter=d', base, '--', 'tests/layout'], cwd).split('\n'),
    ...git(['ls-files', '--others', '--exclude-standard', '--', 'tests/layout'], cwd).split('\n'),
  ];
  return [...new Set(names)].filter((name) => SPEC.test(name)).sort();
}

/** Runs the specs with recording on, records into `out`. Returns Playwright's exit code. */
function drawSpecs(specs, cwd, out) {
  const env = withoutGitVariables(process.env, {
    UNDRAWN_OUT: out,
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import ${RECORDER}`.trim(),
  });
  delete env.CI; // with it the config retries failed tests and compares the gallery's approved WebKit pictures
  delete env.LAYOUT_BUILT; // the record knows a line by its source file, which the built pages do not name
  const cli = path.join(cwd, 'node_modules/@playwright/test/cli.js');
  const args = [cli, 'test', '-c', 'playwright.chromium.config.ts', ...specs, '--workers=2', '--trace=off', '--reporter=line'];
  return spawnSync(process.execPath, args, { cwd, env, stdio: ['ignore', 'inherit', 'inherit'] }).status;
}

/** Runs the command; returns the exit code. `draw` stands in for the browser run in a test. */
export function run(argv, { cwd = process.cwd(), log = console.log, error = console.error, draw = drawSpecs } = {}) {
  const from = argv[0] && !SPEC.test(argv[0]) ? argv[0] : null;
  const named = from ? argv.slice(1) : argv;
  const notChecked = (why) => {
    error(`layout:undrawn: not checked: ${why}`);
    return 2;
  };
  const scratch = mkdtempSync(path.join(tmpdir(), 'layout-undrawn-'));
  try {
    const against = from ?? diffBase({ cwd });
    const base = git(['merge-base', 'HEAD', against], cwd).trim();
    log(`layout:undrawn: compared with ${against} (where HEAD left it, ${base.slice(0, 8)})`);
    const added = addedLines(sourceDiff(base, cwd, scratch));
    if (Object.keys(added).length === 0) {
      log(`No added .tsx line under src/.\n\n${CANNOT_SEE}`);
      return 0;
    }
    const specs = named.length > 0 ? named : changedSpecs(base, cwd);
    if (specs.length === 0) {
      return notChecked('the branch changes no layout spec. Name the specs that draw the change: npm run layout:undrawn -- <base> <spec> …');
    }
    const missing = specs.filter((spec) => !existsSync(path.join(cwd, spec.replace(/:\d+$/, ''))));
    if (missing.length > 0) return notChecked(`no such file: ${missing.join(', ')}`);
    log(`Drawing: ${specs.join(' ')}`);
    writeFileSync(path.join(scratch, 'files.json'), JSON.stringify(Object.keys(added)));
    const status = draw(specs, cwd, scratch);
    const names = readdirSync(scratch);
    const records = names.filter((name) => name.startsWith('record-'));
    if (records.length === 0) return notChecked('the run recorded no page (its output is above).');
    const entries = records.flatMap((name) => JSON.parse(readFileSync(path.join(scratch, name), 'utf8')));
    log(`\n${report(undrawnLines(added, entries))}`);
    if (status !== 0) log('\nA layout test failed (above): a line it draws after the failure may be listed.');
    if (names.includes('lost.txt')) {
      const lost = readFileSync(path.join(scratch, 'lost.txt'), 'utf8').trim().split('\n');
      log(`\n${lost.length} page record(s) were lost, so a listed line may have been drawn. The first: ${lost[0]}`);
    }
    return 0;
  } catch (e) {
    return notChecked(e.message);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
