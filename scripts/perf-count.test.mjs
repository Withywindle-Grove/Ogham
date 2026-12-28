// Tests for the seven-device request counter (ticket #722, spec performance-store, Seam 3; pa-6): what counts as a
// request, the tally per device and in all, the answer sizes, the 1 s thresholds and the gate. No browser and no
// database: the records are written here as the runner (scripts/perf-run.mjs) records them. Invented names only.
import { describe, expect, it } from 'vitest';
import {
  allFails,
  BUDGET_MS,
  chainDepth,
  countedRead,
  DEPTH_JITTER,
  formatReport,
  gate,
  HELD_SCREENS,
  MEASURED_DEPTH,
  MEASURED_PER_TAP,
  MOVED_SCREENS,
  OWED_STEPS,
  readTimeLines,
  REQUEST_DELAY_MS,
  shownLines,
  sizes,
  tally,
  tapMs,
  thresholds,
  timeGate,
  TIMED_STEPS,
} from './perf-count.mjs';
import { delayed, measure } from './perf-shown.mjs';

const BASE = 'http://127.0.0.1:54321';
const rec = (device, path, start, end, extra = {}) => ({ device, url: `${BASE}${path}`, method: 'GET', start, end, bytes: 100, ...extra });

describe('what counts as a request (spec, What counts)', () => {
  // Purpose: a database REST read or an rpc is a request, named by its table or its function.
  it('counts REST reads and rpcs, named by table or function', () => {
    expect(countedRead(`${BASE}/rest/v1/actors?select=*&campaign_id=eq.1`, 'GET')).toBe('actors');
    expect(countedRead(`${BASE}/rest/v1/inventory_lines`, 'PATCH')).toBe('inventory_lines');
    expect(countedRead(`${BASE}/rest/v1/rpc/scene_pieces`, 'POST')).toBe('rpc scene_pieces');
  });

  // Purpose: storage, auth, the Realtime socket, the app's own files and the browser's permission requests do not count.
  it('leaves out storage, auth, Realtime, the app and preflights', () => {
    expect(countedRead(`${BASE}/storage/v1/object/sign/campaign-files/a.png`, 'POST')).toBeNull();
    expect(countedRead(`${BASE}/auth/v1/user`, 'GET')).toBeNull();
    expect(countedRead(`ws://127.0.0.1:54321/realtime/v1/websocket?apikey=x`, 'GET')).toBeNull();
    expect(countedRead('http://localhost:5190/src/app/App.tsx', 'GET')).toBeNull();
    expect(countedRead(`${BASE}/rest/v1/actors`, 'OPTIONS')).toBeNull();
    expect(countedRead('not a url', 'GET')).toBeNull();
  });
});

describe('the tally of one tap', () => {
  const records = [
    rec('gm', '/rest/v1/rpc/next_turn', 1000, 1040, { method: 'POST' }),
    rec('gm', '/rest/v1/actors', 1500, 1530),
    rec('scene-1', '/rest/v1/actors', 1450, 1490),
    rec('scene-1', '/rest/v1/actors', 1500, 2700),
    rec('scene-1', '/storage/v1/object/x.png', 1500, 3900),
    rec('pack-1', '/rest/v1/inventory_lines', 900, 950), // before the tap: not this tap's
  ];

  // Purpose: requests are counted per device and in all, from the tap on, with what each device read and how often.
  it('counts per device and in all, from the tap on', () => {
    const t = tally(records, { at: 1000, devices: ['gm', 'scene-1', 'pack-1'] });
    expect(t.total).toBe(4);
    expect(t.devices.gm.count).toBe(2);
    expect(t.devices['scene-1'].count).toBe(2);
    expect(t.devices['scene-1'].reads).toEqual({ actors: 2 });
    expect(t.devices['pack-1'].count).toBe(0);
  });

  // Purpose: the slowest request and every device's time to quiet (its last request's end, after the tap) are found.
  it('finds the slowest request and the time to quiet', () => {
    const t = tally(records, { at: 1000, devices: ['gm', 'scene-1', 'pack-1'] });
    expect(t.slowest).toEqual({ device: 'scene-1', name: 'actors', ms: 1200 });
    expect(t.devices.gm.quietMs).toBe(530);
    expect(t.devices['scene-1'].quietMs).toBe(1700);
    expect(t.devices['pack-1'].quietMs).toBe(0);
    expect(t.quietMs).toBe(1700);
  });

  // Purpose: a first open counts each device from its own tap (a player reaches the Scene through the Player tab,
  // whose reads are not the Scene's).
  it('counts each device from its own start when given one per device', () => {
    const t = tally(records, { at: { gm: 1200, 'scene-1': 1460, 'pack-1': 0 }, devices: ['gm', 'scene-1', 'pack-1'] });
    expect(t.devices.gm.count).toBe(1);
    expect(t.devices['scene-1'].count).toBe(1);
    expect(t.devices['pack-1'].count).toBe(1);
    expect(t.devices['scene-1'].quietMs).toBe(1240);
  });
});

