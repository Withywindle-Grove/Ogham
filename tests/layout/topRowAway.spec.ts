// The top row slides away on every screen, for players and the GM (#1461; Francis 20 Dec 2026), on the layout page's
// invented harbour. What it checks, in plain words:
//   1. A player's Scene at 1180 px: at the top the Menu bar is in view; scrolled down it has slid away (above the
//      screen); a scroll up of about 150 px brings it back; back at the top it is as built.
//   2. A player's Scene on a phone (375 px): the same slide.
//   3. The GM's Players tab at 1180 px: the Menu bar slides away too, and the Compact time strip under it (DG2) stays
//      in view at the top with its Next turn; the GM's Scene keeps its own fold (the strip stays in view;
//      headerFold.spec.ts checks the rest).
//   4. The keyboard's focus moving into the bar brings it back; the focus on the kept Compact strip's Next turn leaves
//      the bar away and the page where it was, and a click there turns the turn.
//   5. The GM's Rules tab between expeditions (its Compact strip empty): the whole row slides away.
//   6. Nothing scrolls sideways, no target under 44 px, and axe finds no serious problem, light and dark.
// Named pictures go to test-results/layout-screens (tra-…). Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const HARBOUR = /The Drowned Marches of the Lantern Coast/;

const row = (page: Page) => page.locator('.top-row').first();

