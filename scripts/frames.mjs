// Saves a mockup page's frames as pictures (retro of the encounter steps loop, finding 1a). Two departures from
// approved frames passed review: no reviewer looked at a frame beside its built screen. A builder wrote this by hand
// to check its card against frame 78-4; this makes it a command the review brief uses.
//
// Usage: npm run frames -- <mockup.html> [<frame id> ...] [--out <folder>]   (styles: see below)
// Opens the page in Chromium and saves each element with a `data-frame` attribute as `<folder>/<id>.png` (default
// folder: frames/<page name>/ in the system's temp folder). With ids, only those frames. The ids are the attribute's
// values (`78-4`). A page that marks no frame, or an id it does not hold, is said, with the ids it holds.
// The ids are read from the page as drawn (many pages make their frames with a script). Chromium: PW_CHROMIUM, else
// the cloud container's (/opt/pw-browsers/chromium_headless_shell), else Playwright's own (a PC).
// Exit 0: saved. Exit 1: no frame saved (none marked, or an id not found). Exit 3: bad arguments or no browser.
//
// Styles (retro of Magic 9a, finding 1c): npm run frames -- <mockup.html> <frame id> --styles --built <url> [--selector <css>]
// Reads the face, size and weight of each piece of text in the frame and in the built screen (the app at <url>, such as
// the layout harness at http://localhost:5173/layout.html?…, from a running `npx vite`; --selector picks the piece,
// default the whole page), and prints them side by side: first the texts both hold, matched by their words, each line
// marked "≠" where face, size or weight differ; then each style (face, size, weight) only one side uses, with a
// sample. The face is the first one the element's font-family names, marked "(not loaded)" when the browser has no
// such font, as when a wrapper's family falls back. A reviewer reads the "≠" lines instead of finding them by eye.
// Exit 0: no difference. Exit 1: a difference (or the id is not on the page). Exit 3: bad arguments or no browser.
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The options from the command line, or { error }. */
export function parseArgs(argv) {
  const opts = { page: undefined, ids: [], out: undefined, styles: false, built: undefined, selector: 'body' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' || a === '--built' || a === '--selector') {
      if (!argv[i + 1]) return { error: `${a} needs a value` };
      opts[a.slice(2)] = argv[++i];
    } else if (a === '--styles') opts.styles = true;
    else if (a.startsWith('--')) return { error: `unknown option ${a}` };
    else if (!opts.page) opts.page = a;
    else opts.ids.push(a);
  }
  if (!opts.page) return { error: 'name a mockup page' };
  if (!/\.html?$/.test(opts.page)) return { error: `${opts.page} is not an HTML page` };
  if (opts.styles && (opts.ids.length !== 1 || !opts.built)) return { error: '--styles needs one frame id and --built <url>' };
  if (!opts.styles && opts.built) return { error: '--built goes with --styles' };
  opts.out ??= join(tmpdir(), 'frames', basename(opts.page).replace(/\.html?$/, ''));
  return opts;
}

/** Which frames to save: { ids } or { error } when the page marks none or lacks one asked for. */
export function pickFrames(marked, asked) {
  const unique = [...new Set(marked.filter(Boolean))];
  if (unique.length === 0) return { error: 'none' };
  const missing = asked.filter((id) => !unique.includes(id));
  if (missing.length > 0) return { error: 'missing', missing, marked: unique };
  return { ids: asked.length > 0 ? asked : unique };
}

/** The Chromium to start: PW_CHROMIUM, else the cloud container's, else Playwright's own (undefined). */
export function chromiumPath(env = process.env, exists = existsSync) {
  if (env.PW_CHROMIUM) return env.PW_CHROMIUM;
  const cloud = '/opt/pw-browsers/chromium_headless_shell';
  return exists(cloud) ? cloud : undefined;
}

/** A file name for a frame id: anything not a letter, digit, dot, dash or underscore becomes a dash. */
export const fileName = (id) => `${id.replace(/[^\w.-]+/g, '-')}.png`;

/** A style's words: "<face> <size> <weight>", the face marked when the browser has no such font. */
export const styleKey = ({ face, size, weight, loaded = true }) => `${face}${loaded ? '' : ' (not loaded)'} ${size} ${weight}`;

const norm = (text) => text.replace(/\s+/g, ' ').trim().toLowerCase();
const sample = (text) => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > 40 ? `${t.slice(0, 39)}…` : t;
};

/**
 * Compares the texts of a frame and of its built screen ([{ text, face, size, weight, loaded }] each). Returns
 * { pairs: [{ text, frame, built, differs }] for the texts both hold (first of each), frameOnly, builtOnly: the style
 * keys one side uses and the other does not, each { key, text } with a sample }.
 */
export function compareStyles(frame, built) {
  const builtByText = new Map();
  for (const item of built) if (!builtByText.has(norm(item.text))) builtByText.set(norm(item.text), item);
  const pairs = [];
  const seen = new Set();
  for (const item of frame) {
    const key = norm(item.text);
    if (seen.has(key) || !builtByText.has(key)) continue;
    seen.add(key);
    const other = builtByText.get(key);
    pairs.push({ text: sample(item.text), frame: styleKey(item), built: styleKey(other), differs: styleKey(item) !== styleKey(other) });
  }
  const keys = (items) => {
    const map = new Map();
    for (const item of items) if (!map.has(styleKey(item))) map.set(styleKey(item), sample(item.text));
    return map;
  };
  const f = keys(frame);
  const b = keys(built);
  const only = (a, z) => [...a].filter(([key]) => !z.has(key)).map(([key, text]) => ({ key, text }));
  return { pairs, frameOnly: only(f, b), builtOnly: only(b, f) };
}

