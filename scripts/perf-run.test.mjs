// Tests for the seven-device request counter's runner (scripts/perf-run.mjs; ticket #722, spec performance-store,
// Seam 3). No network, no database and no browser: the steps that build the campaign, serve the app and drive the
// browsers are stand-ins that note when they run. The real run needs a local Supabase (docs/testing.md, The request
// counter). Invented names only.
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { FirstReads, WHOLE_WAIT } from '../src/core/storeFirst.ts';
import { timeCallers } from './perf-read-time.mjs';
import { activity, QUIET_MS } from './perf-app.mjs';
import { checkPerfProject, DEVICES, envFromStatus, firstLines, nameAsThemselves, PerfStop, readArgs, resultOf, run, STOPPED_DIR } from './perf-run.mjs';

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

/** A stand-in database for one signed-in person: notes the profile update and answers with the named_at it is given. */
function profileDb(namedAt, calls) {
  return {
    from: (table) => ({
      update: (values) => ({
        eq: (column, id) => ({
          select: async (columns) => {
            calls.push({ table, values, column, id, columns });
            return { data: [{ named_at: namedAt }], error: null };
          },
        }),
      }),
    }),
  };
}

describe('each person names themselves', () => {
  // Purpose: each person saves their own name with their own session, so the app shows Your campaigns, not "What
  // should we call you?" (the first CI run stopped there: a name set with the secret key never counts as chosen).
  it('saves the name as the person and accepts a name that counts as chosen', async () => {
    const calls = [];
    await nameAsThemselves(profileDb('2026-12-07T00:00:00Z', calls), { id: 'u1', name: 'Sam' });
    expect(calls).toEqual([{ table: 'profiles', values: { display_name: 'Sam' }, column: 'id', id: 'u1', columns: 'named_at' }]);
  });

  // Purpose: a name that still doesn't count as chosen stops the run before the browsers open, saying why.
  it('stops when the name does not count as chosen', async () => {
    await expect(nameAsThemselves(profileDb(null, []), { id: 'u1', name: 'Sam' })).rejects.toThrow(/What should we call you/);
  });
});

describe('the first lines of a page', () => {
  // Purpose: a stopped run prints a few lines of each page's text, blank lines left out.
  it('keeps the first lines that have text', () => {
    expect(firstLines('Your campaigns\n\n  Opening…  \nA\nB', 3)).toEqual(['Your campaigns', 'Opening…', 'A']);
    expect(firstLines(undefined)).toEqual([]);
  });
});

const rec = (device, path, start, end, method = 'GET') => ({ device, url: `http://127.0.0.1:54321/rest/v1/${path}`, method, start, end, bytes: 10 });

