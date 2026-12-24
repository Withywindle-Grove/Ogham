// Tests for trying a pack on the Pack bench (scripts/bench-run.mjs and scripts/bench-steps.mjs; ticket #321). Invented
// content only: the fixture pack is scripts/fixtures/m5b-creation.fixture.json, and the bundle is made here. No
// network and no browser: the steps that serve the app, sign in and drive the page are stand-ins that note when they
// run. The real browser steps are tried against the layout page in tests/layout/bench.spec.ts.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeZip } from '../src/testing/makeZip.ts';
import { BENCH_CAMPAIGN, BenchStop } from './bench.mjs';
import { browserMessage, launchBrowser, missingBrowserMessage, readArgs, readBenchFile, run } from './bench-run.mjs';
import { BENCH_NAME, pickScreens, SCREENS } from './bench-steps.mjs';

const fixture = resolve(fileURLToPath(new URL('.', import.meta.url)), 'fixtures/m5b-creation.fixture.json');
const MAIN = 'nplkqwzjdprpgpklatji';
const testEnv = {
  VITE_SUPABASE_URL: 'https://inventedtestref.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_invented',
  SUPABASE_SECRET_KEY: 'sb_secret_invented',
  SUPABASE_TEST_DB_URL: 'postgresql://postgres.inventedtestref:pw@host:5432/postgres',
  BENCH_EMAIL: 'bench@example.invalid',
  BENCH_PASSWORD: 'invented-not-a-password',
};
const out = () => mkdtempSync(join(tmpdir(), 'bench-run-'));

/** An invented bundle that names two maps and holds the picture of one. */
async function mapsBundle() {
  const image = (id) => ({ id, file: `images/${id}.png`, type: 'map', title: id, alt: 'A jetty in the reeds.', locationIds: ['reed-landing'] });
  const pack = {
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'bench-heron-isle', name: 'Heron Isle', kind: 'adventure' },
    locations: [{ id: 'reed-landing', name: 'The Reed Landing' }],
    images: [image('map-landing'), image('map-lost')],
  };
  const zip = join(out(), 'heron-isle.zip');
  writeFileSync(zip, await makeZip({ 'heron-isle/heron-isle.pack.json': JSON.stringify(pack), 'heron-isle/images/map-landing.png': new Uint8Array([1, 2, 3]) }));
  return zip;
}

/** Stand-ins for the run's steps, each noting its name when it runs, in order. */
function recorder() {
  const calls = [];
  const seen = {};
  const steps = {
    readFile: async (path) => {
      calls.push('read the file');
      return readBenchFile(path);
    },
    signIn: async (project) => {
      calls.push('sign in');
      seen.project = project;
      return { session: { access_token: 'invented' } };
    },
    startApp: async (project) => {
      calls.push('serve the app');
      seen.served = project;
      return { url: 'http://localhost:5190/', stop: async () => calls.push('stop the app') };
    },
    openBrowser: async (kind) => {
      calls.push(`open ${kind}`);
      const uploads = {
        lines: async (named) => {
          calls.push('say what became of the pictures');
          seen.named = named;
          return ['failed: map-landing: status 503'];
        },
      };
      return { page: {}, refused: seen.refused ?? [], uploads, close: async () => calls.push('close the browser') };
    },
    runSteps: async (_page, input) => {
      calls.push('import, then open each screen');
      seen.input = input;
      if (seen.stops) throw new Error(seen.stops);
      return { saved: input.screens.map((s) => `${input.out}/${s}.png`), notes: ['imported'], namedAs: seen.namedAs ?? null };
    },
  };
  return { calls, steps, seen };
}

describe('trying a file refuses any project but the test one', () => {
  // Purpose: with the main project named, nothing is read, served, signed in or opened.
  it('starts nothing on the main project', async () => {
    const { calls, steps } = recorder();
    await expect(run({ argv: [fixture, '--out', out()], env: { ...testEnv, SUPABASE_TEST_DB_URL: `postgresql://postgres.${MAIN}:pw@host/postgres` }, log: () => {}, steps })).rejects.toThrow(BenchStop);
    expect(calls).toEqual([]);
  });

  // Purpose: only the test project's address and publishable key go to the app it serves; never the secret key.
  it('serves the app with the test project only', async () => {
    const { steps, seen } = recorder();
    await run({ argv: [fixture, '--out', out()], env: testEnv, log: () => {}, steps });
    expect(seen.served.url).toBe('https://inventedtestref.supabase.co');
  });

  // Purpose: a request the browser made to another project fails the run, and the app and browser are still closed.
  it('fails when the browser tried another project, and tidies up', async () => {
    const { calls, steps, seen } = recorder();
    seen.refused = [`https://${MAIN}.supabase.co/rest/v1/packs`];
    await expect(run({ argv: [fixture, '--out', out()], env: testEnv, log: () => {}, steps })).rejects.toThrow(new RegExp(`refused: ${MAIN}`));
    expect(calls.slice(-2)).toEqual(['close the browser', 'stop the app']);
  });
});

