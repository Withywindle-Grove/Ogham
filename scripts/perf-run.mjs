// The seven-device request counter (ticket #722; spec performance-store, Seam 3; pa-6). Run with `npm run perf:count`
// against a local Supabase (the numbers pa-6 gates) or the test project (times reported only, pa-7, ruling B8); never
// the main project. It builds an invented campaign (a GM and six players, hard rule 2), builds this copy of the app for
// production pointed at that project and serves it (#739: what a player's device gets), opens seven browsers (the GM
// and three players on the Scene, two on the Player tab, one on the Pack tab), then counts every request each sends: on
// the first open, on the GM's Next turn and on one player's "move an item" (giving it), each request waiting
// REQUEST_DELAY_MS, and times each step to shown (spd-2, scripts/perf-shown.mjs). Then it times
// public.scene_for_players with the seven people calling at once (the stop rule's measure, pa-5, #727,
// scripts/perf-read-time.mjs; reported, never gated). It prints the report (scripts/perf-count.mjs), writes it and the
// raw records to --out, removes the campaign and its people, and fails (exit 1) when the gate fails. Options: `--local`
// (read the running local Supabase's address and keys from `npx supabase status`; otherwise the environment, or
// `.env.test`), `--browser webkit` (Chromium by default), `--out <folder>` (test-results/perf/<time> by default).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { allFails, formatReport, MOVED_SCREENS, REQUEST_DELAY_MS, sizes, tally, tapMs } from './perf-count.mjs';
import { doorsFails } from './perf-doors.mjs';
import { dungeonLines, dungeonResult, dungeonTaps } from './perf-dungeon.mjs';
import { othersFails, othersLines, othersResult, othersTap } from './perf-others.mjs';
import { saveUntimed, timeGmEncounter } from './perf-encounter.mjs';
import { timeGroupTaps } from './perf-taps.mjs';
import { delayed, menu, openStep, timeReopens, timeTap, turnTwo } from './perf-shown.mjs';
import { activity, envFromStatus, QUIET_MS, startApp as serveApp } from './perf-app.mjs';
import { readyToGive } from './perf-give.mjs';
import { seedHook } from './perf-hook.mjs';

export { envFromStatus };
import { timeRead } from './perf-read-time.mjs';
import { departStart, openDepart } from '../tests/layout/depart.ts';
import { openTab } from '../tests/layout/playerTabs.ts';

const MAIN_PROJECT_REF = 'nplkqwzjdprpgpklatji';

export class PerfStop extends Error {}
const stop = (message) => {
  throw new PerfStop(message);
};

/** The seven devices: who each is and which screen it shows. Player n is the nth of PLAYERS. The one with `firstOpen` has a sent hook, and is held to that count on its first open (N15). */
export const DEVICES = [
  { id: 'gm', screen: 'gm-scene', player: null },
  { id: 'scene-1', screen: 'players-scene', player: 0, firstOpen: 14 },
  { id: 'scene-2', screen: 'players-scene', player: 1 },
  { id: 'scene-3', screen: 'players-scene', player: 2 },
  { id: 'player-1', screen: 'player-tab', player: 3 },
  { id: 'player-2', screen: 'player-tab', player: 4 },
  { id: 'pack-1', screen: 'pack-tab', player: 5 },
];

/** The invented campaign: its name, the GM, six players and their characters, and the item the Pack's player gives. */
export const CAMPAIGN = 'The Lantern Coast Muster';
export const GM_NAME = 'Priya';
export const PLAYERS = [
  ['Sam', 'Wren of the Lantern Wardens'],
  ['Jo', 'Ash the Reed Cutter'],
  ['Rin', 'Moss of the Reed Ferry'],
  ['Tove', 'Tamsin Lowmarsh'],
  ['Kit', 'Bram of the Sluice'],
  ['Ola', 'Ivy Heronsong'],
];
export const GIVEN_ITEM = 'Reed lamp';
export const PLACE = 'The Mustering Field';

/** A phase that never goes quiet stops the run. */
const QUIET_LIMIT_MS = 60_000;
const VIEWPORT = { width: 1180, height: 820 };

