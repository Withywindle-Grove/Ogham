// Every frame a spec's layout-suite seam names has a layout check (retro of Magic 9b, finding 4). The spec
// docs/specs/magic-tab-memorise-and-pray.md named 84-R3, R4 and R4b on its "Seam C, the layout suite" line, no
// tests/layout spec pictured them, and the first review rated it Important 3.
//
// The seam line: a line whose bold lead starts with "Seam" (a seam's name, so not the "**Seams** (agreed …" line) and
// whose words name the "layout suite" (`- **Seam C, the layout suite** (WebKit): …`, `- **Seam C, the real browser**
// (WebKit layout suite): …`). A bullet seam is its bullet alone, with the lines indented under it; a paragraph seam
// (`**Seam 3: the real-browser layout suite** (…).` then its bullets) reads on to the next blank line or heading.
// Its frame ids are the full ids (`84-R1`, as scripts/frame-ids.mjs reads them) and the short forms written after one,
// joined by a comma, "and" or "to" (`84-R1, R2, R4b and RP1`; `N1 to N3` fills the range). Only ids whose page number
// has a mockup page count. Each must be named in some `tests/layout/**/*.spec.ts`: a picture name or any string that
// holds the id as a whole word (`84-R3-spell-save-sheet-1180-light.png` names 84-R3; 84-R4b does not name 84-R4); a
// section's id (`84-N`) passes when a frame under it is named. Or the spec holds a line
// `frames: no-layout <id> <reason>` (a reason is needed).
//
// Usage: node scripts/layout-frames.mjs <spec> ...   these specs
//        node scripts/layout-frames.mjs --all        every docs/specs/*.md
// Exit 0: every seam frame has a layout check. Exit 1: each missing id is named, with its spec. Exit 3: bad arguments.
// Part of `npm run check:quick`: on the changed specs, and on the spec named after the branch (an integration branch
// is named after its spec, `<spec-name>`, ib-1).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ID, loadPages } from './frame-ids.mjs';