describe('a run, in order', () => {
  // Purpose: the steps run in this order: the file, signing in, serving the app, the browser, the import and the
  // screens, then the browser closed and the app stopped.
  it('reads, signs in, serves, imports and pictures, then closes', async () => {
    const { calls, steps, seen } = recorder();
    const lines = [];
    const folder = out();
    const result = await run({ argv: [fixture, '--out', folder], env: testEnv, log: (l) => lines.push(l), steps });
    expect(calls).toEqual(['read the file', 'sign in', 'serve the app', 'open webkit', 'import, then open each screen', 'close the browser', 'stop the app']);
    expect(seen.input).toMatchObject({ home: 'http://localhost:5190/', packName: 'Invented creation sample', campaign: BENCH_CAMPAIGN, out: folder });
    expect(seen.input.screens).toEqual(SCREENS.map((s) => s.name));
    expect(result.saved).toHaveLength(SCREENS.length);
    expect(lines.join('\n')).not.toContain(testEnv.BENCH_PASSWORD);
  });

  // Purpose: a bundle (a .zip with pictures) is read as the app reads it, and goes to the page as a .zip.
  it('reads a bundle', async () => {
    const folder = out();
    const zip = join(folder, 'invented.zip');
    writeFileSync(zip, await makeZip({ 'invented/invented.pack.json': readFileSync(fixture, 'utf8'), 'invented/images/a.png': new Uint8Array([1, 2, 3]) }));
    const read = await readBenchFile(zip);
    expect(read).toMatchObject({ packName: 'Invented creation sample', bundle: true, file: { name: 'invented.zip', mimeType: 'application/zip' } });
  });

  // Purpose: a bundle's run says what became of each picture the pack names, told which of them the .zip holds (#2015).
  it("says what became of a bundle's pictures", async () => {
    const { steps, seen } = recorder();
    const lines = [];
    await run({ argv: [await mapsBundle(), '--out', out()], env: testEnv, log: (l) => lines.push(l), steps });
    expect(seen.named).toEqual([
      { id: 'map-landing', map: true, inBundle: true },
      { id: 'map-lost', map: true, inBundle: false },
    ]);
    expect(lines).toContain('  failed: map-landing: status 503');
  });

  // Purpose: a run that stops part way still says what became of the pictures, before it stops with its own reason.
  it('says it too when the run stops part way', async () => {
    const { calls, steps, seen } = recorder();
    seen.stops = 'a screen did not open';
    const lines = [];
    await expect(run({ argv: [await mapsBundle(), '--out', out()], env: testEnv, log: (l) => lines.push(l), steps })).rejects.toThrow('a screen did not open');
    expect(lines).toContain('  failed: map-landing: status 503');
    expect(calls.slice(-3)).toEqual(['say what became of the pictures', 'close the browser', 'stop the app']);
  });

  // Purpose: a pack file on its own holds no picture, so nothing is said of any.
  it('says nothing of pictures for a pack file alone', async () => {
    const { calls, steps } = recorder();
    await run({ argv: [fixture, '--out', out()], env: testEnv, log: () => {}, steps });
    expect(calls).not.toContain('say what became of the pictures');
  });

  // Purpose: a file the app can't read stops the run with the reason, before anything is served.
  it('stops on a file that is not a pack', async () => {
    const folder = out();
    const bad = join(folder, 'bad.pack.json');
    writeFileSync(bad, '{"not": "a pack"}');
    const { calls, steps } = recorder();
    await expect(run({ argv: [bad, '--out', folder], env: testEnv, log: () => {}, steps })).rejects.toThrow(/bad\.pack\.json/);
    expect(calls).toEqual(['read the file']);
  });
});