describe('the chain depth (#879, SB-1)', () => {
  // Purpose: requests sent together are one round trip in a row, however many there are.
  it('counts requests sent together as depth 1', () => {
    expect(chainDepth([rec('a', '/rest/v1/actors', 0, 100), rec('a', '/rest/v1/events', 10, 120), rec('a', '/rest/v1/campaigns', 50, 90)])).toBe(1);
  });

  // Purpose: a request that starts only after another has answered adds one to the line; the longest line wins, and a
  // request sent beside the line does not lengthen it.
  it('finds the longest line of requests that each waited for the one before', () => {
    const records = [
      rec('a', '/rest/v1/members', 0, 100),
      rec('a', '/rest/v1/actors', 100, 200), // starts as members answers: waited for it
      rec('a', '/rest/v1/events', 150, 400), // beside actors
      rec('a', '/rest/v1/campaigns', 210, 300), // after actors
      rec('a', '/rest/v1/rpc/scene_for_players', 20, 500, { method: 'POST' }), // beside all
    ];
    expect(chainDepth(records)).toBe(3);
    expect(chainDepth([...records].reverse())).toBe(3);
  });

  // Purpose: no requests is depth 0, not a made-up 1.
  it('is 0 for no requests', () => {
    expect(chainDepth([])).toBe(0);
  });

  // Purpose: the tally gives each device the depth of its own counted requests after the tap, and the deepest in all;
  // a storage request or one before the tap is not in the line.
  it('gives each device its depth in the tally, and the deepest in all', () => {
    const t = tally(
      [
        rec('gm', '/rest/v1/rpc/next_turn', 1000, 1040, { method: 'POST' }),
        rec('gm', '/rest/v1/actors', 1050, 1100),
        rec('gm', '/rest/v1/events', 1100, 1150),
        rec('scene-1', '/rest/v1/actors', 1000, 1100),
        rec('scene-1', '/storage/v1/object/x.png', 1200, 1300),
        rec('scene-1', '/rest/v1/events', 500, 900), // before the tap
      ],
      { at: 1000, devices: ['gm', 'scene-1', 'pack-1'] },
    );
    expect(t.devices.gm.depth).toBe(3);
    expect(t.devices['scene-1'].depth).toBe(1);
    expect(t.devices['pack-1'].depth).toBe(0);
    expect(t.depth).toBe(3);
  });
});

describe('the time a tap takes to save', () => {
  // Purpose: the tap's own write (its first request that is not a plain read, on the tapping device) gives the time
  // the waiting tag measures; a tap that sent no write gives null.
  it("is the tapping device's first write after the tap", () => {
    const records = [
      rec('gm', '/rest/v1/actors', 1000, 1010),
      rec('scene-1', '/rest/v1/rpc/move_item', 1005, 1500, { method: 'POST' }),
      rec('gm', '/rest/v1/rpc/next_turn', 1002, 1090, { method: 'POST' }),
      rec('gm', '/rest/v1/rpc/scene_pieces', 1100, 1300, { method: 'POST' }),
    ];
    expect(tapMs(records, 'gm', 1000)).toBe(88);
    expect(tapMs(records, 'pack-1', 1000)).toBeNull();
  });
});

