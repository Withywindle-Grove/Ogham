// The seven-device request counter's sums (ticket #722; spec performance-store, Seam 3 and What counts; pa-6): what
// counts as a request, the tally of one tap per device and in all, the answer sizes, the 1 s thresholds, the gate, and
// the read function's time with seven callers at once (the stop rule, #727; reported only), and the time to shown of each
// timed step against the speed budgets (spd-2, ST1 #1198).
// Pure: scripts/perf-run.mjs drives the seven browsers and records each request; this file only reads the records.
// A record: { device, url, method, start, end, bytes } (start and end in ms on one clock).

/** The four screens of pa-6, as the counter names them. */
export const SCREENS = ['gm-scene', 'players-scene', 'player-tab', 'pack-tab'];

/**
 * The screens on the store: the players' Scene (P2, P3), the Player tab (P4) and the Pack tab (P5). The gate holds the
 * targets of these only (story 40). The GM's Scene is not moved in this loop (⚑ 17), so the 30 in all is not held yet.
 */
export const MOVED_SCREENS = ['players-scene', 'player-tab', 'pack-tab'];

/**
 * Screens not on the store whose per-tap count is held all the same, at its measured figure (`MEASURED_PER_TAP`), so it
 * cannot rise again unseen: the GM's Scene, whose Next turn rose from 78 to 133 requests at the device copy merge
 * (#1194). Held per tap only: no first-open or depth target, and not one of the moved screens of the 30 in all.
 */
export const HELD_SCREENS = ['gm-scene'];

/** The targets of pa-6 the gate holds (request counts only, ruling B7). `perTap` is pa-6's aim of 2 per tap. */
export const TARGETS = { perTap: 2, sceneFirstOpen: 10, allSeven: 30 };

/**
 * The per-tap targets this loop holds on its moved screens: the counts measured on CI after main was merged in and the
 * Pack move's double read was fixed (#736, 8 Dec 2026). Francis's ruling C on the stop rule: record the measured counts
 * as the targets; reaching pa-6's 2 per tap (the pa-9 redraw) goes to the later loop with the GM's Scene. A screen not
 * named here is held to `TARGETS.perTap`. The Pack move fell from 11 to 9 once #809 read the finds once a tap (CI, 9 Dec
 2026); a target follows the count down, never up.
 */
export const MEASURED_PER_TAP = {
  // The GM's device (#1194): its Next turn and another device's move, the highest of the CI runs of PR 1206 once its
  // doubled reads were fixed (78 on 8 to 10 Dec, before the device copy merge; 79 after the fix: one more clock read).
  // 80 on a turn with ST1's 150 ms wait (#1198): one more clock read (docs/09-new/st1-gm-turn-target-1198.md).
  // 69 and 60 once ST3a and ST3b (#1200, #1202) read the band, clock, card, checks and encounter from scene_for_gm
  // (PR 1208's CI on 26ec27b0, database shard 1/3); 47 and 44 once ST3c (#1203) moved the rest (CI on b7e69f65).
  'gm-scene': { turn: 47, move: 44 },
  'players-scene': { turn: 9, move: 10 },
  'player-tab': { turn: 6, move: 8 }, // 8, not 7: an item sends the small first read and then the whole one (#2318; docs/09-new)
  'pack-tab': { turn: 6, move: 9 },
};

/** The per-tap target of a screen on one tap ('turn' or 'move'). */
export const perTapTarget = (screen, tap) => MEASURED_PER_TAP[screen]?.[tap] ?? TARGETS.perTap;

/**
 * The chain depth each moved screen is held to, per phase ('open', 'turn', 'move'): the depth measured on this branch
 * (speed-batch, not main), which may go down, never up (#879, SB-1; spec speed-batch). The highest depth seen per
 * screen over three CI runs of this branch (database shard 1/3 at 3a79776a, c947988d and 1c1ea676, 11 Dec 2026), with
 * one step of jitter on top (DEPTH_JITTER, below), because one screen's devices differ within a run
 * (docs/09-new/sb-review-depth-baseline.md). The GM's scene is not a moved screen and is left out; a screen or phase
 * not named here is reported, not gated.
 */