describe('the start-up message and the first-run name (#549)', () => {
  // Purpose: the run says which browser it uses, once, before the app is served or a browser opened (WebKit by default).
  it('names the browser before anything starts', async () => {
    const { calls, steps } = recorder();
    const lines = [];
    const log = (l) => {
      lines.push(l);
      calls.push('say it');
    };
    await run({ argv: [fixture, '--out', out()], env: testEnv, log, steps });
    expect(lines[0]).toBe(browserMessage('webkit'));
    expect(lines[0]).toMatch(/using WebKit/);
    expect(calls.indexOf('say it')).toBeLessThan(calls.indexOf('serve the app'));
  });

  // Purpose: with --browser chromium the message says Chromium, and how to go back to the default.
  it('names Chromium when asked for it', async () => {
    const { steps } = recorder();
    const lines = [];
    await run({ argv: [fixture, '--browser', 'chromium', '--out', out()], env: testEnv, log: (l) => lines.push(l), steps });
    expect(lines[0]).toMatch(/using Chromium/);
    expect(lines[0]).toMatch(/Leave out --browser/);
  });

  // Purpose: a browser that isn't installed is told in plain words with the command that installs it and the other
  // choice; any other launch error is left as it is.
  it('explains a browser that is not installed', () => {
    const missing = new Error("browserType.launch: Executable doesn't exist at C:\\somewhere\\chrome.exe. Please run: npx playwright install");
    expect(missingBrowserMessage('chromium', missing)).toMatch(/isn't installed.*npx playwright install chromium.*--browser webkit/);
    expect(missingBrowserMessage('webkit', missing)).toMatch(/npx playwright install webkit.*--browser chromium/);
    expect(missingBrowserMessage('webkit', new Error('the display is gone'))).toBeNull();
    // A missing system library is a different fix (`npx playwright install-deps`), so it is left as it is.
    expect(missingBrowserMessage('webkit', new Error('Host system is missing dependencies to run browsers. Please install them with: npx playwright install-deps'))).toBeNull();
  });

  // Purpose: the real launch step stops with the install command when the browser is missing, and rethrows any other error untouched.
  it('stops the launch on a missing browser, and rethrows other errors', async () => {
    const failing = (message) => ({ launch: async () => { throw new Error(message); } });
    const gone = failing("Executable doesn't exist at /somewhere/chrome");
    await expect(launchBrowser('webkit', gone)).rejects.toThrow(BenchStop);
    await expect(launchBrowser('webkit', gone)).rejects.toThrow(/npx playwright install webkit/);
    const other = launchBrowser('webkit', failing('the display is gone'));
    await expect(other).rejects.toThrow('the display is gone');
    await expect(other).rejects.not.toBeInstanceOf(BenchStop);
  });

  // Purpose: the run says in its summary when a new account was named; an account that had its name says nothing about it.
  it('reports a new account named', async () => {
    const first = recorder();
    first.seen.namedAs = BENCH_NAME;
    const lines = [];
    await run({ argv: [fixture, '--out', out()], env: testEnv, log: (l) => lines.push(l), steps: first.steps });
    expect(lines.join('\n')).toContain('first run: the account was asked what to call it, and is now "Pack bench"');

    const again = recorder();
    const quiet = [];
    await run({ argv: [fixture, '--out', out()], env: testEnv, log: (l) => quiet.push(l), steps: again.steps });
    expect(quiet.join('\n')).not.toContain('first run');
  });
});

describe('the named screens', () => {
  // Purpose: the screens named come in the bench's own order, all of them when none is named, and an unknown one is refused.
  it('picks screens in order and refuses an unknown one', () => {
    expect(pickScreens()).toEqual(['preview', 'library', 'browse', 'campaign', 'rules', 'players']);
    expect(pickScreens(['players', 'preview'])).toEqual(['preview', 'players']);
    expect(() => pickScreens(['sheet'])).toThrow(/Unknown screen: sheet/);
  });

  // Purpose: one file is named, and --screens and --browser are read from the line.
  it('reads the command line', () => {
    expect(readArgs(['x.zip', '--screens', 'library,players', '--browser', 'chromium'])).toMatchObject({ screens: ['library', 'players'], browser: 'chromium' });
    expect(() => readArgs([])).toThrow(/Name one pack file/);
    expect(() => readArgs(['a.zip', 'b.zip'])).toThrow(/Name one pack file/);
    expect(() => readArgs(['a.zip', '--browser', 'firefox'])).toThrow(/webkit or chromium/);
  });
});