describe('answer sizes (⚑ 11: reported, not gated)', () => {
  // Purpose: each read's largest answer is reported, largest first, and one over 200 KB carries a note.
  it('reports the largest answer per read and notes one over 200 KB', () => {
    const list = sizes([
      rec('gm', '/rest/v1/actors', 0, 1, { bytes: 3000 }),
      rec('scene-1', '/rest/v1/actors', 0, 1, { bytes: 5000 }),
      rec('scene-1', '/rest/v1/rpc/scene_pieces', 0, 1, { bytes: 250 * 1024, method: 'POST' }),
      rec('scene-1', '/storage/v1/object/x.png', 0, 1, { bytes: 900 * 1024 }),
    ]);
    expect(list).toEqual([
      { name: 'rpc scene_pieces', bytes: 250 * 1024, over: true },
      { name: 'actors', bytes: 5000, over: false },
    ]);
  });
});

// A run's result as the runner gives it: each phase's tally, keyed by device, with the device's screen.
const DEVICES = [
  { id: 'gm', screen: 'gm-scene' },
  { id: 'scene-1', screen: 'players-scene' },
  { id: 'pack-1', screen: 'pack-tab' },
];
const deviceTally = (count, quietMs = 100) => ({ count, reads: {}, slowest: null, quietMs });
const result = ({ open = 5, turn = 3, move = 1, quiet = 100 } = {}) => ({
  devices: DEVICES,
  phases: {
    open: { total: open * 3, slowest: null, quietMs: quiet, devices: { gm: deviceTally(open), 'scene-1': deviceTally(open), 'pack-1': deviceTally(open) } },
    turn: { total: turn * 3, slowest: null, quietMs: quiet, devices: { gm: deviceTally(turn), 'scene-1': deviceTally(turn, quiet), 'pack-1': deviceTally(turn) } },
    move: { total: move * 3, slowest: null, quietMs: quiet, devices: { gm: deviceTally(move), 'scene-1': deviceTally(move), 'pack-1': deviceTally(move) } },
  },
  sizes: [],
  tapMs: { turn: 40, move: 1200 },
});