/** Scrolls the window to `y`, in steps, as a finger or a wheel does, and lets a frame pass. */
async function scrollTo(page: Page, y: number) {
  await page.evaluate(async (to) => {
    const from = window.scrollY;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      window.scrollTo(0, from + ((to - from) * i) / steps);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, y);
}

/** The bar's bottom edge on screen (its right group, ✉ and the rest): at or under 0 (plus the safe area, none here) it has
 * slid away. What hangs below the bar stays, so the row's own bottom is not the bar's. */
const barBottom = (page: Page) => row(page).locator('.top-row__end').first().evaluate((el) => el.getBoundingClientRect().bottom);

async function openPlayerScene(page: Page) {
  await page.goto('/layout.html?as=player&placePage=spots&session=running');
  await page.getByRole('button', { name: HARBOUR }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('group', { name: 'Scene facts' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Scrolls to the foot of the page (again while it grows) until the row has slid away; returns the foot. */
async function scrollDown(page: Page) {
  let max = 0;
  await expect
    .poll(async () => {
      max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      await scrollTo(page, max);
      return page.locator('.top-row--away').count();
    })
    .toBe(1);
  await expect.poll(() => barBottom(page)).toBeLessThanOrEqual(1);
  return max;
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the top row slides away (1180 px, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

    // Purpose (1): on a player's Scene the Menu bar slides away on a scroll down, comes back on a scroll up of about
    // 150 px (not on a shorter one), and is as built at the top.
    test("a player's Scene", async ({ page }) => {
      await openPlayerScene(page);
      await expect(row(page)).not.toHaveClass(/top-row--away/);
      await page.screenshot({ path: `test-results/layout-screens/tra-1-player-top-1180-${scheme}.png` });
      const max = await scrollDown(page);
      // The harbour's Scene is long enough to scroll back 150 px and still be past the row.
      expect(max).toBeGreaterThanOrEqual(400);
      await page.screenshot({ path: `test-results/layout-screens/tra-2-player-away-1180-${scheme}.png` });
      // Away, the row's bar is still in the page for a screen reader and the Tab key: axe finds no serious problem.
      expect(await accessibilityProblems(page)).toEqual([]);
      await scrollTo(page, max - 100);
      await expect(row(page)).toHaveClass(/top-row--away/);
      await scrollTo(page, max - 200);
      await expect(row(page)).not.toHaveClass(/top-row--away/);
      await expect.poll(() => row(page).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
      await page.screenshot({ path: `test-results/layout-screens/tra-3-player-back-1180-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await scrollTo(page, 0);
      await expect(row(page)).not.toHaveClass(/top-row--away/);
    });

    // Purpose (4): the keyboard's focus moving into the slid-away row brings it back, in view.
    test('the focus brings it back', async ({ page }) => {
      await openPlayerScene(page);
      await scrollDown(page);
      // The focus starts outside the row (the page's own heading may hold it as the screen opens).
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await row(page).getByRole('button').first().focus();
      await expect(row(page)).not.toHaveClass(/top-row--away/);
      await expect.poll(() => row(page).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
    });

    // Purpose (3): the GM's Players tab slides its Menu bar away too and keeps the Compact time strip in view; on the GM's Scene the row never slides away, as it
    // folds its own way (the strip stays in view).
    test("the GM's Players tab and Scene", async ({ page }) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running');
      await page.getByRole('button', { name: HARBOUR }).click();
      await expect(page.getByText('Opening…')).toHaveCount(0);
      await expect(page.locator('.time-strip .scene-band')).toBeVisible();
      // The Scene: scrolled down, the strip and not the slide.
      const foot = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      await scrollTo(page, foot);
      await expect(row(page)).not.toHaveClass(/top-row--away/);
      await page.screenshot({ path: `test-results/layout-screens/tra-4-gm-scene-strip-1180-${scheme}.png` });
      // Players, through the drawer's Sections.
      await scrollTo(page, 0);
      await openTab(page, 'Players');
      const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      // The Players page is long enough to scroll past the row.
      expect(max).toBeGreaterThan(120);
      await scrollDown(page);
      // The Compact time strip hangs below the bar (DG2): the bar slides away, the strip and its Next turn stay in view,
      // at the top of the screen.
      const compact = row(page).locator('.time-strip--compact');
      await expect(compact).toBeVisible();
      // At the top: only the strip's own margins (two small spaces) above it, never the bar's height.
      await expect.poll(() => compact.evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeLessThanOrEqual(24);
      expect(await compact.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
      await expect(compact.getByRole('button', { name: /Next turn/ })).toBeInViewport();
      await page.screenshot({ path: `test-results/layout-screens/tra-5-gm-players-away-1180-${scheme}.png` });
      // The kept strip's Next turn: the focus landing on it (a mouse-down focuses a button in Chromium) neither scrolls
      // the page nor brings the bar back over it, so the button stays under the pointer.
      const heading = (await compact.locator('.time-strip__compact-title').innerText()).trim();
      const next = compact.getByRole('button', { name: /Next turn/ });
      const before = await page.evaluate(() => window.scrollY);
      await next.focus();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))));
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
      await expect(row(page)).toHaveClass(/top-row--away/);
      await expect.poll(() => barBottom(page)).toBeLessThanOrEqual(1);
      // A click with the focus elsewhere (the mouse-down focuses it) lands on Next turn and turns the turn.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const box = await next.boundingBox();
      await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
      await expect(compact.locator('.time-strip__compact-title')).not.toHaveText(heading);
    });

    // Purpose (5): between expeditions the GM's Compact strip's slot is there but empty, drawn as nothing; the bar still
    // slides fully away (it never stays in place, faded, over the page).
    test("the GM's Rules tab with no expedition", async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Reedmouth Delve/ }).click();
      await expect(page.getByText('Opening…')).toHaveCount(0);
      // Rules, the GM's longest page here.
      await openTab(page, 'Rules');
      await expect(row(page).locator('.time-strip--compact')).toHaveCount(0);
      await expect(row(page).locator(':scope > .top-row__below')).toHaveCount(1);
      // The page is short at 820 px tall: a tablet with its keyboard up, or a PC window made short, leaves room to scroll.
      await page.setViewportSize({ width: 1180, height: 420 });
      await scrollDown(page);
      await expect.poll(() => row(page).evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1);
    });
  });
}

test.describe('the top row slides away (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light', reducedMotion: 'reduce' });

  // Purpose (2): on a phone the player's row slides away and comes back the same way.
  test("a player's Scene on a phone", async ({ page }) => {
    await openPlayerScene(page);
    const max = await scrollDown(page);
    await page.screenshot({ path: 'test-results/layout-screens/tra-P1-player-away-375-light.png' });
    await scrollTo(page, max - 200);
    await expect(row(page)).not.toHaveClass(/top-row--away/);
    expect(await layoutProblems(page)).toEqual([]);
  });
});
