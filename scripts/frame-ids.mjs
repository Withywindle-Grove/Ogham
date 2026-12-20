// Frame ids a spec names must be marked on their mockup page (retro of Magic 9a, finding 1b). Page 84 marked 4 of its
// frames; the spec and tickets named 84-H1 and others, `npm run frames` could not open them, and the first review took
// its pictures by caption with its own script. A frame id is a page number, a dash and the frame's name (`84-H1`,
// `78-4`, `79-9-B`); its page is the mockup page whose file name starts with that number and a dash
// (docs/design/mockups/**). The id must be a `data-frame` mark there, or a `data-table` mark (a table such as 92-T).
//
// Usage: node scripts/frame-ids.mjs <base>            the lines a change adds to docs/specs/*.md against <base>
//        node scripts/frame-ids.mjs --file <file> ... every line of these files (a ticket's text saved to a file)
// Only ids whose page number has a mockup page are checked; a date such as 2026-12-10 is not an id (a number joined to
// another by a dash before or after it is left out, and so is a page range such as 55-104; a line holding
// `frame-ids: ignore` is not read). A section's id (`84-N`)
// passes when a frame under it (`84-N1`) is marked. A page that makes its marks with a script (`dataset.frame`,
// `setAttribute('data-frame', …)` or `data-frame="${…}"`) cannot be read without a browser: there the id must appear
// in the page's text, or in a script beside it, as a whole word. Exit 0: every id is marked. Exit 1: an id is not;
// it and its page are named. Exit 3: bad arguments or git failed. Part of `npm run check:quick`, on changed specs.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SPEC = /^docs\/specs\/.+\.md$/;
const MOCKUPS = 'docs/design/mockups';
// A name is digits and maybe a letter (`78-4`, `88-5b`), or one or two capitals then digits and a letter or two (`H1`, `N1b`, `A3a`, `N`), and may
// have a second such part (`79-9-B`). Not after a word, a dot, a colon or a dash (`Foo.tsx:41-56`, `0.26-0.6 s`), and
// not before a word, a dash or a decimal (review of PR 1295, finding 7): `16-Dec` is not a name.
const NAME = '(?:\\d{1,2}[a-z]?|[A-Z]{1,2}(?:\\d+[a-z]{0,2})?)';
export const ID = new RegExp(`(?<![\\w.:-])(\\d{2,3})-(${NAME}(?:-${NAME})?)(?![\\w-]|\\.\\d)`, 'g');
/** A line holding this is not read for frame ids (a time range or a line range that still reads as one). */
const IGNORE = 'frame-ids: ignore';
// A `data-table` mark (`92-T`, page 92's toast table) counts as a frame's: a table a spec builds from is named as a
// frame is (retro of Magic 9b, finding 7).
const STATIC_MARK = /data-(?:frame|table)\s*=\s*(["'])([^"'$]+)\1/g;
const SCRIPT_MARK = [/setAttribute\(\s*['"`]data-frame['"`]\s*,/, /\.dataset\.frame\s*=/, /data-frame\s*=\s*["'`]?\$\{/];

/** The frame ids a text names, each once, in order: { id, page } with the page number as written. */
export function frameIds(text) {
  const seen = new Map();
  const kept = String(text ?? '')
    .split('\n')
    .filter((line) => !line.includes(IGNORE))
    .join('\n');
  for (const match of kept.matchAll(ID)) {
    const id = `${match[1]}-${match[2]}`;
    if (!seen.has(id)) seen.set(id, { id, page: match[1] });
  }
  return [...seen.values()];
}

/** A page's marks: { ids, scripted } (scripted: some marks are made by a script, so `ids` may be short). */
export function pageMarks(text) {
  const ids = new Set([...String(text ?? '').matchAll(STATIC_MARK)].map((match) => match[2]));
  return { ids, scripted: SCRIPT_MARK.some((mark) => mark.test(text)) };
}

const wholeWord = (id) => new RegExp(`(?<![\\w-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);

/** Whether a page (its text, and the scripts beside it) marks frame `id`, or a frame under it. */
function marks(text, scripts, id) {
  const { ids: marked, scripted } = pageMarks(text);
  // A section (`84-N`) names its frames (`84-N1`, `84-N2b`), and `79-9` names `79-9-B`: one mark under it is
  // enough. `82-1` is not a section of `82-10`.
  const section = [...marked].some((mark) => {
    if (!mark.startsWith(id)) return false;
    const rest = mark.slice(id.length);
    return rest.startsWith('-') || (/[A-Za-z]$/.test(id) && /^\d/.test(rest));
  });
  return marked.has(id) || section || (scripted && (wholeWord(id).test(text) || wholeWord(id).test(scripts ?? '')));
}

/**
 * The ids among `ids` ({ id, page }) not marked on their page. `pages` maps a page number to its pages
 * ([{ path, text, scripts }], scripts being the text of the scripts beside it). An id whose number has no page is
 * not a frame id here and passes. Returns [{ id, paths }].
 */
export function unmarked(ids, pages) {
  const out = [];
  for (const { id, page } of ids) {
    const found = pages.get(page) ?? pages.get(String(Number(page)).padStart(2, '0'));
    if (!found || found.length === 0) continue;
    const allDigits = /^\d+-\d+$/.test(id);
    const ok = found.some(({ text, scripts = '' }) => {
      const { ids: marked, scripted } = pageMarks(text);
      // `12-18 minutes` reads as an id: an all-digit name counts only where the page marks all-digit frames.
      if (allDigits && !scripted && ![...marked].some((mark) => /^\d+-\d+(?:-|$)/.test(mark))) return true;
      return marks(text, scripts, id);
    });
    if (!ok) out.push({ id, paths: found.map(({ path }) => path) });
  }
  return out;
}

/**
 * Whether the scan counts `id` as a frame: its page exists, and either marks it (or, on a scripted page, names it) or
 * marks no frame at all (most older pages: there every id counts, as `81-1` must). On a page that marks frames, an id
 * it does not mark (`12-18 minutes`) is not one (review of PR 1295, finding 7 and delta finding 4).
 */
export function isMarkedFrame(id, pages = loadPages()) {
  const page = /^(\d{2,3})-/.exec(id)?.[1];
  if (!page) return false;
  const found = pages.get(page) ?? pages.get(String(Number(page)).padStart(2, '0'));
  if (!found || found.length === 0) return false;
  return found.some(({ text, scripts }) => {
    const { ids, scripted } = pageMarks(text);
    return (ids.size === 0 && !scripted) || marks(text, scripts, id);
  });
}

/** Every mockup page under docs/design/mockups, by its page number: Map<number, [{ path, text, scripts }]>. */
export function loadPages(root = MOCKUPS) {
  const pages = new Map();
  const scriptsBeside = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== 'superseded' && entry.name !== 'png' && entry.name !== 'fonts') walk(path);
        continue;
      }
      const number = /^(\d{2,3})-.+\.html?$/.exec(entry.name)?.[1];
      if (!number) continue;
      if (!scriptsBeside.has(dir)) {
        const js = readdirSync(dir).filter((name) => name.endsWith('.js'));
        scriptsBeside.set(dir, js.map((name) => readFileSync(join(dir, name), 'utf8')).join('\n'));
      }
      const list = pages.get(number) ?? [];
      list.push({ path, text: readFileSync(path, 'utf8'), scripts: scriptsBeside.get(dir) });
      pages.set(number, list);
    }
  };
  if (existsSync(root)) walk(root);
  return pages;
}

/** The lines a diff adds (`+` lines, the `+++` header aside). */
export const addedLines = (diff) =>
  String(diff ?? '')
    .split('\n')
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .map((line) => line.slice(1))
    .join('\n');

/**
 * Checks the texts ([{ label, text }]) against the pages. Returns the exit code; names each unmarked id, where it was
 * named, and its page.
 */
export function run(texts, { pages = loadPages(), log = console.log, error = console.error, github = process.env.GITHUB_ACTIONS === 'true' } = {}) {
  let checked = 0;
  let bad = 0;
  for (const { label, text } of texts) {
    const ids = frameIds(text);
    checked += ids.length;
    for (const { id, paths } of unmarked(ids, pages)) {
      bad += 1;
      error(
        `${github ? `::error file=${label}::` : ''}${label} names frame ${id}, which ${paths.join(' or ')} does not mark. ` +
          `Give that frame's outer element data-frame="${id}" (a docs-only change), so \`npm run frames\` opens it for the builders and the reviewer.`,
      );
    }
  }
  if (bad > 0) return 1;
  log(texts.length === 0 ? 'Frame ids: no spec changed.' : `Frame ids: ${checked} frame id(s) named, each marked on its page.`);
  return 0;
}

/** The changed specs' added lines against `base`, as texts for `run`; a spec git does not track is read whole. */
export function changedSpecTexts(base, paths, { git = (args) => execFileSync('git', args, { encoding: 'utf8' }), read = (p) => readFileSync(p, 'utf8') } = {}) {
  const tracked = new Set(git(['ls-files', 'docs/specs']).split('\n').filter(Boolean));
  return paths
    .filter((path) => SPEC.test(path) && existsSync(path))
    .map((path) => ({ label: path, text: tracked.has(path) ? addedLines(git(['diff', '--no-ext-diff', '-U0', base, '--', path])) : read(path) }));
}

function main(args) {
  if (args[0] === '--file') {
    const files = args.slice(1);
    if (files.length === 0 || files.some((file) => !existsSync(file))) {
      console.error('Usage: node scripts/frame-ids.mjs --file <file> ...   (each file must exist)');
      return 3;
    }
    return run(files.map((file) => ({ label: file, text: readFileSync(file, 'utf8') })));
  }
  if (args.length !== 1 || args[0].startsWith('-')) {
    console.error('Usage: node scripts/frame-ids.mjs <base>   or   node scripts/frame-ids.mjs --file <file> ...');
    return 3;
  }
  try {
    const names = execFileSync('git', ['diff', '--name-only', '--diff-filter=d', args[0]], { encoding: 'utf8' }).split('\n');
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard', 'docs/specs'], { encoding: 'utf8' }).split('\n');
    return run(changedSpecTexts(args[0], [...names, ...untracked].filter(Boolean)));
  } catch (e) {
    console.error(`Frame ids: git failed: ${e.message}`);
    return 3;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
