// The request counter's timed steps (spd-2, ST1 #1198; spec speed-table): the wait added to each request to the
// database, and the time from a tap to its result on screen, on the tapper's device and on the others. Used by
// scripts/perf-run.mjs; scripts/perf-count.mjs holds the budgets and the gate.
// The tap's time is noted in the page (the click's capture phase, before the app's own handler runs); the result's
// time is when Playwright sees its mark on screen. All seven devices run on this computer, on one clock.
import { countedRead } from './perf-count.mjs';

/** How long a timed step waits for its result on screen before it counts as not shown (null). */
export const SHOWN_LIMIT_MS = 10_000;

/** A routed request: a counted one (a database REST call or rpc) waits `ms` before it is sent; any other goes at once. */
export async function delayed(route, ms, wait = (t) => new Promise((r) => setTimeout(r, t))) {
  const request = route.request();
  if (countedRead(request.url(), request.method())) await wait(ms);
  return route.continue();
}

/** One timed step's measure, for scripts/perf-count.mjs: ms from the tap to the result on screen, null when not shown. */
export function measure({ step, words, kind, device, screen }, tappedAt, seenAt) {
  return { step, words, kind, device, screen, ms: seenAt === null ? null : Math.max(0, Math.round(seenAt - tappedAt)) };
}

/** When `locator` is on screen, in ms on this computer's clock; null when it is not within SHOWN_LIMIT_MS. */
const shownAt = (locator) =>
  locator
    .filter({ visible: true })
    .first()
    .waitFor({ state: 'visible', timeout: SHOWN_LIMIT_MS })
    .then(
      () => Date.now(),
      () => null,
    );

/** Notes, in the page, the time of its next click (the capture phase: before the app's own handler runs). */
const armTap = (page) =>
  page.evaluate(() => {
    window.__perfTapAt = null;
    window.addEventListener('click', () => (window.__perfTapAt ??= Date.now()), { capture: true, once: true });
  });

/** The time the armed click came, or `fallback` when the page did not note one. */
const tapAt = (page, fallback) => page.evaluate(() => window.__perfTapAt).then((at) => at ?? fallback, () => fallback);

/** A player's main tab. */
export const nav = (page, name) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name });

/** A GM's section tab. */
const gmNav = (page, name) => page.getByRole('navigation', { name: 'Campaign sections' }).getByRole('button', { name });

/** The band's heading once the turn has moved on (la-15: "Dungeon, turn 2", no place name). */
export const turnTwo = (page) => page.getByRole('heading', { name: /, turn 2$/ });

/**
 * Each screen's way to be opened again: the other tab it leaves for, its own tab, and the mark that it is shown. The
 * Player tab is kept drawn while hidden (KeptTab), so its mark is its own tab marked as the page.
 */
export const REOPEN = {
  // The band's session line (only the GM's whole band has it): Next turn stays on the Players tab, in the compact strip.
  'gm-scene': { away: (page) => gmNav(page, /^Players/), back: (page) => gmNav(page, /^Scene/), shown: (page) => page.getByRole('button', { name: /Change the number$/ }) },
  'players-scene': { away: (page) => nav(page, 'Player'), back: (page) => nav(page, 'Scene'), shown: turnTwo },
  'player-tab': { away: (page) => nav(page, 'Scene'), back: (page) => nav(page, 'Player'), shown: (page) => page.locator('nav[aria-label="Main"] button[aria-current="page"]', { hasText: 'Player' }) },
  'pack-tab': { away: (page) => nav(page, 'Player'), back: (page) => nav(page, 'Pack'), shown: (page) => page.getByText('Coil of rope') },
};

/**
 * Taps `tap` on `page` and times its result: `watched` is each device to time, with its mark and its measure's fields.
 * The marks are watched before the tap, so a result that comes at once is seen. Returns the measures.
 */
export async function timeTap(page, tap, watched) {
  const seen = watched.map(({ mark }) => shownAt(mark));
  await armTap(page);
  const before = Date.now();
  await tap();
  const tapped = await tapAt(page, before);
  return (await Promise.all(seen)).map((seenAt, i) => measure(watched[i].step, tapped, seenAt));
}

/**
 * Each screen opened again (spd-2), one device at a time: it goes to another tab and goes quiet, then back, timed from
 * that tap. A mark still on screen on the other tab would time nothing: the step is then marked `untimed` and said so.
 */
export async function timeReopens(devices, quiet) {
  const shown = [];
  for (const { id, screen, page } of devices) {
    const way = REOPEN[screen];
    await way.away(page).click();
    await quiet(`${id} leaving its screen`, id);
    const early = (await way.shown(page).filter({ visible: true }).count()) > 0;
    const words = early ? 'Opened again (its mark showed on the other tab: not timed)' : 'Opened again';
    const step = { step: 'reopen', words, kind: 'reopen', device: id, screen };
    if (early) {
      await way.back(page).click();
      shown.push({ ...measure(step, 0, null), untimed: true });
    } else {
      shown.push(...(await timeTap(page, () => way.back(page).click(), [{ mark: way.shown(page), step }])));
    }
    await quiet(`${id} opening its screen again`, id);
  }
  return shown;
}

