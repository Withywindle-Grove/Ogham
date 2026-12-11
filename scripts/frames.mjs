// Saves a mockup page's frames as pictures (retro of the encounter steps loop, finding 1a). Two departures from
// approved frames passed review: no reviewer looked at a frame beside its built screen. A builder wrote this by hand
// to check its card against frame 78-4; this makes it a command the review brief uses.
//
// Usage: npm run frames -- <mockup.html> [<frame id> ...] [--out <folder>]
// Opens the page in Chromium and saves each element with a `data-frame` attribute as `<folder>/<id>.png` (default
// folder: frames/<page name>/ in the system's temp folder). With ids, only those frames. The ids are the attribute's
// values (`78-4`). A page that marks no frame, or an id it does not hold, is said, with the ids it holds.
// The ids are read from the page as drawn (many pages make their frames with a script). Chromium: PW_CHROMIUM, else
// the cloud container's (/opt/pw-browsers/chromium_headless_shell), else Playwright's own (a PC).
// Exit 0: saved. Exit 1: no frame saved (none marked, or an id not found). Exit 3: bad arguments or no browser.
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The options from the command line, or { error }. */
export function parseArgs(argv) {
  const opts = { page: undefined, ids: [], out: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') {
      if (!argv[i + 1]) return { error: '--out needs a folder' };
      opts.out = argv[++i];
    } else if (a.startsWith('--')) return { error: `unknown option ${a}` };
    else if (!opts.page) opts.page = a;
    else opts.ids.push(a);
  }
  if (!opts.page) return { error: 'name a mockup page' };
  if (!/\.html?$/.test(opts.page)) return { error: `${opts.page} is not an HTML page` };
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
export async function run(argv, { log = console.log, save = shoot } = {}) {
  const opts = parseArgs(argv);
  if (opts.error) {
    log(`frames: ${opts.error}.`);
    log('Usage: npm run frames -- <mockup.html> [<frame id> ...] [--out <folder>]');
    return 3;
  }
  if (!existsSync(opts.page)) {
    log(`frames: cannot read ${opts.page}.`);
    return 3;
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