/** The lines `--styles` prints for a comparison, and whether any differs. */
export function styleReport(id, { pairs, frameOnly, builtOnly }) {
  const lines = [`frames --styles: ${id} beside the built screen (face size weight).`];
  lines.push(pairs.length > 0 ? 'Texts both hold:' : 'No text is the same on both sides; compare the styles below.');
  for (const { text, frame, built, differs } of pairs) lines.push(`  ${differs ? '≠' : '='} "${text}": frame ${frame}; built ${built}`);
  if (frameOnly.length > 0) lines.push('Styles only the frame uses:', ...frameOnly.map(({ key, text }) => `  ${key}  ("${text}")`));
  if (builtOnly.length > 0) lines.push('Styles only the built screen uses:', ...builtOnly.map(({ key, text }) => `  ${key}  ("${text}")`));
  const differs = pairs.some((pair) => pair.differs) || frameOnly.length > 0 || builtOnly.length > 0;
  lines.push(differs ? 'Differences found: check each against the frame.' : 'No difference in face, size or weight.');
  return { lines, differs };
}

/** In the browser: each element under `root` with text of its own, visible, with its face, size, weight and font. */
function textStyles(root) {
  const out = [];
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!own) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || el.getClientRects().length === 0) continue;
    const face = cs.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
    const generic = /^(serif|sans-serif|monospace|system-ui|cursive|fantasy)$/.test(face);
    out.push({ text: own, face, size: cs.fontSize, weight: cs.fontWeight, loaded: generic || document.fonts.check(`${cs.fontSize} "${face}"`) });
  }
  return out;
}

/** Opens the frame and the built screen in Chromium and reads their texts' styles: { frame, built } or { error }. */
async function readStyles(page, id, built, selector) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  try {
    const tab = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await tab.goto(pathToFileURL(resolve(page)).href);
    await tab.waitForLoadState('networkidle');
    await tab.evaluate(() => document.fonts.ready);
    const marked = await tab.locator('[data-frame]').evaluateAll((els) => els.map((el) => el.getAttribute('data-frame')));
    const pick = pickFrames(marked, [id]);
    if (pick.error) return pick;
    const frame = await tab.locator(`[data-frame="${id.replace(/"/g, '\\"')}"]`).first().evaluate(textStyles);
    const app = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    await app.goto(built);
    await app.waitForLoadState('networkidle');
    await app.evaluate(() => document.fonts.ready);
    const builtStyles = await app.locator(selector).first().evaluate(textStyles);
    return { frame, built: builtStyles };
  } finally {
    await browser.close();
  }
}

/**
 * Opens the page in Chromium, reads its frames' ids, and saves those `choose(ids)` picks. Returns { saved } or the
 * pick's { error }.
 */
async function shoot(page, choose, out) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  try {
    const tab = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await tab.goto(pathToFileURL(resolve(page)).href);
    await tab.waitForLoadState('networkidle');
    await tab.evaluate(() => document.fonts.ready);
    const marked = await tab.locator('[data-frame]').evaluateAll((els) => els.map((el) => el.getAttribute('data-frame')));
    const pick = choose(marked);
    if (pick.error) return pick;
    mkdirSync(out, { recursive: true });
    const saved = [];
    for (const id of pick.ids) {
      const file = join(out, fileName(id));
      await tab.locator(`[data-frame="${id.replace(/"/g, '\\"')}"]`).first().screenshot({ path: file, animations: 'disabled' });
      saved.push(file);
    }
    return { saved };
  } finally {
    await browser.close();
  }
}

/** Runs the command; resolves to the exit code. */
export async function run(argv, { log = console.log, save = shoot, styles = readStyles } = {}) {
  const opts = parseArgs(argv);
  if (opts.error) {
    log(`frames: ${opts.error}.`);
    log('Usage: npm run frames -- <mockup.html> [<frame id> ...] [--out <folder>]');
    log('   or: npm run frames -- <mockup.html> <frame id> --styles --built <url> [--selector <css>]');
    return 3;
  }
  if (!existsSync(opts.page)) {
    log(`frames: cannot read ${opts.page}.`);
    return 3;
  }
  if (opts.styles) {
    let read;
    try {
      read = await styles(opts.page, opts.ids[0], opts.built, opts.selector);
    } catch (e) {
      log(`frames: the browser could not read the styles: ${e.message.split('\n')[0]}`);
      return 3;
    }
    if (read.error) {
      log(`frames: ${opts.page} has no frame ${opts.ids[0]}.${read.marked ? ` Its frames: ${read.marked.join(', ')}.` : ''}`);
      return 1;
    }
    const { lines, differs } = styleReport(opts.ids[0], compareStyles(read.frame, read.built));
    for (const line of lines) log(line);
    return differs ? 1 : 0;
  }
  let result;
  try {
    result = await save(opts.page, (marked) => pickFrames(marked, opts.ids), opts.out);
  } catch (e) {
    log(`frames: the browser could not save the frames: ${e.message.split('\n')[0]}`);
    return 3;
  }
  if (result.error === 'none') {
    log(`frames: ${opts.page} marks no frame with data-frame, so there is nothing to save. Take the page's own pictures`);
    log('(docs/design/mockups/index.md), or mark its frames when the page is next changed.');
    return 1;
  }
  if (result.error === 'missing') {
    log(`frames: ${opts.page} has no frame ${result.missing.join(', ')}. Its frames: ${result.marked.join(', ')}.`);
    return 1;
  }
  const { saved } = result;
  log(`frames: saved ${saved.length} frame(s) in ${opts.out}:`);
  for (const file of saved) log(`  ${file}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await run(process.argv.slice(2));
}
