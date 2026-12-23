// Tries a pack file or a bundle on the Pack bench (spec supplement-import, sp-18, I1, I6; ticket #321; docs/testing.md,
// The Pack bench). Run with `npm run bench:run -- <file.pack.json or bundle.zip>`, after `npm run bench:setup`.
// It serves this copy of the app on the computer, pointed at the TEST project, signs the bench account in, imports the
// file through the app's own Rules library in a real browser (a bundle's pictures too), opens each named screen and
// saves a picture of it in test-results/bench/. Options: `--screens preview,library,…` (scripts/bench-steps.mjs,
// SCREENS; all by default), `--out <folder>`, `--browser chromium` (WebKit by default, Safari's engine, as on an iPad).
// It refuses any project but the test one, and the browser it drives can reach no other Supabase project.
import { mkdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readPackJson } from '../src/modules/library/packFile.ts';
import { readStoredMap } from '../src/modules/library/packMaps.ts';
import { allowedRequest, BENCH_CAMPAIGN, BenchStop, checkBenchProject, loadBenchEnv, readBenchAccount, sessionKeyFor, signInBench } from './bench.mjs';
import { pickScreens, runBenchSteps } from './bench-steps.mjs';
import { watchUploads } from './bench-uploads.mjs';
import { readPackOrBundle } from './pack-bundle.mjs';

const stop = (message) => {
  throw new BenchStop(message);
};

/** The tablet in landscape, the app's first target (06). */
export const BENCH_VIEWPORT = { width: 1180, height: 820 };

/** The browsers the bench can drive, as the start-up message names them. */
const BROWSER_NAMES = { webkit: "WebKit (Safari's engine, as on an iPad)", chromium: 'Chromium (as in Chrome and Edge)' };

/** The start-up message: which browser this run uses, and how to use the other. */
export const browserMessage = (kind) => `Pack bench: using ${BROWSER_NAMES[kind]}. ${kind === 'webkit' ? 'Add --browser chromium for Chromium.' : 'Leave out --browser for WebKit.'}`;

/** What to tell the person when the browser isn't installed on this computer, else null (the error is told as it is). */
export function missingBrowserMessage(kind, error) {
  if (!/Executable doesn't exist/i.test(String(error?.message ?? error))) return null;
  const other = kind === 'webkit' ? 'chromium' : 'webkit';
  return `${BROWSER_NAMES[kind]} isn't installed on this computer. Install it with: npx playwright install ${kind} (or try --browser ${other}).`;
}

/** Launches the browser, or stops with the install command when it isn't on this computer (`type` is Playwright's). */
export async function launchBrowser(kind, type) {
  try {
    return await type.launch();
  } catch (error) {
    const problem = missingBrowserMessage(kind, error);
    if (problem) stop(problem);
    throw error;
  }
}

/** The file to try, its pack's name read as the app reads it, and the bytes as Playwright gives them to the page. */
export async function readBenchFile(path) {
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch {
    stop(`Can't read ${path}.`);
  }
  const name = basename(path);
  const opened = await readPackOrBundle(name, new Uint8Array(bytes));
  if (!opened.ok) stop(`${name}: ${opened.message}`);
  const read = readPackJson(opened.text);
  if (!read.ok) stop(`${name}: ${read.message}`);
  // The pictures the app sends from a bundle: its maps', then the art its stat blocks and people name (savePackPictures).
  const maps = read.pack.entries.filter((entry) => entry.kind === 'map').map(readStoredMap);
  const pictures = opened.picture && [...maps.map((map) => ({ ...map, map: true })), ...(read.pack.art ?? [])].map(({ id, file, map = false }) => ({ id, map, inBundle: Boolean(opened.picture(file)) }));
  return { packName: read.pack.meta.name, bundle: opened.picture !== null, pictures, file: { name, mimeType: opened.picture ? 'application/zip' : 'application/json', buffer: bytes } };
}

export function readArgs(argv) {
  const value = (flag) => {
    const at = argv.indexOf(flag);
    return at >= 0 ? (argv[at + 1] ?? '') : null;
  };
  const flagged = new Set(['--screens', '--out', '--browser'].flatMap((f) => (argv.includes(f) ? [argv[argv.indexOf(f) + 1]] : [])));
  const files = argv.filter((a) => !a.startsWith('--') && !flagged.has(a));
  if (files.length !== 1) stop('Name one pack file or bundle to try: npm run bench:run -- <file.pack.json or bundle.zip>');
  const browser = value('--browser') ?? 'webkit';
  if (!['webkit', 'chromium'].includes(browser)) stop('--browser is webkit or chromium.');
  let screens;
  try {
    screens = pickScreens(value('--screens')?.split(',').map((s) => s.trim()).filter(Boolean));
  } catch (error) {
    stop(error.message);
  }
  return { path: resolve(files[0]), screens, out: value('--out'), browser };
}

/** This copy of the app, served on the computer with only the test project's address and publishable key. */
async function startApp(project) {
  const { createServer } = await import('vite');
  // Set before the server starts: Vite lets these win over any .env file, so the main project's never reaches the app.
  process.env.VITE_SUPABASE_URL = project.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = project.key;
  const server = await createServer({ server: { port: 5190, strictPort: false }, logLevel: 'warn', clearScreen: false });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url || !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) {
    await server.close();
    stop(`The app was served at ${url ?? 'no address'}, not on this computer.`);
  }
  return { url, stop: () => server.close() };
}