describe('the gate (pa-6: request counts only)', () => {
  // Purpose: with no screen moved or held, the gate holds no target, whatever the counts.
  it('passes any count while no screen is moved or held', () => {
    expect(gate(result({ open: 130, turn: 134, move: 44 }), [], MEASURED_DEPTH, [])).toEqual([]);
  });

  // Purpose (#1194): the GM's Scene, not moved, is held per tap at its measured count by default, so its Next turn
  // cannot rise again unseen (78 to 133 at the device copy merge; 79 and 78 measured on PR 1206's CI, the turn 80 once
  // each request waits 150 ms, ST1 #1198); it is held to no first-open or depth target, and it does not count as moved
  // for the 30 in all.
  it("holds the GM's Scene per tap at its measured count by default", () => {
    expect(HELD_SCREENS).toEqual(['gm-scene']);
    expect(gate(result({ open: 130, turn: 47, move: 44 }), [])).toEqual([]);
    expect(gate(result({ open: 2, turn: 48, move: 2 }), [])).toEqual(['gm (gm-scene): 48 requests on the turn tap, target 47 or fewer']);
    expect(gate(result({ open: 2, turn: 2, move: 45 }), [])).toEqual(['gm (gm-scene): 45 requests on the move tap, target 44 or fewer']);
  });

  // Purpose (story 40; review of #736, finding 3): the gate's own default holds the three screens this loop moved, and
  // not the GM's Scene, so a burst on a moved screen fails it.
  it("holds the three moved screens by default, not the GM's Scene", () => {
    expect(MOVED_SCREENS).toEqual(['players-scene', 'player-tab', 'pack-tab']);
    expect(gate(result({ open: 130, turn: 134, move: 44 })).length).toBeGreaterThan(0);
  });

  // Purpose: a moved screen with no measured target is held to pa-6's 2 per tap, and over it fails the gate, naming the
  // device, the tap and the count.
  it('holds a moved screen with no measured target to 2 requests on a tap', () => {
    const unnamed = { ...result({ turn: 3, move: 1 }), devices: [{ id: 'gm', screen: 'a-new-screen' }] };
    expect(gate(unnamed, ['a-new-screen'], MEASURED_DEPTH, [])).toEqual(['gm (a-new-screen): 3 requests on the turn tap, target 2 or fewer']);
  });

  // Purpose (#736, ruling C on the stop rule): each screen this loop moved is held to its count measured after main was
  // merged in and the Pack move was fixed: the players' Scene 9 and 9, the Player tab 6 and 6, the Pack tab 6 and 9 (11
  // until #809 read the finds once a tap). The Player tab's move is 8 with the small first read of #2318, a request more.
  it('holds each moved screen to its measured count per tap', () => {
    expect(MEASURED_PER_TAP).toEqual({ 'gm-scene': { turn: 47, move: 44 }, 'players-scene': { turn: 9, move: 10 }, 'player-tab': { turn: 6, move: 8 },'pack-tab': { turn: 6, move: 9 } });
    expect(gate(result({ turn: 6, move: 9 }), ['players-scene', 'pack-tab'])).toEqual([]);
    expect(gate(result({ turn: 7, move: 9 }), ['pack-tab'])).toEqual(['pack-1 (pack-tab): 7 requests on the turn tap, target 6 or fewer']);
    expect(gate(result({ turn: 2, move: 10 }), ['pack-tab'])).toEqual(['pack-1 (pack-tab): 10 requests on the move tap, target 9 or fewer']);
    expect(gate(result({ turn: 10, move: 2 }), ['players-scene'])).toEqual(['scene-1 (players-scene): 10 requests on the turn tap, target 9 or fewer']);
  });

  // Purpose: a moved players' Scene over about 10 requests on its first open fails the gate.
  it("fails when a moved players' Scene opens with more than 10 requests", () => {
    expect(gate(result({ open: 11, turn: 2, move: 2 }), ['players-scene'])).toEqual(['scene-1 (players-scene): 11 requests on the first open, target about 10']);
  });

  // Purpose (N15): the device whose player has a sent hook is held to a count of its own, above 10: its notices read the
  // marks, the sends' places, the givers and the ends beside the Scene's one read.
  it('holds a device with a sent hook to its own count on the first open', () => {
    const withHook = (open) => ({ ...result({ open, turn: 2, move: 2 }), devices: DEVICES.map((d) => (d.id === 'scene-1' ? { ...d, firstOpen: 14 } : d)) });
    expect(gate(withHook(14), ['players-scene'])).toEqual([]);
    expect(gate(withHook(15), ['players-scene'])).toEqual(['scene-1 (players-scene): 15 requests on the first open, target about 14']);
  });

  // Purpose: the 30 in all for seven devices holds only once all four screens of pa-6 are moved.
  it('holds the 30 in all only once all four screens are moved', () => {
    const big = result({ open: 2, turn: 2, move: 2 });
    big.phases.turn.total = 31;
    expect(gate(big, ['players-scene', 'player-tab', 'pack-tab'])).toEqual([]);
    expect(gate(big, ['players-scene', 'player-tab', 'pack-tab', 'gm-scene'])).toEqual(['all seven devices: 31 requests on the turn tap, target under 30']);
  });

  // Purpose (#879; review of PR 906): a moved screen's chain depth is held to the depth measured on main where one is
  // written, with one step of timing jitter: two or more over fails, naming the device, the phase, the depth and the
  // target; one over, equal or shallower passes; a screen with none written is not held. MEASURED_DEPTH holds the three
  // moved screens' depths, measured 11 Dec 2026 as the highest per screen over CI database shard 1/3 at 3a79776a,
  // c947988d and 1c1ea676 (open / turn / move); the GM's scene is not a moved screen.
  it('holds a moved screen to its measured chain depth, where one is written', () => {
    expect(MEASURED_DEPTH).toEqual({
      'players-scene': { open: 2, turn: 4, move: 4 },
      'player-tab': { open: 4, turn: 3, move: 3 },
      'pack-tab': { open: 1, turn: 3, move: 3 },
    });
    expect(DEPTH_JITTER).toBe(1);
    const r = result({ turn: 2, move: 2 });
    r.phases.turn.devices['pack-1'].depth = 5;
    r.phases.move.devices['pack-1'].depth = 3;
    expect(gate(r, ['pack-tab'], {})).toEqual([]);
    expect(gate(r, ['pack-tab'])).toEqual(['pack-1 (pack-tab): chain depth 5 on the turn tap, target 3 or less (4 passes as jitter)']);
    const depths = { 'pack-tab': { turn: 3, move: 3 } };
    expect(gate(r, ['pack-tab'], depths)).toEqual(['pack-1 (pack-tab): chain depth 5 on the turn tap, target 3 or less (4 passes as jitter)']);
    expect(gate(r, [], depths)).toEqual([]);
  });

  // Purpose (review of PR 906, CI run 48760957604): one request answering a few ms late lengthens a line by one, so one
  // device one step over its target passes, while a real rise of two on any device fails.
  it('passes a one-step jitter on one device and fails a rise of two', () => {
    const r = result({ turn: 2, move: 2 });
    r.phases.move.devices['scene-1'].depth = 5;
    expect(gate(r, ['players-scene'])).toEqual([]);
    r.phases.move.devices['scene-1'].depth = 6;
    expect(gate(r, ['players-scene'])).toEqual(['scene-1 (players-scene): chain depth 6 on the move tap, target 4 or less (5 passes as jitter)']);
  });

  // Purpose: the request counts' gate reads no time (pa-6, ruling B7): a slow quiet alone passes it. The speed budgets
  // have their own gate (spd-2; "the speed budgets", below).
  it('never fails on time', () => {
    expect(gate(result({ open: 2, turn: 2, move: 2, quiet: 9000 }), ['players-scene'])).toEqual([]);
  });
});