/** The project from the environment: a local Supabase or the hosted test project, never the main one. */
export function checkPerfProject(env) {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '') ?? '';
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  const secret = env.SUPABASE_SECRET_KEY?.trim() ?? '';
  if (!url || !key || !secret) stop('Needs VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY (a local Supabase, or .env.test).');
  if (url.includes(MAIN_PROJECT_REF)) stop('VITE_SUPABASE_URL points at the main project. This only runs on a local Supabase or the test project.');
  const local = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url);
  const hosted = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url);
  if (!local && !hosted) stop('VITE_SUPABASE_URL should be a local Supabase (http://127.0.0.1:<port>) or https://<ref>.supabase.co.');
  return { url, key, secret, local };
}

/** The command line: --browser chromium|webkit, --out <folder>, --local (read a local Supabase's own status). */
export function readArgs(argv) {
  const value = (name) => {
    const i = argv.indexOf(name);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    if (!v || v.startsWith('--')) stop(`${name} needs a value.`);
    return v;
  };
  const withValue = new Set(['--browser', '--out']);
  for (let i = 0; i < argv.length; i += 1) {
    if (withValue.has(argv[i])) i += 1;
    else if (argv[i] !== '--local') stop(`Unknown option ${argv[i]}. Use --browser, --out or --local.`);
  }
  const browser = value('--browser') ?? 'chromium';
  if (!['chromium', 'webkit'].includes(browser)) stop('--browser is chromium or webkit.');
  return { browser, out: value('--out'), local: argv.includes('--local') };
}

const must = (result, what) => {
  if (result.error) stop(`Couldn't ${what}: ${result.error.message}`);
  return result.data;
};

/** Builds the invented campaign with the secret key: seven people signed in, six approved characters, one item each. */
async function buildWorld(project) {
  const admin = createClient(project.url, project.secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const run = Math.random().toString(36).slice(2, 8);
  const password = `P-${crypto.randomUUID()}`;
  const world = { admin, people: [], campaignId: null };
  try {
    for (const [i, name] of [GM_NAME, ...PLAYERS.map(([p]) => p)].entries()) {
      const email = `perf-${run}-${i}@grimoire.test`;
      const made = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), 'make a test person');
      world.people.push({ id: made.user.id, name, email });
    }
    const [gm, ...players] = world.people;
    const campaign = must(await admin.from('campaigns').insert({ name: CAMPAIGN, created_by: gm.id }).select().single(), 'make the campaign');
    world.campaignId = campaign.id;
    must(await admin.from('members').insert({ campaign_id: campaign.id, user_id: gm.id, base_role: 'gm' }), 'add the GM');
    for (const [i, player] of players.entries()) {
      const actor = must(
        await admin
          .from('actors')
          .insert({ campaign_id: campaign.id, kind: 'pc', name: PLAYERS[i][1], owner_type: 'user', owner_user_id: player.id, approval: 'approved', hp_current: 7, hp_max: 9 })
          .select()
          .single(),
        'make a character',
      );
      must(await admin.from('members').insert({ campaign_id: campaign.id, user_id: player.id, base_role: 'player', active_actor_id: actor.id }), 'add a player');
      const items = [{ name: 'Coil of rope', qty: 1 }, ...(i === 5 ? [{ name: GIVEN_ITEM, qty: 1 }] : [])];
      for (const item of items) {
        must(await admin.from('inventory_lines').insert({ campaign_id: campaign.id, actor_id: actor.id, how_got: 'found', ...item }), 'give a character an item');
      }
    }
    for (const person of world.people) {
      const db = createClient(project.url, project.key, { auth: { persistSession: false, autoRefreshToken: false } });
      person.session = must(await db.auth.signInWithPassword({ email: person.email, password }), 'sign a test person in').session;
      await nameAsThemselves(db, person);
    }
    return world;
  } catch (error) {
    await tearDown(world);
    throw error;
  }
}

/**
 * A person saves their own name, signed in as themselves. The app's first-run screen "What should we call you?" stands
 * in front of Your campaigns until the profile's name counts as chosen, and only its owner's own save marks it so (the
 * database's mark_profile_named): a name set with the secret key leaves the question up (the first CI run, 2026-12-07).
 */