describe('when a device is quiet (#739)', () => {
  // Purpose: a device is quiet once it has nothing in flight and nothing began or ended for the quiet time, whatever
  // another device is doing; all the devices are quiet only when each is. The Scene's clock starts at a quiet Player
  // tab this way, so its landing reads never count as the Scene's.
  it('tells one quiet device from a busy one, and all of them from each', () => {
    let clock = 0;
    const busy = activity(() => clock);
    busy.began('scene-1');
    busy.began('gm');
    clock = 100;
    busy.ended('scene-1');
    expect(busy.quiet(1500, 'scene-1')).toBe(false); // ended only now
    clock = 1600;
    expect(busy.quiet(1500, 'scene-1')).toBe(true);
    expect(busy.quiet(1500, 'gm')).toBe(false); // still in flight
    expect(busy.quiet(1500)).toBe(false);
    expect(busy.inFlight('gm')).toBe(1);
    busy.ended('gm');
    clock = 3100;
    expect(busy.quiet(1500)).toBe(true);
    expect(busy.inFlight()).toBe(0);
  });

  // Purpose: a device that waits as long as the app may before it reads the whole Scene again is not quiet yet, so that
  // read never counts in the next step (PR 2747's run: 7 requests on Next turn for the Pack tab, where it sends 6).
  it('waits for the whole read that the app holds back the longest', async () => {
    vi.useFakeTimers();
    const longest = vi.spyOn(Math, 'random').mockReturnValue(0.999999);
    try {
      const busy = activity();
      let wholeReads = 0;
      const answers = async () => {
        busy.began('pack-1');
        await new Promise((r) => setTimeout(r, 100));
        busy.ended('pack-1');
        return { tick: 2, placeAt: 1, restAt: 2, sent: {} }; // something but the clock and the place changed
      };
      const host = { wholeOut: () => false, tapWaits: () => false, readWhole: () => (wholeReads += 1), out: () => {}, refused: () => {}, show: () => {}, complete: () => {} };
      const reads = { now: answers, moved: answers, over: () => ({ value: {}, kept: {}, lacks: false }), keep: () => {} };
      const device = new FirstReads(reads, {}, 'c1', host);
      device.over({ value: {}, tick: 1, kept: {} });
      expect(device.takes(2)).toBe(true);
      while (!busy.quiet(QUIET_MS)) await vi.advanceTimersByTimeAsync(100);
      expect(wholeReads).toBe(1);
      expect(QUIET_MS).toBeGreaterThanOrEqual(WHOLE_WAIT.most + 500); // room for a slow runner
    } finally {
      longest.mockRestore();
      vi.useRealTimers();
    }
  });
});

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

  // Purpose (ST1 #1198): the screens opened again after the move are timed only, so their requests count in no phase,
  // and the timed steps' measures reach the result.
  it('counts the opens again in no phase and carries the measures', () => {
    const shown = [{ step: 'reopen', words: 'Opened again', kind: 'reopen', device: 'gm', screen: 'gm-scene', ms: 90 }];
    const times = { openAt: Object.fromEntries(DEVICES.map((d) => [d.id, 100])), setupAt: 1000, turnAt: 2000, moveAt: 3000, reopenAt: 4000, shown };
    const records = [rec('pack-1', 'rpc/move_item', 3010, 3090, 'POST'), rec('gm', 'actors', 4100, 4200), rec('gm', 'events', 4300, 4400)];
    const result = resultOf(records, times);
    expect(result.phases.move.total).toBe(1);
    expect(result.shown).toEqual(shown);
  });

  // Purpose (review of PR 972, nit 2): the dungeon taps come after every counted phase: the tick counts from its start
  // to the change of squares, that from its start to their end, and neither in the move; a run that could not make
  // them carries why.
  it('counts the dungeon taps apart, after the counted phases, or says why they were not made', () => {
    const dungeon = { tickAt: 5000, squaresAt: 6000, endAt: 7000 };
    const times = { openAt: Object.fromEntries(DEVICES.map((d) => [d.id, 100])), setupAt: 1000, turnAt: 2000, moveAt: 3000, reopenAt: 4000, dungeon };
    const records = [
      rec('scene-1', 'rpc/levels_for_players', 4500, 4600), // the dungeon made: counted nowhere
      rec('scene-1', 'rpc/levels_for_players', 5100, 5200),
      rec('scene-1', 'rpc/level_for_players', 5300, 5400),
      rec('scene-2', 'rpc/level_for_players', 6100, 6200),
    ];
    const result = resultOf(records, times);
    expect(result.phases.move.total).toBe(0);
    expect(result.dungeon.tick.devices['scene-1'].count).toBe(2);
    expect(result.dungeon.squares.total).toBe(1);
    expect(resultOf(records, { ...times, dungeon: { error: 'no level' } }).dungeon).toEqual({ error: 'no level' });
    expect(resultOf(records, { ...times, dungeon: null }).dungeon).toBeNull();
  });
});

/** Stand-in steps that note their order; `drive` gives records whose counts the test chooses. */
function standIns(calls, { failDrive = false, snapshot, failTime = false } = {}) {
  const times = { openAt: Object.fromEntries(DEVICES.map((d) => [d.id, 0])), setupAt: 10, turnAt: 20, moveAt: 30 };
  return {
    buildWorld: async () => (calls.push('build'), { people: [] }),
    seedHook: async (_project, _world, player) => void calls.push(`hook ${player}`),
    tearDown: async () => void calls.push('tear down'),
    startApp: async () => (calls.push('serve'), { url: 'http://localhost:5191/', stop: async () => void calls.push('stop serving') }),
    openDevices: async () => (calls.push('open'), { records: [rec('scene-1', 'actors', 25, 26)], snapshot, close: async () => void calls.push('close') }),
    drive: async () => {
      calls.push('drive');
      if (failDrive) throw new PerfStop('never went quiet');
      return times;
    },
    timeRead: async () => {
      calls.push('time the read');
      if (failTime) throw new Error('no session');
      return { name: 'scene_for_players', rounds: [[{ ms: 300 }], [{ ms: 120 }]] };
    },
  };
}

describe("the read function's time (the stop rule, pa-5; #727)", () => {
  // Purpose: each round sends every caller's read at once (none waits for another), and the rounds run one after another.
  it('sends the seven calls of a round at once, round after round', async () => {
    const events = [];
    const call = async (caller) => {
      events.push(`start ${caller}`);
      await new Promise((r) => setTimeout(r, 5));
      events.push(`end ${caller}`);
      return null;
    };
    const rounds = await timeCallers(call, ['a', 'b', 'c'], 2);
    expect(rounds).toHaveLength(2);
    expect(rounds[0]).toHaveLength(3);
    expect(events.slice(0, 3)).toEqual(['start a', 'start b', 'start c']);
    expect(events.indexOf('start a', 3)).toBeGreaterThan(events.lastIndexOf('end c', 5));
    for (const round of rounds) for (const timed of round) expect(timed.ms).toBeGreaterThanOrEqual(0);
  });

  // Purpose: a call that answers with an error, or throws, is kept as a failure with its words, not as a time.
  it('keeps an error or a throw as a failed call', async () => {
    const call = async (caller) => {
      if (caller === 'b') return 'refused';
      if (caller === 'c') throw new Error('connection reset');
      return null;
    };
    const [round] = await timeCallers(call, ['a', 'b', 'c'], 1);
    expect(round.map((t) => t.error ?? null)).toEqual([null, 'refused', 'connection reset']);
  });
});

