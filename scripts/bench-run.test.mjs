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
import { readArgs, readBenchFile, run } from './bench-run.mjs';
import { pickScreens, SCREENS } from './bench-steps.mjs';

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
      return { page: {}, refused: seen.refused ?? [], close: async () => calls.push('close the browser') };
    },
    runSteps: async (_page, input) => {
      calls.push('import, then open each screen');
      seen.input = input;
      return { saved: input.screens.map((s) => `${input.out}/${s}.png`), notes: ['imported'] };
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