export const MEASURED_DEPTH = {
  'players-scene': { open: 2, turn: 4, move: 4 },
  'player-tab': { open: 4, turn: 3, move: 3 },
  'pack-tab': { open: 1, turn: 3, move: 3 },
};

/**
 * The steps of chain depth over `MEASURED_DEPTH` that pass as timing jitter: one request answering a few ms late can
 * lengthen a line by one (scene-2 showed 5 against 4 on PR 906, run 48760957604, while its two twins showed 4). One
 * step over passes; two fail (docs/09-new/sb-review-depth-baseline.md).
 */
export const DEPTH_JITTER = 1;

/**
 * The chain depth of some requests: the longest line of them in which each starts after the one before has answered
 * (round trips in a row, which a slower network multiplies). 0 for none. Reads only `start` and `end`.
 */
export function chainDepth(records) {
  const sorted = [...records].sort((a, b) => a.start - b.start || a.end - b.end);
  const depth = [];
  let most = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    let d = 1;
    for (let j = 0; j < i; j += 1) if (sorted[j].end <= sorted[i].start) d = Math.max(d, depth[j] + 1);
    depth.push(d);
    most = Math.max(most, d);
  }
  return most;
}

/** An answer over this many bytes carries a note (⚑ 11: reported, not gated). */
export const SIZE_NOTE_BYTES = 200 * 1024;

/** The waiting tag and the catching-up pill show after this long (pst-2, pst-3; ⚑ 12: reported, not moved here). */
export const THRESHOLD_MS = 1000;

/**
 * The name of a counted request (its table, or `rpc <function>`), or null when it does not count: a request is a
 * database REST call or rpc; storage, auth, the Realtime socket and the browser's permission requests do not count.
 */
export function countedRead(url, method) {
  if (method === 'OPTIONS') return null;
  let path;
  try {
    path = new URL(url).pathname;
  } catch {
    return null;
  }
  const rest = /\/rest\/v1\/(rpc\/)?([^/?]+)/.exec(path);
  if (!rest) return null;
  return rest[1] ? `rpc ${rest[2]}` : rest[2];
}

/**
 * One tap's tally: every counted request that started at or after `at`, per device (count, reads by name, slowest,
 * time to quiet: its last request's end after the tap, 0 when it sent none; chain depth of its counted requests) and in
 * all (the deepest device's depth). `at` is one time for every device, or one per device (a first open, counted from
 * each device's own tap).
 */
export function tally(records, { at, devices }) {
  const out = { total: 0, slowest: null, quietMs: 0, depth: 0, devices: {} };
  const from = (id) => (typeof at === 'number' ? at : (at[id] ?? Infinity));
  const counted = {};
  for (const id of devices) {
    out.devices[id] = { count: 0, reads: {}, slowest: null, quietMs: 0, depth: 0 };
    counted[id] = [];
  }
  for (const r of records) {
    const name = countedRead(r.url, r.method);
    const device = out.devices[r.device];
    if (!name || !device || r.start < from(r.device)) continue;
    const ms = r.end - r.start;
    device.count += 1;
    counted[r.device].push(r);
    device.reads[name] = (device.reads[name] ?? 0) + 1;
    if (!device.slowest || ms > device.slowest.ms) device.slowest = { name, ms };
    device.quietMs = Math.max(device.quietMs, r.end - from(r.device));
    out.total += 1;
    if (!out.slowest || ms > out.slowest.ms) out.slowest = { device: r.device, name, ms };
    out.quietMs = Math.max(out.quietMs, device.quietMs);
  }
  for (const id of devices) {
    out.devices[id].depth = chainDepth(counted[id]);
    out.depth = Math.max(out.depth, out.devices[id].depth);
  }
  return out;
}

/**
 * How long the tap took to save: the tapping device's first counted write (any request but a plain GET read) that
 * started at or after the tap, in ms; null when it sent none. The waiting tag shows when this passes 1 s.
 */
