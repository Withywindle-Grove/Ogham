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
export function measure({ step, words, kind, device, screen }, tappedAt, shown) {
  return { step, words, kind, device, screen, ms: shown === null ? null : Math.max(0, Math.round(shown - tappedAt)) };
}

/** How often a timed wait looks at the page, in ms: a time is at most about this much late. */
export const LOOK_EVERY_MS = 15;

/**
 * When `locator` is on screen (or, with `gone`, no longer there), in ms on this computer's clock; null when that has
 * not come within `timeout`. It looks every LOOK_EVERY_MS. Playwright's own waitFor looks only every 500 ms after its
 * first moments, so a time taken with it is up to half a second too high: never time a step with it.
 */
export async function seenAt(locator, { timeout = SHOWN_LIMIT_MS, gone = false } = {}) {
  const until = Date.now() + timeout;
  for (;;) {
    // A look can fail while the page loads again: the next look tells.
    const there = await locator.isVisible().catch(() => null);
    const now = Date.now();
    if (there !== null && there !== gone) return now;
    if (now >= until) return null;
    await new Promise((r) => setTimeout(r, LOOK_EVERY_MS));
  }
}

/** When `locator`'s first visible match is on screen; null when it is not within SHOWN_LIMIT_MS. */
const shownAt = (locator) => seenAt(locator.filter({ visible: true }).first());

/** Notes, in the page, the time of its next click (the capture phase: before the app's own handler runs). */
const armTap = (page) =>
  page.evaluate(() => {
    window.__perfTapAt = null;
    window.addEventListener('click', () => (window.__perfTapAt ??= Date.now()), { capture: true, once: true });
  });

/** The time the armed click came, or `fallback` when the page did not note one. */
const tapAt = (page, fallback) => page.evaluate(() => window.__perfTapAt).then((at) => at ?? fallback, () => fallback);

/** The ≡ that opens the drawer; on a tablet the tabs are the drawer's Sections rows (mpd-1, mpd-2; #1167). */
export const menu = (page) => page.getByRole('button', { name: 'Menu' }).first();
/** The drawer's Sections row whose words start with `name` (a row may add what waits, "Pack, 2 new", "Players 2"). */
const section = (page, name) => page.getByRole('region', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${name}`) });
/** Opens the drawer and taps the Sections row whose words start with `name`. */
export const goTo = async (page, name) => {
  await menu(page).click();
  await section(page, name).click();
};

/**
 * The GM's step button ("Next turn"; "Next day" on a day's clock), shown: a first tap on Move on unfolds it (#1669;
 * 97-G25), and it stays unfolded after a step. Where Move on has no step yet (no expedition) it has nothing to unfold,
 * so this waits until it has. Call it before a counted or timed step, which starts at the step's own tap.
 */
export async function openStep(gm) {
  const step = gm.getByRole('group', { name: 'Move on', exact: true }).getByRole('button', { name: /^Next (turn|day)$/ });
  const folded = gm.getByRole('button', { name: 'Move on', exact: true, expanded: false });
  await step.or(folded).first().waitFor({ timeout: 30_000 });
  if ((await step.count()) === 0) await folded.click();
  await step.waitFor({ timeout: 30_000 });
  return step;
}

/** The band's heading once the turn has moved on (la-15: "Dungeon, turn 2", no place name). */
export const turnTwo = (page) => page.getByRole('heading', { name: /, turn 2$/ });

/**
 * Each screen's way to be opened again, through the drawer (a tablet has no tab row since the menu put-away, #1167):
 * the Sections row it leaves for, its own row, and the mark that it is shown. The Player tab is kept drawn while hidden
 * (KeptTab, the `hidden` attribute), so its mark, its Vitals, shows only while the tab does.
 */
export const REOPEN = {
  // The session in the header's bar (only the GM's Scene has it): Next turn stays on the Players tab, in the compact strip.
  'gm-scene': { away: 'Players', back: 'Scene', shown: (page) => page.getByRole('button', { name: /Change the number$/ }) },
  'players-scene': { away: 'Player', back: 'Scene', shown: turnTwo },
  'player-tab': { away: 'Scene', back: 'Player', shown: (page) => page.getByRole('region', { name: 'Vitals' }) },
  'pack-tab': { away: 'Player', back: 'Pack', shown: (page) => page.getByText('Coil of rope') },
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
  return (await Promise.all(seen)).map((at, i) => measure(watched[i].step, tapped, at));
}

/**
 * Each screen opened again (spd-2), one device at a time: it goes to another tab and goes quiet, then back, timed from
 * that tap. A mark still on screen on the other tab would time nothing: the step is then marked `untimed` and said so.
 */
export async function timeReopens(devices, quiet) {
  const shown = [];
  for (const { id, screen, page } of devices) {
    const way = REOPEN[screen];
    await goTo(page, way.away);
    await quiet(`${id} leaving its screen`, id);
    const early = (await way.shown(page).filter({ visible: true }).count()) > 0;
    const words = early ? 'Opened again (its mark showed on the other tab: not timed)' : 'Opened again';
    const step = { step: 'reopen', words, kind: 'reopen', device: id, screen };
    // The drawer opens before the clock starts: the timed tap is the Sections row's, as the tab's was.
    await menu(page).click();
    if (early) {
      await section(page, way.back).click();
      shown.push({ ...measure(step, 0, null), untimed: true });
    } else {
      shown.push(...(await timeTap(page, () => section(page, way.back).click(), [{ mark: way.shown(page), step }])));
    }
    await quiet(`${id} opening its screen again`, id);
  }
  return shown;
}
