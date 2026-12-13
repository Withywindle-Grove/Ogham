// The reveal glow (ST5, spd-4; page 90, approved 2026-12-12), in a real browser on the layout page: ?revealed=arrive
// has a hit not yet shown, and `window.__revealArrives()` is the GM's "Show players" while the player's Scene is open.
// What it checks, in plain words:
//   * the card lands with the Selected fill and the Selected-edge ring at its first frame (0 ms), its words readable;
//   * by 500 ms the glow is over and the card is its own look again (the 450 ms fade, once): the fade's own timing ends
//     by 500 ms, and once it has run the card is its own look (timed by the animation, not the wall clock);
//   * with reduced motion there is no fade: the fill and ring hold at 500 ms, and are gone after 1 s;
//   * a card there when the Scene opened (?revealed=1) never glows;
//   * at 1180, 1024 and 375 px, light and dark: nothing overflows, no text under 14 px, every tap 44 px.
// Each width and scheme saves its pictures at 0 ms and after 500 ms (the built screen beside page 90's frames).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openScene(page: Page, flag: 'arrive' | '1') {
  await page.goto(`/layout.html?as=player&placePage=spots&session=running&revealed=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  // A tablet and a PC reach the Scene through the Menu bar's drawer, a phone through its tab bar (#1168).
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

const card = (page: Page) => page.locator('.prompt-slot .call-card--encounter');

/** The GM shows the words while the Scene is open; the card lands. */
async function revealArrives(page: Page) {
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __revealArrives: () => Promise<boolean> }).__revealArrives())).toBe(true);
  await expect(card(page).getByText('Two grey shapes rise from the weed and reach for the oars.')).toBeVisible();
}

/** The card's fill and shadow now, and the Selected tokens' colours, as the browser computes them. */
function lookOf(page: Page) {
  return card(page).evaluate((el) => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--selected)';
    probe.style.color = 'var(--selected-edge)';
    document.body.append(probe);
    const tokens = getComputedStyle(probe);
    const selected = tokens.backgroundColor;
    const edge = tokens.color;
    probe.remove();
    const own = getComputedStyle(el);
    return { background: own.backgroundColor, shadow: own.boxShadow, selected, edge, running: el.getAnimations().length };
  });
}

/** Holds the glow at its first frame (0 ms), as page 90's frames draw it. */
const holdAtStart = (page: Page) =>
  card(page).evaluate((el) => {
    for (const a of el.getAnimations()) {
      a.pause();
      a.currentTime = 0;
    }
    return el.getAnimations().length;
  });

const releaseHold = (page: Page) => card(page).evaluate((el) => el.getAnimations().forEach((a) => a.play()));

/**
 * When the glow ends, in ms from its first frame, as the browser times it (the fade's own clock, not the test's: a
 * slow CI browser can take longer than 500 ms of wall clock to step 450 ms of animation).
 */
const glowEnds = (page: Page) =>
  card(page).evaluate((el) => Math.max(...el.getAnimations().map((a) => Number(a.effect?.getComputedTiming().endTime ?? Infinity))));

/** Waits, within the test's time, until the glow has run to its end (a glow that never ends fails here). */
const glowFinished = (page: Page) =>
  card(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => undefined));

/**
 * Stops the page's timers 50 ms ahead of its clock. Reading the clock and pausing it are two round trips, and the page's
 * clock moves between them (at least every 100 ms), so a pause aimed at a time already gone is refused ("Cannot
 * fast-forward to the past"). Playwright stops the clock before it refuses, so the clock read again stands still and a
 * second try always lands. A small jump, so none of the app's own timers (the 1 s "Catching up…") fire early.
 */
async function pauseClockNow(page: Page) {
  for (let attempt = 1; ; attempt++) {
    const now = await page.evaluate(() => Date.now());
    try {
      await page.clock.pauseAt(now + 50);
      return;
    } catch (error) {
      if (attempt >= 2 || !String(error).includes('Cannot fast-forward to the past')) throw error;
    }
  }
}

const HEIGHT = { 1180: 820, 1024: 1366, 375: 812 } as const;

for (const width of [1180, 1024, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the reveal glow on the players' Scene (${width} px, ${scheme})`, () => {
      // The layout config runs with reduced motion (playwright.config.ts); the fade is checked with motion on.
      test.use({ viewport: { width, height: HEIGHT[width] }, colorScheme: scheme, reducedMotion: 'no-preference' });

      // Purpose (spd-4; 90-1, 90-2, 90-3, 90-P): the card lands with the Selected fill and ring, its words readable at
      // once; by 500 ms it is its own look again, the fade run once.
      test('lands with the Selected fill and ring, gone by 500 ms', async ({ page }) => {
        // The page's timers stand still from just before the reveal lands: the app takes the glow's class away 1 s
        // after (REVEAL_GLOW_MS), and a slow CI browser can take longer than that to draw the held first frame's
        // picture and checks, so the class went and the fade was cancelled mid-test. The fade itself runs on the
        // browser's animation clock, which this does not stop.
        await page.clock.install();
        await openScene(page, 'arrive');
        await pauseClockNow(page);
        await expect(card(page)).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __revealArrives: () => Promise<boolean> }).__revealArrives())).toBe(true);
        // The page's timers step 20 ms at a time until the card lands, far short of the class's 1 s.
        for (let step = 0; step < 20 && (await card(page).count()) === 0; step++) await page.clock.runFor(20);
        await expect(card(page).getByText('Two grey shapes rise from the weed and reach for the oars.')).toBeVisible();
        expect(await holdAtStart(page)).toBe(1);
        await card(page).scrollIntoViewIfNeeded();
        const start = await lookOf(page);
        expect(start.background).toBe(start.selected);
        expect(start.shadow).toContain(start.edge);
        const box = await card(page).boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
        await page.screenshot({ path: `test-results/layout-screens/reveal-glow-${width}-${scheme}-0ms.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await glowEnds(page)).toBeLessThanOrEqual(500);
        await releaseHold(page);
        await glowFinished(page);
        const after = await lookOf(page);
        expect(after.running).toBe(0);
        expect(after.background).not.toBe(after.selected);
        expect(after.shadow).not.toContain(after.edge);
        await page.screenshot({ path: `test-results/layout-screens/reveal-glow-${width}-${scheme}-500ms.png` });
        // Time runs again: the class goes and the card stays its own look.
        await page.clock.resume();
        await expect(card(page)).not.toHaveClass(/reveal-glow/);
      });
    });
  }
}

test.describe('the reveal glow with reduced motion (1024 px)', () => {
  test.use({ viewport: { width: 1024, height: 1366 }, colorScheme: 'light', reducedMotion: 'reduce' });

  // Purpose (spd-4, reduced motion): no fade: the fill and ring hold at 500 ms, then go at once after 1 s.
  test('holds the fill and ring for 1 s, then they go', async ({ page }) => {
    await openScene(page, 'arrive');
    await revealArrives(page);
    await page.waitForTimeout(500);
    const held = await lookOf(page);
    expect(held.background).toBe(held.selected);
    expect(held.shadow).toContain(held.edge);
    await page.waitForTimeout(700);
    const gone = await lookOf(page);
    expect(gone.background).not.toBe(gone.selected);
    expect(gone.running).toBe(0);
  });
});

test.describe('a card there when the Scene opened (1180 px)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'no-preference' });

  // Purpose (spd-4): a reveal already standing when the screen opens does not glow.
  test('does not glow', async ({ page }) => {
    await openScene(page, '1');
    await expect(card(page)).toBeVisible();
    const look = await lookOf(page);
    expect(look.running).toBe(0);
    expect(look.background).not.toBe(look.selected);
  });
});