/**
 * A browser with the bench account signed in (its session put where the app keeps one), at a tablet's size. Every
 * request or socket to a Supabase project other than the test one is refused and remembered.
 */
async function openBrowser(kind, project, session) {
  const playwright = await import('@playwright/test');
  const browser = await launchBrowser(kind, playwright[kind]);
  const context = await browser.newContext({ viewport: BENCH_VIEWPORT });
  const refused = [];
  const notAllowed = (url) => !allowedRequest(url.href, project.url);
  await context.route(notAllowed, (route) => {
    refused.push(route.request().url());
    return route.abort();
  });
  await context.routeWebSocket(notAllowed, (socket) => {
    refused.push(socket.url());
    return socket.close();
  });
  await context.addInitScript(
    ([key, value]) => {
      if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
    },
    [sessionKeyFor(project.url), JSON.stringify(session)],
  );
  return { page: await context.newPage(), refused, uploads: watchUploads(context), close: () => browser.close() };
}

/** The real steps; the tests give their own to check the order and that nothing starts before the checks. */
export const benchRunSteps = { readFile: readBenchFile, signIn: signInBench, startApp, openBrowser, runSteps: runBenchSteps };

export async function run({ argv, env, log = console.log, steps = benchRunSteps }) {
  const args = readArgs(argv);
  // The project and the account are checked before anything is read, served or opened.
  const project = checkBenchProject(env);
  const account = readBenchAccount(env);
  const file = await steps.readFile(args.path);
  const out = resolve(args.out ?? `test-results/bench/${new Date().toISOString().replace(/[:.]/g, '-')}`);
  mkdirSync(out, { recursive: true });
  const { session } = await steps.signIn(project, account);
  log(browserMessage(args.browser));
  const app = await steps.startApp(project);
  try {
    const browser = await steps.openBrowser(args.browser, project, session);
    try {
      const sayPictures = async () => {
        if (file.pictures) for (const line of await browser.uploads.lines(file.pictures)) log(`  ${line}`);
      };
      let result;
      try {
        result = await steps.runSteps(browser.page, { home: app.url, file: file.file, packName: file.packName, campaign: BENCH_CAMPAIGN, out, screens: args.screens });
      } catch (error) {
        // A run that stops part way still says what became of the pictures.
        await sayPictures();
        throw error;
      }
      if (browser.refused.length > 0) stop(`The app tried to reach another project, refused: ${[...new Set(browser.refused.map((u) => new URL(u).host))].join(', ')}`);
      log('');
      log(`Pack bench: ${file.packName}${file.bundle ? ' (a bundle)' : ''}`);
      if (result.namedAs) log(`  first run: the account was asked what to call it, and is now "${result.namedAs}"`);
      for (const note of result.notes) log(`  ${note}`);
      await sayPictures();
      log(`  ${result.saved.length} picture${result.saved.length === 1 ? '' : 's'} in ${out}:`);
      for (const path of result.saved) log(`    ${basename(path)}`);
      return { ...result, out };
    } finally {
      await browser.close();
    }
  } finally {
    await app.stop();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run({ argv: process.argv.slice(2), env: loadBenchEnv('bench:run') }).catch((error) => {
    console.error(`bench:run stopped: ${error instanceof BenchStop ? error.message : (error.stack ?? error)}`);
    process.exit(1);
  });
}