const SPECS = 'docs/specs';
const LAYOUT = 'tests/layout';
const SEAM = /^\s*(?:[-*]\s+)?\*\*Seam(?!s)\b[^*]*\*\*/;
const SUITE = /layout suite/i;
const SHORT = /(\s*,\s*(?:and\s+)?|\s+and\s+|\s+to\s+)([A-Z]{1,2}\d+[a-z]{0,2})(?![\w-])/y;
const NO_LAYOUT = /frames:\s*no-layout\s+(\d{2,3}-[\w-]+)\s+[^\s`]/g;
const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text of a spec's layout-suite seam (each such seam, joined by a newline); '' when it has none. */
export function seamText(spec) {
  const lines = String(spec ?? '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!SEAM.test(lines[i]) || !SUITE.test(lines[i])) continue;
    const bullet = /^\s*[-*]\s/.test(lines[i]);
    const block = [lines[i]];
    for (let j = i + 1; j < lines.length; j += 1) {
      const line = lines[j];
      if (line.trim() === '' || /^#/.test(line) || SEAM.test(line)) break;
      if (bullet && !/^\s{2,}\S/.test(line)) break;
      block.push(line);
    }
    out.push(block.join('\n'));
  }
  return out.join('\n');
}

/** `from` to `to` (`N1`, `N3`) as each name between them, both kept; [to] when they are not a range of one letter. */
function range(from, to) {
  const a = /^([A-Z]{1,2})(\d+)$/.exec(from);
  const b = /^([A-Z]{1,2})(\d+)$/.exec(to);
  if (!a || !b || a[1] !== b[1] || Number(b[2]) <= Number(a[2]) || Number(b[2]) - Number(a[2]) > 20) return [to];
  return Array.from({ length: Number(b[2]) - Number(a[2]) }, (_, k) => `${a[1]}${Number(a[2]) + k + 1}`);
}

/** The frame ids a seam's text names, each once, in order, the short forms after a full id read as its page's. */
export function seamFrameIds(text) {
  const ids = [];
  const add = (id) => {
    if (!ids.includes(id)) ids.push(id);
  };
  const source = String(text ?? '');
  let last = null;
  for (const match of source.matchAll(new RegExp(ID.source, 'g'))) {
    const [page, name] = [match[1], match[2]];
    const between = last ? source.slice(last.end, match.index) : '';
    const names = last && last.page === page && /^\s+to\s+$/.test(between) ? range(last.name, name) : [name];
    for (const one of names) add(`${page}-${one}`);
    let end = match.index + match[0].length;
    let previous = name;
    SHORT.lastIndex = end;
    for (let short = SHORT.exec(source); short; short = SHORT.exec(source)) {
      const shorts = /to/.test(short[1]) ? range(previous, short[2]) : [short[2]];
      for (const one of shorts) add(`${page}-${one}`);
      previous = short[2];
      end = SHORT.lastIndex;
    }
    last = { page, name: previous, end };
  }
  return ids;
}

/** The ids a spec's `frames: no-layout <id> <reason>` lines let pass. */
export function noLayoutIds(spec) {
  return new Set([...String(spec ?? '').matchAll(NO_LAYOUT)].map((match) => match[1]));
}

/** Whether the layout specs' text names `id`, or (for a section such as `84-N`) a frame under it. */
function named(id, text) {
  const section = /^\d{2,3}-[A-Z]{1,2}$/.test(id);
  return new RegExp(`(?<![\\w-])${esc(id)}${section ? '(?:\\d|(?![A-Za-z0-9]))' : '(?![A-Za-z0-9])'}`).test(text);
}

/**
 * The seam frames of a spec's text that no layout spec names and no no-layout line lets pass. `pages` holds the page
 * numbers that have a mockup page (a Set, or loadPages' Map); `tests` the layout specs, [{ path, text }].
 */
export function checkSpec(spec, { pages = loadPages(), tests = loadTests() } = {}) {
  const text = tests.map((test) => test.text).join('\n');
  const passed = noLayoutIds(spec);
  return seamFrameIds(seamText(spec)).filter((id) => pages.has(id.split('-')[0]) && !passed.has(id) && !named(id, text));
}

/** Every layout spec under tests/layout: [{ path, text }]. */
export function loadTests(root = LAYOUT) {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.spec.ts')) out.push({ path, text: readFileSync(path, 'utf8') });
    }
  };
  if (existsSync(root)) walk(root);
  return out;
}

/** The specs check:quick reads: the changed ones that exist, and `docs/specs/<branch>.md` when it exists. */
export function specsFor(paths, branch, exists = existsSync) {
  const specs = paths.filter((path) => /^docs\/specs\/[^/]+\.md$/.test(path) && exists(path));
  const own = `${SPECS}/${branch}.md`;
  if (branch && exists(own) && !specs.includes(own)) specs.push(own);
  return specs;
}

/** Checks the specs ([{ label, text }]). Returns the exit code; names each missing id and its spec. */
export function run(texts, { pages = loadPages(), tests = loadTests(), log = console.log, error = console.error, github = process.env.GITHUB_ACTIONS === 'true' } = {}) {
  let checked = 0;
  let bad = 0;
  for (const { label, text } of texts) {
    checked += seamFrameIds(seamText(text)).length;
    for (const id of checkSpec(text, { pages, tests })) {
      bad += 1;
      error(
        `${github ? `::error file=${label}::` : ''}${label}: frame ${id} is on the layout suite's seam line, but no ${LAYOUT} spec names it. ` +
          `Picture it in a layout spec (a picture name or a string holding the id), or add the line \`frames: no-layout ${id} <reason>\` to the spec.`,
      );
    }
  }
  if (bad > 0) return 1;
  log(texts.length === 0 ? 'Layout seam frames: no spec to read.' : `Layout seam frames: ${checked} frame id(s) on ${texts.length} spec(s), each with a layout check.`);
  return 0;
}

function main(args) {
  let files = args;
  if (args.length === 1 && args[0] === '--all') files = readdirSync(SPECS).filter((name) => name.endsWith('.md')).map((name) => `${SPECS}/${name}`);
  if (files.length === 0 || files.some((file) => file.startsWith('-') || !existsSync(file))) {
    console.error('Usage: node scripts/layout-frames.mjs <spec> ...   or   node scripts/layout-frames.mjs --all   (each spec must exist)');
    return 3;
  }
  return run(files.map((file) => ({ label: file, text: readFileSync(file, 'utf8') })));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
