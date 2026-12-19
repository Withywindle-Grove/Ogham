// The GM's header folds when idle (FB-14, #1412; ff-6; page 94 ⚑6), on the layout page's invented harbour, the GM
// signed in, with a fake clock. What it checks, in plain words:
//   1. The switch "Fold the header when idle" is one more row of This device in the GM's drawer, off at first; a tap
//      turns it on and leaves the drawer open. A phone has no such row: its strip never brings the band back (ff-5).
//   2. With the switch on, the band brought back over the page by a scroll up folds to the strip after a minute with
//      no tap, scroll or key; a key press inside the minute starts it again.
//   3. With the switch off, the band stays after the minute.
// Named pictures go to test-results/layout-screens for sitting C (fb14-…). Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const HARBOUR = /The Drowned Marches of the Lantern Coast/;
const SWITCH = 'Fold the header when idle';

async function openGm(page: Page, idle: boolean | null) {
  await page.clock.install();
  if (idle !== null) await page.addInitScript((on) => localStorage.setItem('grimoire.idleFold', on ? 'on' : 'off'), idle);
  await page.goto('/layout.html?as=gm&placePage=spot&session=running');
  await page.getByRole('button', { name: HARBOUR }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.locator('.time-strip .scene-band')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const row = (page: Page) => page.locator('.top-row').first();
const strip = (page: Page) => row(page).locator('.top-row__fold-turn');
const shownBand = (page: Page) => row(page).locator('.top-row__fold-band--shown');

/**
 * Scrolls the window to `y`, in steps, as a finger or a wheel does, then rests there two frames, as a finger stops: the
 * fold reads the scroll a frame after its event, so without the rest a scroll back up began before the fold had read
 * the foot of the page, and Linux WebKit then measured the 200 px up from short of the foot (FB-14, #1412).
 */
async function scrollTo(page: Page, y: number) {
  await page.evaluate(async (to) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
    const from = window.scrollY;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      window.scrollTo(0, from + ((to - from) * i) / steps);
      await frame();
    }
    await frame();
    await frame();
  }, y);
}

/** Scrolls to the foot of the page until the strip shows, then 200 px back up, which brings the band back over it. */
async function bandBack(page: Page) {
  let max = 0;
  await expect
    .poll(async () => {
      max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      await scrollTo(page, max);
      return strip(page).count();
    })
    .toBe(1);
  await scrollTo(page, max - 200);
  await expect(shownBand(page).locator('.scene-band')).toBeVisible();
}

test.describe("the GM's idle fold (1180 px, light)", () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light' });

  // Purpose (ff-6): the switch is one more row of This device, off unless the GM turns it on; a tap turns it on and
  // leaves the drawer open, as the theme and the text size do.
  test('the switch in This device', async ({ page }) => {
    await openGm(page, null);
    await row(page).getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /App settings, sign out/ }).click();
    const on = page.getByRole('switch', { name: SWITCH });
    await expect(on).toHaveAttribute('aria-checked', 'false');
    await on.click();
    await expect(on).toHaveAttribute('aria-checked', 'true');
    await expect(on).toBeVisible();
    expect((await on.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page, '.nav-drawer')).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/fb14-switch-1180-light.png' });
    expect(await page.evaluate(() => localStorage.getItem('grimoire.idleFold'))).toBe('on');
  });

  // Purpose (FB-14): with the switch on, a minute with no tap, scroll or key folds the band back over the page to the
  // strip; a key press inside the minute starts the minute again.
  test('on: the band folds after the idle minute', async ({ page }) => {
    await openGm(page, true);
    await bandBack(page);
    await page.clock.fastForward(40_000);
    await expect(shownBand(page)).toHaveCount(1);
    // A key press inside the minute starts the minute again.
    await page.keyboard.press('Shift');
    await page.clock.fastForward(40_000);
    await expect(shownBand(page)).toHaveCount(1);
    await page.clock.fastForward(21_000);
    await expect(shownBand(page)).toHaveCount(0);
    await expect(strip(page)).toBeVisible();
    await expect(row(page).getByRole('button', { name: 'Next turn' })).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/fb14-idle-strip-1180-light.png' });
  });

  // Purpose (ff-6): with the switch off, as on a new device, the band stays however long the GM is idle.
  test('off: the band stays', async ({ page }) => {
    await openGm(page, false);
    await bandBack(page);
    await page.clock.fastForward(120_000);
    await expect(shownBand(page).locator('.scene-band')).toBeVisible();
  });
});

test.describe("the GM's phone: no idle fold switch (375 px, light)", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light' });

  // Purpose (ff-5, FB-14): a phone shows the strip only and never the band back, so its This device has no idle switch.
  test('no switch on a phone', async ({ page }) => {
    await openGm(page, null);
    await row(page).getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /App settings, sign out/ }).click();
    await expect(page.getByText('Text size')).toBeVisible();
    await expect(page.getByRole('switch', { name: SWITCH })).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/fb14-device-375-light.png' });
  });
});
