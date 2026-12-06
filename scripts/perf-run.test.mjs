// Tests for the seven-device request counter's runner (scripts/perf-run.mjs; ticket #722, spec performance-store,
// Seam 3). No network, no database and no browser: the steps that build the campaign, serve the app and drive the
// browsers are stand-ins that note when they run. The real run needs a local Supabase (docs/testing.md, The request
// counter). Invented names only.
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkPerfProject, DEVICES, envFromStatus, PerfStop, readArgs, resultOf, run } from './perf-run.mjs';

const LOCAL = { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: 'pk', SUPABASE_SECRET_KEY: 'sk' };

describe('which project it runs on', () => {
  // Purpose: a local Supabase and the hosted test project are accepted, and the run knows which it is.
  it('accepts a local Supabase or a hosted project', () => {
    expect(checkPerfProject(LOCAL)).toMatchObject({ url: 'http://127.0.0.1:54321', local: true });
    expect(checkPerfProject({ ...LOCAL, VITE_SUPABASE_URL: 'https://abcdtest.supabase.co/' })).toMatchObject({ url: 'https://abcdtest.supabase.co', local: false });
  });

  // Purpose: the main project, a missing key or any other address stops the run before anything is made.
  it('refuses the main project, a missing key and other addresses', () => {
    expect(() => checkPerfProject({ ...LOCAL, VITE_SUPABASE_URL: 'https://nplkqwzjdprpgpklatji.supabase.co' })).toThrow(/main project/);
    expect(() => checkPerfProject({ ...LOCAL, SUPABASE_SECRET_KEY: '' })).toThrow(PerfStop);
    expect(() => checkPerfProject({ ...LOCAL, VITE_SUPABASE_URL: 'https://example.com' })).toThrow(/local Supabase/);
  });
});

describe('a local Supabase read from its status', () => {
  // Purpose: `supabase status -o env` gives the address and keys under the CLI's names, new or old, as CI reads them.
  it('maps the CLI names to the app settings', () => {
    expect(envFromStatus('API_URL="http://127.0.0.1:54321"\nPUBLISHABLE_KEY="pk"\nSECRET_KEY="sk"\n')).toEqual(LOCAL);
    expect(envFromStatus('API_URL="http://127.0.0.1:54321"\nANON_KEY="pk"\nSERVICE_ROLE_KEY="sk"')).toEqual(LOCAL);
  });
});

describe('the command line', () => {
  // Purpose: Chromium by default; WebKit, an output folder and a local Supabase can be asked for; anything else stops.
  it('reads --browser, --out and --local', () => {
    expect(readArgs([])).toEqual({ browser: 'chromium', out: undefined, local: false });
    expect(readArgs(['--browser', 'webkit', '--out', 'x'])).toEqual({ browser: 'webkit', out: 'x', local: false });
    expect(readArgs(['--local'])).toEqual({ browser: 'chromium', out: undefined, local: true });
    expect(() => readArgs(['--browser', 'lynx'])).toThrow(/chromium or webkit/);
    expect(() => readArgs(['--fast'])).toThrow(/Unknown option/);
  });
});

describe('the seven devices', () => {
  // Purpose: the run opens the GM and three players on the Scene, two on the Player tab and one on the Pack tab.
  it('are the GM, three Scenes, two Player tabs and one Pack', () => {
    expect(DEVICES.map((d) => d.screen)).toEqual(['gm-scene', 'players-scene', 'players-scene', 'players-scene', 'player-tab', 'player-tab', 'pack-tab']);
  });
});

const rec = (device, path, start, end, method = 'GET') => ({ device, url: `http://127.0.0.1:54321/rest/v1/${path}`, method, start, end, bytes: 10 });

describe('the phases of a run', () => {
  // Purpose: each request falls in its phase; the GM's set-up between the first open and Next turn counts nowhere.
  it('puts each request in its phase and leaves the set-up out', () => {
    const times = { openAt: Object.fromEntries(DEVICES.map((d) => [d.id, 100])), setupAt: 1000, turnAt: 2000, moveAt: 3000 };
    const records = [
      rec('scene-1', 'actors', 50, 60), // on the campaign list, before its tap
      rec('scene-1', 'actors', 150, 200),
      rec('gm', 'rpc/start_session', 1100, 1150, 'POST'), // set-up
      rec('gm', 'rpc/next_turn', 2010, 2050, 'POST'),
      rec('scene-1', 'actors', 2400, 2500),
      rec('pack-1', 'rpc/move_item', 3010, 3090, 'POST'),
      rec('player-1', 'inventory_lines', 3400, 3450),
    ];
    const result = resultOf(records, times);
    expect(result.phases.open.total).toBe(1);
    expect(result.phases.turn.total).toBe(2);
    expect(result.phases.turn.devices['scene-1'].count).toBe(1);
    expect(result.phases.move.total).toBe(2);
    expect(result.tapMs).toEqual({ turn: 40, move: 80 });
  });
});

/** Stand-in steps that note their order; `drive` gives records whose counts the test chooses. */
function standIns(calls, { failDrive = false } = {}) {
  const times = { openAt: Object.fromEntries(DEVICES.map((d) => [d.id, 0])), setupAt: 10, turnAt: 20, moveAt: 30 };
  return {
    buildWorld: async () => (calls.push('build'), { people: [] }),
    tearDown: async () => void calls.push('tear down'),
    startApp: async () => (calls.push('serve'), { url: 'http://localhost:5191/', stop: async () => void calls.push('stop serving') }),
    openDevices: async () => (calls.push('open'), { records: [rec('scene-1', 'actors', 25, 26)], close: async () => void calls.push('close') }),
    drive: async () => {
      calls.push('drive');
      if (failDrive) throw new PerfStop('never went quiet');
      return times;
    },
  };
}

describe('a run', () => {
  // Purpose: a run builds, serves, opens, drives, then closes, stops serving and removes the campaign, and writes its
  // report; with no screen moved the gate passes.
  it('runs the steps in order and writes the report', async () => {
    const calls = [];
    const out = mkdtempSync(join(tmpdir(), 'perf-'));
    const done = await run({ argv: ['--out', out], env: LOCAL, log: () => undefined, steps: standIns(calls) });
    expect(calls).toEqual(['build', 'serve', 'open', 'drive', 'close', 'stop serving', 'tear down']);
    expect(done.fails).toEqual([]);
    expect(readFileSync(join(out, 'report.md'), 'utf8')).toContain('Gate: passes (screens moved: none).');
  });

  // Purpose: a wrong project stops the run before anything is made.
  it('checks the project before anything is made', async () => {
    const calls = [];
    await expect(run({ argv: [], env: { ...LOCAL, SUPABASE_SECRET_KEY: '' }, log: () => undefined, steps: standIns(calls) })).rejects.toThrow(PerfStop);
    expect(calls).toEqual([]);
  });

  // Purpose: when the browsers fail, the campaign and its people are still removed.
  it('removes the campaign even when the drive fails', async () => {
    const calls = [];
    const out = mkdtempSync(join(tmpdir(), 'perf-'));
    await expect(run({ argv: ['--out', out], env: LOCAL, log: () => undefined, steps: standIns(calls, { failDrive: true }) })).rejects.toThrow('never went quiet');
    expect(calls).toEqual(['build', 'serve', 'open', 'drive', 'close', 'stop serving', 'tear down']);
  });
});
