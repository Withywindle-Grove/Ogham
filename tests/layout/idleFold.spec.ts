// The GM's header folds when idle (FB-14, #1412; ff-6; page 94 ⚑6), on the layout page's invented harbour, the GM
// signed in, with a fake clock. What it checks, in plain words:
//   1. The switch "Fold the header when idle" is one more row of This device in the GM's drawer, off at first; a tap
//      turns it on and leaves the drawer open. A phone has no such row: its strip never brings the header back (ff-5).
//   2. With the switch on, the header brought back by a scroll up folds to the strip after a minute with no tap, scroll
//      or key; a key press inside the minute starts it again.
//   3. With the switch off, the header stays after the minute.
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
  await expect(whole(page)).toBeVisible();
  await expect(page.locator('.scene-page')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Room under the page, so there is a way to scroll past its first tiles and back.
  await page.addStyleTag({ content: '.gm__main { padding-bottom: 1200px !important; }' });
}

const row = (page: Page) => page.locator('.top-row').first();
const strip = (page: Page) => row(page).locator('.top-row__fold-turn');
/** The whole header (#1670): its day stands in the row. */
const whole = (page: Page) => row(page).locator('.scene-bar__date');

/**
 * Scrolls the window to `y`, in steps, as a finger or a wheel does, then rests until the fold has read where it stopped,
 * as a finger stops. The fold reads the scroll a frame after its scroll event, and the browser sends that event when it
 * next draws. The test's frames are the fake clock's (page.clock.install fakes requestAnimationFrame), not the
 * browser's, so a rest of two frames could end before the event came: the fold then never read the foot of the page,
 * and measured the 200 px back up from short of it, so what a scroll up brings back stayed away (Linux WebKit: FB-14, #1412; #1459). So
 * the rest waits for a scroll event at the place it stopped, then two frames for the fold's read.
 */
async function scrollTo(page: Page, y: number) {
  const read = await page.evaluate(async (to) => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
    // Where the last scroll event found the page; the start was read by the call before (or by the fold as it began).
    let seen = window.scrollY;
    const onScroll = () => {
      seen = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    try {
      const from = window.scrollY;
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        window.scrollTo(0, from + ((to - from) * i) / steps);
        await frame();
      }
      // About five seconds of the fake clock's frames at most; the test fails below if the event never came.
      for (let i = 0; i < 300 && seen !== window.scrollY; i++) await frame();
      await frame();
      await frame();
      return seen === window.scrollY;
    } finally {
      window.removeEventListener('scroll', onScroll);
    }
  }, y);
  expect(read, `a scroll event came where the scroll to ${y} stopped`).toBe(true);
}

/** Scrolls to the foot of the page until the strip shows, then 200 px back up, which brings the header back over it. */
async function headerBack(page: Page) {
  let max = 0;
  await expect
    .poll(async () => {
      max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      await scrollTo(page, max);
      return strip(page).count();
    })
    .toBe(1);
  await scrollTo(page, max - 200);
  await expect(whole(page)).toBeVisible();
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

  // Purpose (FB-14): with the switch on, a minute with no tap, scroll or key folds the header that came back to the strip;
  // a key press inside the minute starts the minute again.
  test('on: the header folds after the idle minute', async ({ page }) => {
    await openGm(page, true);
    await headerBack(page);
    await page.clock.fastForward(40_000);
    await expect(whole(page)).toHaveCount(1);
    // A key press inside the minute starts the minute again.
    await page.keyboard.press('Shift');
    await page.clock.fastForward(40_000);
    await expect(whole(page)).toHaveCount(1);
    await page.clock.fastForward(21_000);
    await expect(whole(page)).toHaveCount(0);
    await expect(strip(page)).toBeVisible();
    await expect(row(page).getByRole('button', { name: 'Next turn' })).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/fb14-idle-strip-1180-light.png' });
  });

  // Purpose (ff-6): with the switch off, as on a new device, the header stays however long the GM is idle.
  test('off: the header stays', async ({ page }) => {
    await openGm(page, false);
    await headerBack(page);
    await page.clock.fastForward(120_000);
    await expect(whole(page)).toBeVisible();
  });
});

test.describe("the GM's phone: no idle fold switch (375 px, light)", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light' });

  // Purpose (ff-5, FB-14): a phone shows the strip only and never the header back, so its This device has no idle switch.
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