export function tapMs(records, device, at) {
  const writes = records
    .filter((r) => r.device === device && r.start >= at && r.method !== 'GET' && countedRead(r.url, r.method))
    .sort((a, b) => a.start - b.start);
  return writes.length ? writes[0].end - writes[0].start : null;
}

/** The largest answer of each counted read, largest first; `over` when it passes the 200 KB note. */
export function sizes(records) {
  const largest = new Map();
  for (const r of records) {
    const name = countedRead(r.url, r.method);
    if (name) largest.set(name, Math.max(largest.get(name) ?? 0, r.bytes ?? 0));
  }
  return [...largest]
    .map(([name, bytes]) => ({ name, bytes, over: bytes > SIZE_NOTE_BYTES }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
}

const TAPS = [
  ['turn', 'the turn tap'],
  ['move', 'the move tap'],
];

const PHASES = [['open', 'the first open'], ...TAPS];

/**
 * What fails the gate, one line each (none: it passes). Only the moved and held screens' targets are held (a held one,
 * `HELD_SCREENS`, per tap only): the measured count per tap per device (`MEASURED_PER_TAP`; 2 for a screen not named there), about 10 on the players' Scene's first open (a device's own `firstOpen` where it has one: N15), and under 30 in all once all four screens are moved.
 * Each moved screen's chain depth per phase is held to `depths` (`MEASURED_DEPTH`) where it names one (#879), with one
 * step of jitter (`DEPTH_JITTER`): a device one step over passes, two over fails.
 * This gate reads no time (pa-6, ruling B7); the speed budgets have their own gate, `timeGate` (spd-2).
 */
export function gate(result, moved = MOVED_SCREENS, depths = MEASURED_DEPTH, held = HELD_SCREENS) {
  const fails = [];
  for (const { id, screen, firstOpen = TARGETS.sceneFirstOpen } of result.devices) {
    if (!moved.includes(screen) && !held.includes(screen)) continue;
    const opened = result.phases.open.devices[id].count;
    if (screen === 'players-scene' && opened > firstOpen) {
      fails.push(`${id} (${screen}): ${opened} requests on the first open, target about ${firstOpen}`);
    }
    for (const [phase, words] of TAPS) {
      const count = result.phases[phase].devices[id].count;
      const target = perTapTarget(screen, phase);
      if (count > target) fails.push(`${id} (${screen}): ${count} requests on ${words}, target ${target} or fewer`);
    }
    for (const [phase, words] of PHASES) {
      const depth = result.phases[phase].devices[id].depth;
      const target = depths[screen]?.[phase];
      if (target !== undefined && depth > target + DEPTH_JITTER) {
        fails.push(`${id} (${screen}): chain depth ${depth} on ${words}, target ${target} or less (${target + DEPTH_JITTER} passes as jitter)`);
      }
    }
  }
  if (SCREENS.every((screen) => moved.includes(screen))) {
    for (const [phase, words] of TAPS) {
      const total = result.phases[phase].total;
      if (total >= TARGETS.allSeven) fails.push(`all seven devices: ${total} requests on ${words}, target under ${TARGETS.allSeven}`);
    }
  }
  return fails;
}

/**
 * The wait added to each request to the database in the counter's run (spd-2, ST1 #1198): about the measured round trip
 * of 0.13 s plus the database's time, so a chain of round trips shows as time on a local database.
 */
export const REQUEST_DELAY_MS = 150;

/** The speed budgets (spd-2): a tap on the tapper's device, another person's change, an open after the first. */
export const BUDGET_MS = { tap: 100, change: 500, reopen: 300 };

/** Words for each kind of timed step, in the report and the gate's lines. */
const KIND_WORDS = { tap: 'the tap', change: 'another person’s change', reopen: 'an open after the first' };

/**
 * The timed steps the run makes, each `<step>.<kind>.<screen>`: the GM's Next turn on the GM's own Scene and as seen on a
 * players' Scene (the screens that show the turn), the Pack player's give on its own Pack tab, and each screen opened
 * again after another tab. A device whose screen shows nothing of a change is not timed for it.
 */
export const TIMED_STEPS = [
  'next-turn.tap.gm-scene',
  'next-turn.change.players-scene',
  'give.tap.pack-tab',
  ...['gm-scene', 'players-scene', 'player-tab', 'pack-tab'].map((screen) => `reopen.reopen.${screen}`),
  // The GM's taps (ST4, #1204; #1687; scripts/perf-encounter.mjs): "Show players", a reveal taken back, a timer started.
  ...['reveal', 'take-back', 'timer'].map((step) => `${step}.tap.gm-scene`),
  // One tap of each group the device copy shows at once (#916; scripts/perf-taps.mjs); DC4's is the GM's Next turn.
  ...['undo-spend', 'give-coin', 'item-count', 'use-charge'].map((step) => `${step}.tap.pack-tab`), 'remove-status.tap.player-tab',
];

/**
 * Steps not yet built to meet their budget, each with the ticket that will meet it (spd-2). This list only shrinks: a
 * step comes off when its ticket meets the budget, and the test in scripts/perf-count.test.mjs names each entry, so a
 * new one cannot come in unseen. A step over budget that is not listed fails the gate.
 * - Next turn on a players' Scene (#1209, after #1205).
 */
export const OWED_STEPS = { 'next-turn.change.players-scene': '#1209' };

/** A timed step's id from its measure. */
export const stepId = ({ step, kind, screen }) => `${step}.${kind}.${screen}`;

/** A measure's words: "scene-1 (players-scene): Next turn, another person’s change, shown in 812 ms". */
const shownWords = (m) => `${m.device} (${m.screen}): ${m.words ?? m.step}, ${KIND_WORDS[m.kind] ?? m.kind}, ${m.ms === null ? 'not shown' : `shown in ${m.ms} ms`}`;

/**
 * The speed budgets' gate (spd-2): what fails, one line each. `shown` is the run's measures, each { step, words, kind,
 * screen, device, ms, untimed? } (ms null: not shown before the run's limit). A measure over its kind's budget, or not
 * shown, fails unless owed; so does a timed tap or change the run could not time (`untimed`; PR 1208's review, finding
 * 4), but not an open whose mark showed early (the run's limit). An owed step naming no timed step fails too.
 */
export function timeGate(shown, owed = OWED_STEPS, budgets = BUDGET_MS, steps = TIMED_STEPS) {
  const fails = [];
  for (const m of shown ?? []) {
    const budget = budgets[m.kind];
    if (owed[stepId(m)]) continue;
    if (m.untimed && m.kind !== 'reopen' && steps.includes(stepId(m))) fails.push(`${shownWords(m)}: not timed, and the run is meant to time it (fix the run’s mark, or list it as owed)`);
    else if (!m.untimed && (m.ms === null || m.ms > budget)) fails.push(`${shownWords(m)}, budget ${budget} ms`);
  }
  for (const id of Object.keys(owed)) if (!steps.includes(id)) fails.push(`owed step ${id} is not a timed step: take it off the owed list`);
  return fails;
}

/** The time to shown, per device, for the report: each measure against its budget, owed and met steps said. */
export function shownLines(shown, owed = OWED_STEPS, budgets = BUDGET_MS) {
  if (!shown?.length) return ['Time to shown: not measured.'];
  const lines = [`Time to shown (spd-2; each request waits ${REQUEST_DELAY_MS} ms; budgets: tap ${budgets.tap} ms, another person’s change ${budgets.change} ms, an open after the first ${budgets.reopen} ms):`];
  for (const m of shown) {
    const budget = budgets[m.kind];
    const over = m.ms === null || m.ms > budget;
    const ticket = owed[stepId(m)];
    const verdict = m.untimed ? `not timed (the run could not see it change)${ticket ? `, owed (${ticket})` : ''}` : over ? (ticket ? `over, owed (${ticket})` : 'over') : ticket ? `within; owed to ${ticket}, so take it off the owed list` : 'within';
    lines.push(`- ${shownWords(m)}, budget ${budget} ms: ${verdict}`);
  }
  return lines;
}

/** How the 1 s thresholds fare (⚑ 12): where the catching-up pill and the waiting tag would show. Reported only. */
export function thresholds(result) {
  const n = result.devices.length;
  const late = (phase) => result.devices.filter(({ id }) => result.phases[phase].devices[id].quietMs > THRESHOLD_MS).map(({ id }) => id);
  const turn = late('turn');
  const move = late('move');
  const named = (ids) => (ids.length ? ` (${ids.join(', ')})` : '');
  const tag = (ms) => (ms === null ? 'sent no write the run saw' : `was saved in ${ms} ms (would ${ms > THRESHOLD_MS ? '' : 'not '}show)`);
  return [
    `Catching-up pill (after 1 s): would show on ${turn.length} of ${n} devices after the turn tap${named(turn)}, on ${move.length} of ${n} after the move tap${named(move)}.`,
    `Waiting tag (after 1 s): the turn tap ${tag(result.tapMs.turn)}; the move tap ${tag(result.tapMs.move)}.`,
  ];
}

/** The read function's limit of the stop rule (pa-5, pa-6): about 200 ms as the slowest of seven callers at once. Reported only. */
export const READ_LIMIT_MS = 200;

/**
 * The read function's time (#727; the stop rule, pa-5): `read` is { name, rounds }, each round the seven callers' calls
 * sent at once, each { ms } or { ms, error }; `error` alone: the measure could not be taken. The headline is the slowest call of the rounds after the first (the first
 * is cold: the connections are new), the first said apart; a failed call is said, never counted as a time. Reported
 * only: the gate never reads it (time is never gated, ruling B7); the driver reads it against the stop rule.
 */
export function readTimeLines({ name, rounds, error }) {
  if (error) return [`${name}, seven callers at once: not measured (${error}).`];
  const timed = (round) => round.filter((call) => !call.error).map((call) => Math.round(call.ms));
  const slowest = (round) => (timed(round).length ? Math.max(...timed(round)) : null);
  const [cold, ...warm] = rounds.map(slowest);
  const warmTimes = warm.filter((ms) => ms !== null);
  const head = warmTimes.length ? `slowest ${Math.max(...warmTimes)} ms` : 'no round after the first';
  const note = warmTimes.length && Math.max(...warmTimes) > READ_LIMIT_MS ? ` (over about ${READ_LIMIT_MS} ms: the stop rule, pa-5)` : '';
  const coldWords = cold === null || cold === undefined ? 'the first round, cold, had no answer' : `the first round, cold, ${cold} ms`;
  const lines = [`${name}, seven callers at once: ${head}${note}; ${coldWords}.`];
  if (rounds.length > 1) lines.push(`Each round’s slowest: ${rounds.map((round) => slowest(round) ?? 'none').join(', ')} ms.`);
  const failed = rounds.flat().filter((call) => call.error);
  if (failed.length) lines.push(`${failed.length} call${failed.length === 1 ? '' : 's'} failed: ${[...new Set(failed.map((call) => call.error))].join('; ')}.`);
  return lines;
}

/**
 * The stop rule's second measure (pa-5, #733): a player's Scene's first open, per device, against about 10. Reported
 * only: the gate holds it once the players' Scene is a moved screen (MOVED_SCREENS); until then the driver reads it.
 */
export function sceneOpenLine(result) {
  const scenes = result.devices.filter(({ screen }) => screen === 'players-scene');
  if (!scenes.length) return null;
  const counts = scenes.map(({ id, firstOpen }) => [id, result.phases.open.devices[id].count, firstOpen]);
  const most = Math.max(...counts.map(([, count]) => count));
  const note = counts.some(([, count, held = TARGETS.sceneFirstOpen]) => count > held) ? ` (over about ${TARGETS.sceneFirstOpen})` : '';
  return `A player's Scene, first open (the stop rule, pa-5; about ${TARGETS.sceneFirstOpen} per device; reported, not gated): ${counts.map(([id, count, held]) => `${id} ${count}${held ? ` (a sent hook: held at ${held})` : ''}`).join(', ')}; the most ${most}${note}.`;
}

/** One device's reads by name, most first: "events ×9, campaigns ×4". */
export const readsWords = (reads) =>
  Object.entries(reads)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => `${name} ×${count}`)
    .join(', ') || 'none';

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
const slow = (s) => (s ? `${s.ms} ms (${s.device ? `${s.device}, ` : ''}${s.name})` : 'none');

/** The run's report in Markdown, for the ticket's pr-text.md: counts, slowest, quiet, sizes, thresholds, the gate. */
export function formatReport(result, moved = MOVED_SCREENS) {
  const { open, turn, move } = result.phases;
  const lines = ['| Device | Screen | First open | Next turn | Move an item |', '|---|---|---|---|---|'];
  for (const { id, screen } of result.devices) {
    lines.push(`| ${id} | ${screen} | ${open.devices[id].count} | ${turn.devices[id].count} | ${move.devices[id].count} |`);
  }
  lines.push(`| In all | | ${open.total} | ${turn.total} | ${move.total} |`);
  lines.push('');
  lines.push(`Slowest request: first open ${slow(open.slowest)}; Next turn ${slow(turn.slowest)}; move an item ${slow(move.slowest)}.`);
  lines.push(`Every device quiet after: first open ${open.quietMs} ms; Next turn ${turn.quietMs} ms; move an item ${move.quietMs} ms.`);
  lines.push('');
  const sceneLine = sceneOpenLine(result);
  if (sceneLine) {
    lines.push(sceneLine);
    lines.push('');
    lines.push('Reads by device, on the first open (the players’ Scene):');
    for (const { id, screen } of result.devices) if (screen === 'players-scene') lines.push(`- ${id}: ${readsWords(open.devices[id].reads)}`);
    lines.push('');
  }
  lines.push('Chain depth by device (requests in a row, each waiting for the one before; first open / Next turn / move an item):');
  for (const { id, screen } of result.devices) lines.push(`- ${id} (${screen}): ${open.devices[id].depth ?? '–'} / ${turn.devices[id].depth ?? '–'} / ${move.devices[id].depth ?? '–'}`);
  lines.push('');
  lines.push('Reads by device, on Next turn:');
  for (const { id } of result.devices) lines.push(`- ${id}: ${readsWords(turn.devices[id].reads)}`);
  lines.push('');
  lines.push('Answer sizes (largest per read; a note over 200 KB; not gated, ⚑ 11):');
  for (const s of result.sizes) lines.push(`- ${s.name}: ${kb(s.bytes)}${s.over ? ' (over 200 KB)' : ''}`);
  lines.push('');
  for (const line of thresholds(result)) lines.push(line);
  lines.push('');
  if (result.read) {
    lines.push('The read function’s time (the stop rule, pa-5; reported, not gated):');
    for (const line of readTimeLines(result.read)) lines.push(line);
    lines.push('');
  }
  if (result.shown) {
    for (const line of shownLines(result.shown)) lines.push(line);
    if (!result.timeGated) lines.push('Times reported, not gated: the budgets hold on a local database only (ruling B8).');
    lines.push('');
  }
  const fails = allFails(result, moved);
  const which = moved.length ? moved.join(', ') : 'none';
  lines.push(fails.length ? `Gate: fails (screens moved: ${which}).` : `Gate: passes (screens moved: ${which}).`);
  for (const fail of fails) lines.push(`- ${fail}`);
  return lines.join('\n');
}

/** Everything that fails the run: the request counts' gate, and the speed budgets where the run's times are gated. */
export function allFails(result, moved = MOVED_SCREENS) {
  return [...gate(result, moved), ...(result.timeGated ? timeGate(result.shown) : [])];
}