describe('the 1 s thresholds (⚑ 12: reported; a move goes to Francis)', () => {
  // Purpose: the report says on which devices the catching-up pill would show and whether the waiting tag would.
  it('says where the pill and the tag would show', () => {
    const lines = thresholds(result({ quiet: 1500 }));
    expect(lines).toEqual([
      'Catching-up pill (after 1 s): would show on 1 of 3 devices after the turn tap (scene-1), on 0 of 3 after the move tap.',
      'Waiting tag (after 1 s): the turn tap was saved in 40 ms (would not show); the move tap was saved in 1200 ms (would show).',
    ]);
  });

  // Purpose: a tap whose write the run never saw says so, rather than a made-up time.
  it('says when no write was seen', () => {
    const r = result();
    r.tapMs.move = null;
    expect(thresholds(r)[1]).toBe('Waiting tag (after 1 s): the turn tap was saved in 40 ms (would not show); the move tap sent no write the run saw.');
  });
});

describe('the report', () => {
  // Purpose: the report names every device with its screen and count per phase, the totals and the gate's verdict.
  it('names each device, the totals and the verdict', () => {
    const text = formatReport(result({ open: 5, turn: 3, move: 1 }), []);
    expect(text).toContain('| gm | gm-scene | 5 | 3 | 1 |');
    expect(text).toContain('| In all | | 15 | 9 | 3 |');
    expect(text).toContain('Gate: passes (screens moved: none).');
  });

  // Purpose (#879): the report gives each device's chain depth on the first open, Next turn and the move, so the
  // baseline can be read off a CI run.
  it("gives each device's chain depth per phase", () => {
    const r = result();
    r.phases.open.devices['scene-1'].depth = 5;
    r.phases.turn.devices['scene-1'].depth = 2;
    r.phases.move.devices['scene-1'].depth = 1;
    const text = formatReport(r, []);
    expect(text).toContain('Chain depth by device (requests in a row, each waiting for the one before; first open / Next turn / move an item):');
    expect(text).toContain('- scene-1 (players-scene): 5 / 2 / 1');
    expect(text).toContain('- gm (gm-scene): – / – / –');
  });

  // Purpose (the stop rule's second measure, pa-5, #733): the report says a player's Scene's first open per device
  // against about 10, with the most of them and a note over it, and lists what each players' Scene read on that open,
  // so the driver can read the stop rule off it; it never changes the gate's verdict.
  it("says the players' Scene's first open against about 10, with its reads, and the gate ignores it", () => {
    const r = result({ open: 14, turn: 2, move: 2 });
    r.phases.open.devices['scene-1'].reads = { 'rpc scene_for_players': 1, events: 9, campaigns: 4 };
    const text = formatReport(r, []);
    expect(text).toContain("A player's Scene, first open (the stop rule, pa-5; about 10 per device; reported, not gated): scene-1 14; the most 14 (over about 10).");
    expect(text).toContain('Reads by device, on the first open (the players’ Scene):\n- scene-1: events ×9, campaigns ×4, rpc scene_for_players ×1');
    expect(text).toContain('Gate: passes (screens moved: none).');
    const under = formatReport(result({ open: 9, turn: 2, move: 2 }), []);
    expect(under).toContain('scene-1 9; the most 9.');
    expect(under).not.toContain('(over about 10)');
  });

  // Purpose: when the read function was timed, the report carries its time; it never changes the gate's verdict.
  it("carries the read function's time, and the gate ignores it", () => {
    const r = result({ open: 2, turn: 2, move: 2 });
    r.read = { name: 'scene_for_players', rounds: [ms(900, 900, 900, 900, 900, 900, 900), ms(400, 410, 420, 430, 440, 450, 460)] };
    const text = formatReport(r, ['players-scene']);
    expect(text).toContain('scene_for_players, seven callers at once: slowest 460 ms');
    expect(text).toContain('Gate: passes (screens moved: players-scene).');
  });
});