describe('a run', () => {
  // Purpose: a run builds, sends the first player a hook (N15), serves, opens, drives, then closes, stops serving and removes the campaign, and writes its
  // report; with no screen moved the gate passes. After the drive, before the browsers close, the read function is
  // timed with seven callers at once, and the report carries its time (#727).
  it('runs the steps in order and writes the report', async () => {
    const calls = [];
    const out = mkdtempSync(join(tmpdir(), 'perf-'));
    const done = await run({ argv: ['--out', out], env: LOCAL, log: () => undefined, steps: standIns(calls) });
    expect(calls).toEqual(['build', 'hook 0', 'serve', 'open', 'drive', 'time the read', 'close', 'stop serving', 'tear down']);
    expect(done.fails).toEqual([]);
    const report = readFileSync(join(out, 'report.md'), 'utf8');
    expect(report).toContain('Gate: passes (screens moved: players-scene, player-tab, pack-tab).');
    expect(report).toContain('scene_for_players, seven callers at once: slowest 120 ms; the first round, cold, 300 ms.');
  });

  // Purpose: the read function's time is never gated, so a timing step that fails leaves the count, its report and its
  // verdict standing, and the report says the time was not measured.
  it('keeps the count when the timing step fails', async () => {
    const calls = [];
    const out = mkdtempSync(join(tmpdir(), 'perf-'));
    const done = await run({ argv: ['--out', out], env: LOCAL, log: () => undefined, steps: standIns(calls, { failTime: true }) });
    expect(done.fails).toEqual([]);
    expect(calls.at(-1)).toBe('tear down');
    expect(readFileSync(join(out, 'report.md'), 'utf8')).toContain('scene_for_players, seven callers at once: not measured (no session).');
  });

  // Purpose (ST1 #1198, spd-2): the run opens its devices with the fixed wait on each request to the database, and
  // gates the times on a local database.
  it('opens the devices with the 150 ms wait and gates times on a local database', async () => {
    const calls = [];
    const steps = standIns(calls);
    let options = null;
    const open = steps.openDevices;
    steps.openDevices = async (kind, project, world, given) => ((options = given), open());
    const done = await run({ argv: ['--out', mkdtempSync(join(tmpdir(), 'perf-'))], env: LOCAL, log: () => undefined, steps });
    expect(options).toEqual({ delayMs: 150 });
    expect(done.result.timeGated).toBe(true);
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
    expect(calls).toEqual(['build', 'hook 0', 'serve', 'open', 'drive', 'close', 'stop serving', 'tear down']);
  });

  // Purpose: when the drive stops, the run prints what each device showed and saves their pictures in
  // test-results/perf-count before the browsers close, then still fails and removes the campaign.
  it('describes each device when the drive stops', async () => {
    const calls = [];
    const logged = [];
    const out = mkdtempSync(join(tmpdir(), 'perf-'));
    const snapshot = async (dir) => (calls.push(`snapshot ${dir}`), ['gm: http://localhost:5191/', '  What should we call you?']);
    const steps = standIns(calls, { failDrive: true, snapshot });
    await expect(run({ argv: ['--out', out], env: LOCAL, log: (line) => logged.push(line), steps })).rejects.toThrow('never went quiet');
    expect(calls).toEqual(['build', 'hook 0', 'serve', 'open', 'drive', `snapshot ${resolve(STOPPED_DIR)}`, 'close', 'stop serving', 'tear down']);
    expect(logged.join('\n')).toContain('gm: http://localhost:5191/\n  What should we call you?');
  });

  // Purpose: a picture that can't be saved doesn't hide the reason the run stopped.
  it('still fails with the drive error when the pictures cannot be saved', async () => {
    const calls = [];
    const out = mkdtempSync(join(tmpdir(), 'perf-'));
    const snapshot = async () => {
      throw new Error('disk full');
    };
    const logged = [];
    const steps = standIns(calls, { failDrive: true, snapshot });
    await expect(run({ argv: ['--out', out], env: LOCAL, log: (line) => logged.push(line), steps })).rejects.toThrow('never went quiet');
    expect(logged.join('\n')).toContain("couldn't be saved: disk full");
    expect(calls.at(-1)).toBe('tear down');
  });
});