export async function nameAsThemselves(db, person) {
  const saved = must(await db.from('profiles').update({ display_name: person.name }).eq('id', person.id).select('named_at'), `name ${person.name}`);
  if (!saved?.[0]?.named_at) stop(`${person.name}'s name didn't count as chosen, so the app would ask "What should we call you?" before the campaign list.`);
}

/** The first lines of a page's visible text, blank lines left out, for a stopped run's report. */
export function firstLines(text, count = 8) {
  return String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, count);
}

/** Where a stopped run leaves one picture per device (CI keeps the folder when the step fails, shard 1). */
export const STOPPED_DIR = 'test-results/perf-count';

/** Removes the campaign (with all its rows) and the seven people. */
async function tearDown(world) {
  if (world.campaignId) await world.admin.from('campaigns').delete().eq('id', world.campaignId);
  for (const person of world.people) await world.admin.auth.admin.deleteUser(person.id);
}

/**
 * One browser and seven separate contexts (each its own storage, as seven devices), each signed in as its person and
 * recording every request it sends: { device, url, method, start, end, bytes }. With `delayMs`, each counted request
 * (a database REST call or rpc) waits that long before it is sent, so a chain of round trips shows as time (spd-2).
 */
async function openDevices(kind, project, world, { delayMs = 0 } = {}) {
  const playwright = await import('@playwright/test');
  const browser = await playwright[kind].launch();
  const records = [];
  const busy = activity();
  const sessionKey = `sb-${new URL(project.url).hostname.split('.')[0]}-auth-token`;
  const devices = [];
  for (const device of DEVICES) {
    const person = device.player === null ? world.people[0] : world.people[device.player + 1];
    // No service worker: its precaching would hold the quiet open, and a player's first visit has none yet either.
    const context = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block' });
    if (delayMs > 0) await context.route('**/rest/v1/**', (route) => delayed(route, delayMs));
    await context.addInitScript(
      ([key, value]) => {
        if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
      },
      [sessionKey, JSON.stringify(person.session)],
    );
    const started = new Map();
    context.on('request', (request) => {
      started.set(request, Date.now());
      busy.began(device.id);
    });
    const finish = async (request, failed) => {
      const end = Date.now();
      let bytes = 0;
      if (!failed) bytes = await request.sizes().then((s) => s.responseBodySize, () => 0);
      records.push({ device: device.id, url: request.url(), method: request.method(), start: started.get(request) ?? end, end, bytes });
      busy.ended(device.id);
    };
    context.on('requestfinished', (request) => void finish(request, false));
    context.on('requestfailed', (request) => void finish(request, true));
    devices.push({ ...device, person, page: await context.newPage() });
  }
  /** Waits until no device (or, given its id, that one device) has a request in flight and none started for QUIET_MS. */
  const quiet = async (what, id) => {
    const limit = Date.now() + QUIET_LIMIT_MS;
    while (!busy.quiet(QUIET_MS, id)) {
      if (Date.now() > limit) stop(`${id ?? 'The devices'} never went quiet after ${what} (${busy.inFlight(id)} requests still in flight after ${QUIET_LIMIT_MS / 1000} s).`);
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  /** For a stopped run: each device's address and the first lines of its visible text, and a picture of each in dir. */
  const snapshot = async (dir) => {
    mkdirSync(dir, { recursive: true });
    const lines = [];
    for (const { id, page } of devices) {
      const text = await page.locator('body').innerText({ timeout: 5_000 }).catch(() => '(its text could not be read)');
      await page.screenshot({ path: join(dir, `${id}.png`), fullPage: true }).catch(() => undefined);
      lines.push(`${id}: ${page.url()}`, ...firstLines(text).map((line) => `  ${line}`));
    }
    return lines;
  };
  return { devices, records, quiet, snapshot, close: () => browser.close() };
}

/** The run in the browsers: the first open, the GM's Next turn, the Pack player's give, each screen opened again. */
async function drive({ devices, quiet }, home, world) {
  const gm = devices.find((d) => d.id === 'gm').page;
  const packer = devices.find((d) => d.id === 'pack-1').page;
  await Promise.all(devices.map(({ page }) => page.goto(home)));
  await Promise.all(devices.map(({ page }) => page.getByRole('button', { name: CAMPAIGN }).first().waitFor({ timeout: 30_000 })));
  await quiet('the campaign list');

  // The first open: from each device's own tap onto its screen. A player's Scene and Pack are a tap past the Player
  // tab, where the campaign lands: that device's clock starts once the Player tab is quiet (#739), so none of the
  // landing's reads count as the Scene's or the Pack's.
  const openAt = {};
  await Promise.all(
    devices.map(async ({ id, screen, page }) => {
      openAt[id] = Date.now();
      await page.getByRole('button', { name: CAMPAIGN }).first().click();
      if (screen === 'players-scene' || screen === 'pack-tab') {
        await menu(page).waitFor({ timeout: 30_000 });
        await quiet('the Player tab opening', id);
        openAt[id] = Date.now();
        await openTab(page, screen === 'pack-tab' ? 'Pack' : 'Scene');
      }
    }),
  );
  await quiet('the first open');

  // Not counted: the GM starts a session and an expedition, so Next turn is there.
  const setupAt = Date.now();
  await gm.getByRole('button', { name: 'Start session' }).click();
  await openDepart(gm);
  await departStart(gm, PLACE);
  const nextTurn = await openStep(gm);
  await quiet('the expedition starting');

  // Next turn, timed (spd-2): on the GM's Scene from his tap, and on each players' Scene, which shows the turn.
  const turnAt = Date.now();
  const turnWatched = devices
    .filter(({ screen }) => screen === 'gm-scene' || screen === 'players-scene')
    .map(({ id, screen, page }) => ({ mark: turnTwo(page), step: { step: 'next-turn', words: 'Next turn', kind: id === 'gm' ? 'tap' : 'change', device: id, screen } }));
  const shown = await timeTap(gm, () => nextTurn.click(), turnWatched);
  await turnTwo(gm).waitFor({ timeout: 30_000 });
  await quiet('Next turn');

  const moveAt = Date.now();
  const gave = packer.getByText(new RegExp(`^Gave ${GIVEN_ITEM}`));
  const give = await readyToGive(packer, GIVEN_ITEM);
  shown.push(...(await timeTap(packer, () => give.click(), [{ mark: gave, step: { step: 'give', words: 'Give an item', kind: 'tap', device: 'pack-1', screen: 'pack-tab' } }])));
  await gave.first().waitFor({ timeout: 30_000 });
  await quiet('the move');
  // Each screen opened again (spd-2), timed only: its requests are counted in no phase.
  const reopenAt = Date.now();
  shown.push(...(await timeReopens(devices, quiet)));

  const others = world ? await othersTap(devices, quiet, world) : null; // counted apart (scripts/perf-others.mjs)
  // The GM's encounter taps (ST4, #1204), timed only (scripts/perf-encounter.mjs).
  if (world) shown.push(...(await timeGmEncounter(gm, world, quiet, resolve(STOPPED_DIR))));
  // One tap of each group the device copy shows at once (#916), timed only (scripts/perf-taps.mjs).
  if (world) shown.push(...(await timeGroupTaps(devices, quiet, world, CAMPAIGN, { untimed: (page, step) => saveUntimed(page, step, resolve(STOPPED_DIR)) })));
  const dungeon = world ? await dungeonTaps(devices, quiet, world, CAMPAIGN) : null; // last (scripts/perf-dungeon.mjs)
  return { openAt, setupAt, turnAt, moveAt, reopenAt, shown, dungeon, others };
}

/**
 * The result scripts/perf-count.mjs reads, from the records and the phases' times: the first open runs from each
 * device's own tap to the GM's set-up (not counted), Next turn from its tap to the move's, the move from its tap to the
 * screens opened again (not counted: they are timed only). `shown` carries the timed steps' measures (spd-2).
 */
export function resultOf(records, { openAt, setupAt, turnAt, moveAt, reopenAt = Infinity, shown = null, dungeon = null, others = null }) {
  const ids = DEVICES.map((d) => d.id);
  const before = (end) => records.filter((r) => r.start < end);
  return {
    dungeon: dungeonResult(before, dungeon, ids),
    others: othersResult(before, others, ids),
    shown,
    devices: DEVICES.map(({ id, screen, firstOpen }) => ({ id, screen, ...(firstOpen ? { firstOpen } : {}) })),
    phases: {
      open: tally(before(setupAt), { at: openAt, devices: ids }),
      turn: tally(before(moveAt), { at: turnAt, devices: ids }),
      move: tally(before(reopenAt), { at: moveAt, devices: ids }),
    },
    sizes: sizes(records),
    tapMs: { turn: tapMs(before(moveAt), 'gm', turnAt), move: tapMs(before(reopenAt), 'pack-1', moveAt) },
  };
}

/** The real steps; the tests give their own to check the order and that the campaign is always removed. */
export const perfRunSteps = { buildWorld, tearDown, startApp: (project) => serveApp(project, stop), openDevices, drive, timeRead, seedHook };

/** When the drive stops: what each device shows, printed, with its picture saved under STOPPED_DIR. */
async function describeStop(browsers, log) {
  if (!browsers.snapshot) return;
  const dir = resolve(STOPPED_DIR);
  try {
    const lines = await browsers.snapshot(dir);
    log(`The run stopped. What each device showed (pictures in ${dir}):\n${lines.join('\n')}`);
  } catch (error) {
    log(`The run stopped, and the devices' pictures couldn't be saved: ${error?.message ?? error}`);
  }
}

export async function run({ argv, env, log = console.log, steps = perfRunSteps }) {
  const args = readArgs(argv);
  // The project is checked before anything is made, served or opened.
  const project = checkPerfProject(env);
  const out = resolve(args.out ?? `test-results/perf/${new Date().toISOString().replace(/[:.]/g, '-')}`);
  mkdirSync(out, { recursive: true });
  const world = await steps.buildWorld(project);
  try {
    await steps.seedHook(project, world, DEVICES.find((d) => d.firstOpen).player);
    const app = await steps.startApp(project);
    try {
      const browsers = await steps.openDevices(args.browser, project, world, { delayMs: REQUEST_DELAY_MS });
      try {
        let times;
        try {
          times = await steps.drive(browsers, app.url, world);
        } catch (error) {
          await describeStop(browsers, log);
          throw error;
        }
        // All quiet: the read function timed, seven callers at once (#727); never gated, so a failure is only said.
        const read = await steps.timeRead(project, world).catch((error) => ({ name: 'scene_for_players', rounds: [], error: error?.message ?? String(error) }));
        // The speed budgets hold on a local database only: on the test project times are reported only (ruling B8).
        const result = { ...resultOf(browsers.records, times), read, timeGated: project.local };
        const where = project.local ? 'a local Supabase' : 'the test project (times reported only, ruling B8)';
        const report = `Seven devices on ${where}, ${args.browser}.\n\n${formatReport(result, MOVED_SCREENS)}${[...othersLines(result), ...dungeonLines(result)].map((line) => `\n${line}`).join('')}`;
        writeFileSync(join(out, 'report.md'), `${report}\n`);
        writeFileSync(join(out, 'records.json'), `${JSON.stringify({ times, records: browsers.records }, null, 1)}\n`);
        log(report);
        log(`\nWritten to ${out}`);
        return { result, fails: [...allFails(result, MOVED_SCREENS), ...othersFails(result), ...doorsFails(result.dungeon?.doors)], out };
      } finally {
        await browsers.close();
      }
    } finally {
      await app.stop();
    }
  } finally {
    await steps.tearDown(world);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  let env = { ...process.env };
  if (argv.includes('--local')) {
    const { execFileSync } = await import('node:child_process');
    env = { ...env, ...envFromStatus(execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32' })) };
  } else if (!env.VITE_SUPABASE_URL) {
    try {
      process.loadEnvFile('.env.test');
      env = { ...process.env };
    } catch {
      // checkPerfProject says what is missing.
    }
  }
  run({ argv, env })
    .then(({ fails }) => process.exit(fails.length ? 1 : 0))
    .catch((error) => {
      console.error(`perf:count stopped: ${error instanceof PerfStop ? error.message : (error.stack ?? error)}`);
      process.exit(1);
    });
}