/** One round of seven calls, each its time in ms. */
const ms = (...times) => times.map((t) => ({ ms: t }));

describe("the read function's time (the stop rule, pa-5; #727)", () => {
  // Purpose: the headline is the slowest of seven callers at once, from the rounds after the first (the first is cold
  // and said apart), with each round's slowest listed, and a note when it passes about 200 ms.
  it('names the slowest of the warm rounds, the cold round apart, and notes over 200 ms', () => {
    const lines = readTimeLines({ name: 'scene_for_players', rounds: [ms(310, 90, 95, 80, 85, 99, 70), ms(60, 120, 70, 65, 72, 80, 90), ms(250, 60, 70, 65, 72, 80, 90)] });
    expect(lines).toEqual([
      'scene_for_players, seven callers at once: slowest 250 ms (over about 200 ms: the stop rule, pa-5); the first round, cold, 310 ms.',
      'Each round’s slowest: 310, 120, 250 ms.',
    ]);
  });

  // Purpose: under 200 ms the line carries no note.
  it('carries no note under 200 ms', () => {
    expect(readTimeLines({ name: 'scene_for_players', rounds: [ms(300), ms(120, 150), ms(199, 40)] })[0]).toBe(
      'scene_for_players, seven callers at once: slowest 199 ms; the first round, cold, 300 ms.',
    );
  });

  // Purpose: a call that failed is said, with its error, and never counted as a time.
  it('says which calls failed, and times only the others', () => {
    const lines = readTimeLines({ name: 'scene_for_players', rounds: [ms(100), [{ ms: 50 }, { ms: 5000, error: 'refused' }]] });
    expect(lines[0]).toBe('scene_for_players, seven callers at once: slowest 50 ms; the first round, cold, 100 ms.');
    expect(lines).toContain('1 call failed: refused.');
  });

  // Purpose: a measure that could not be taken at all says why, with no time.
  it('says when the measure could not be taken', () => {
    expect(readTimeLines({ name: 'scene_for_players', rounds: [], error: 'no session' })).toEqual(['scene_for_players, seven callers at once: not measured (no session).']);
  });

  // Purpose: with only one round there is no warm round, and the line says so rather than a made-up time.
  it('says when there was no warm round', () => {
    expect(readTimeLines({ name: 'scene_for_players', rounds: [ms(100)] })[0]).toBe('scene_for_players, seven callers at once: no round after the first; the first round, cold, 100 ms.');
  });
});

/** One timed step's measure, as the runner gives it (scripts/perf-shown.mjs). */
const timed = (step, kind, device, screen, ms, extra = {}) => ({ step, words: step, kind, device, screen, ms, ...extra });

describe('the speed budgets (spd-2, ST1 #1198)', () => {
  // Purpose: each request to the database in the counter's run waits one fixed 150 ms, named once, so a chain of
  // round trips shows as time; a request that is not to the database (the app's files, auth, storage) waits nothing.
  it('waits a fixed 150 ms before each request to the database, and only those', async () => {
    expect(REQUEST_DELAY_MS).toBe(150);
    const waited = [];
    const route = (url, method = 'GET') => ({ request: () => ({ url: () => url, method: () => method }), continue: async () => 'sent' });
    const wait = async (ms) => void waited.push(ms);
    expect(await delayed(route(`${BASE}/rest/v1/actors?select=*`), REQUEST_DELAY_MS, wait)).toBe('sent');
    expect(await delayed(route(`${BASE}/rest/v1/rpc/next_turn`, 'POST'), REQUEST_DELAY_MS, wait)).toBe('sent');
    await delayed(route(`${BASE}/rest/v1/actors`, 'OPTIONS'), REQUEST_DELAY_MS, wait);
    await delayed(route(`${BASE}/auth/v1/user`), REQUEST_DELAY_MS, wait);
    await delayed(route('http://localhost:5191/assets/index.js'), REQUEST_DELAY_MS, wait);
    expect(waited).toEqual([150, 150]);
  });

  // Purpose: the budgets are spd-2's: a tap 0.1 s, another person's change 0.5 s, an open after the first 0.3 s.
  it("holds spd-2's budgets", () => {
    expect(BUDGET_MS).toEqual({ tap: 100, change: 500, reopen: 300 });
  });

  // Purpose: a step's time is from the tap to the result on screen, in whole ms; a result never shown is null, not a
  // made-up time.
  it('measures a step from the tap to the result on screen', () => {
    const step = { step: 'give', words: 'Give an item', kind: 'tap', device: 'pack-1', screen: 'pack-tab' };
    expect(measure(step, 1000, 1080.6)).toEqual({ ...step, ms: 81 });
    expect(measure(step, 1000, null).ms).toBeNull();
  });

  // Purpose: the report gives each step's time to shown per device against its budget, with the added wait, so the CI
  // log carries every number.
  it('reports each step per device against its budget', () => {
    const r = { ...result(), shown: [timed('next-turn', 'tap', 'gm', 'gm-scene', 40), timed('next-turn', 'change', 'scene-1', 'players-scene', 812), timed('reopen', 'reopen', 'pack-1', 'pack-tab', null)], timeGated: true };
    const text = formatReport(r, []);
    expect(text).toContain('Time to shown (spd-2; each request waits 150 ms; budgets: tap 100 ms, another person’s change 500 ms, an open after the first 300 ms):');
    expect(text).toContain('- gm (gm-scene): next-turn, the tap, shown in 40 ms, budget 100 ms: within');
    expect(text).toContain('- scene-1 (players-scene): next-turn, another person’s change, shown in 812 ms, budget 500 ms: over, owed (#1209)');
    expect(text).toContain('- pack-1 (pack-tab): reopen, an open after the first, not shown, budget 300 ms: over');
    expect(text).toContain('Gate: fails (screens moved: none).');
  });

  // Purpose: a step over its budget, or never shown, fails the gate, naming the step, the device and the time; one
  // within its budget passes.
  it('fails a step over its budget, naming the step, the device and the time', () => {
    expect(timeGate([timed('give', 'tap', 'pack-1', 'pack-tab', 100)])).toEqual([]);
    expect(timeGate([timed('give', 'tap', 'pack-1', 'pack-tab', 101)])).toEqual(['pack-1 (pack-tab): give, the tap, shown in 101 ms, budget 100 ms']);
    expect(timeGate([timed('reopen', 'reopen', 'player-1', 'player-tab', 301)])).toEqual(['player-1 (player-tab): reopen, an open after the first, shown in 301 ms, budget 300 ms']);
    expect(timeGate([timed('reopen', 'reopen', 'player-1', 'player-tab', null)])).toEqual(['player-1 (player-tab): reopen, an open after the first, not shown, budget 300 ms']);
  });

  // Purpose: a step not yet built to meet its budget passes only when it is listed as owed with its ticket; the same
  // step not listed fails.
  it('passes an owed step and fails it once it is not listed', () => {
    const late = [timed('next-turn', 'change', 'scene-1', 'players-scene', 900)];
    expect(timeGate(late)).toEqual([]);
    expect(timeGate(late, {})).toEqual(['scene-1 (players-scene): next-turn, another person’s change, shown in 900 ms, budget 500 ms']);
  });

  // Purpose: the owed list cannot grow silently: it is written out here in full, so a new entry changes this test in
  // the same pull request; each entry names a step the run times and a ticket.
  it('names every owed step and its ticket', () => {
    expect(OWED_STEPS).toEqual({
      'next-turn.change.players-scene': '#1209',
      'reveal.tap.gm-scene': '#1270',
      'take-back.tap.gm-scene': '#1270',
    });
    for (const [id, ticket] of Object.entries(OWED_STEPS)) {
      expect(TIMED_STEPS).toContain(id);
      expect(ticket).toMatch(/^#\d+$/);
    }
  });

  // Purpose: an owed step that the run no longer times fails the gate, so the list cannot keep a stale name.
  it('fails an owed step that names no timed step', () => {
    expect(timeGate([], { 'give.change.pack-tab': '#1' })).toEqual(['owed step give.change.pack-tab is not a timed step: take it off the owed list']);
  });

  // Purpose: an owed step that now meets its budget is said in the report, so its line can come off the list.
  it('says when an owed step now meets its budget', () => {
    expect(shownLines([timed('reopen', 'reopen', 'gm', 'gm-scene', 120)], { 'reopen.reopen.gm-scene': '#1200' })[1]).toBe('- gm (gm-scene): reopen, an open after the first, shown in 120 ms, budget 300 ms: within; owed to #1200, so take it off the owed list');
  });

  // Purpose: a step the run could not time (its mark showed before the tap) is said in the report and does not fail
  // the gate on the run's own fault.
  it('says an untimed step and does not fail on it', () => {
    const m = timed('reopen', 'reopen', 'scene-1', 'players-scene', null, { untimed: true });
    expect(timeGate([m])).toEqual([]);
    expect(shownLines([m])[1]).toContain('not timed (the run could not see it change)');
  });

  // Purpose (delta review of PR 1208): an owed step the run could not time names its ticket in the report, as an owed
  // step over its budget does, so the reader sees which ticket will time it.
  it('says the ticket of an owed step the run could not time', () => {
    const m = timed('reveal', 'tap', 'gm', 'gm-scene', null, { untimed: true });
    expect(shownLines([m], { 'reveal.tap.gm-scene': '#1270' })[1]).toBe('- gm (gm-scene): reveal, the tap, not shown, budget 100 ms: not timed (the run could not see it change), owed (#1270)');
  });

  // Purpose: the budgets fail the run only where its times are gated (a local database); on the test project they
  // are reported only (ruling B8). The request counts' gate, the GM's device in it, holds either way.
  it('gates times on a local database only, and counts always', () => {
    const slow = [timed('give', 'tap', 'pack-1', 'pack-tab', 400)];
    expect(allFails({ ...result({ turn: 2, move: 2 }), shown: slow, timeGated: true }, [])).toEqual(['pack-1 (pack-tab): give, the tap, shown in 400 ms, budget 100 ms']);
    expect(allFails({ ...result({ turn: 2, move: 2 }), shown: slow, timeGated: false }, [])).toEqual([]);
    expect(allFails({ ...result({ turn: 48, move: 2 }), shown: slow, timeGated: false }, [])).toEqual(['gm (gm-scene): 48 requests on the turn tap, target 47 or fewer']);
    expect(formatReport({ ...result({ turn: 2, move: 2 }), shown: slow, timeGated: false }, [])).toContain('Times reported, not gated: the budgets hold on a local database only (ruling B8).');
  });

  // Purpose (PR 1208 review, finding 4): a step the run is meant to time but did not (ST4's encounter card never
  // opened, say) fails the gate where times are gated, unless it is owed; a step the run does not name as timed, an
  // owed one, or a run whose times are not gated passes.
  it('fails a timed step the run did not time, unless it is owed', () => {
    const notTimed = (step, kind, screen) => ({ step, words: step, kind, device: 'gm', screen, ms: null, untimed: true });
    const counts = result({ turn: 2, move: 2 });
    expect(allFails({ ...counts, shown: [notTimed('timer', 'tap', 'gm-scene')], timeGated: true }, [])).toEqual(['gm (gm-scene): timer, the tap, not shown: not timed, and the run is meant to time it (fix the run’s mark, or list it as owed)']);
    expect(allFails({ ...counts, shown: [notTimed('next-turn', 'change', 'players-scene')], timeGated: true }, [])).toEqual([]);
    expect(allFails({ ...counts, shown: [notTimed('reveal', 'tap', 'gm-scene')], timeGated: true }, [])).toEqual([]);
    expect(allFails({ ...counts, shown: [notTimed('wander', 'tap', 'gm-scene')], timeGated: true }, [])).toEqual([]);
    expect(allFails({ ...counts, shown: [notTimed('reveal', 'tap', 'gm-scene')], timeGated: false }, [])).toEqual([]);
  });
});
