// The GM's header folds and comes back (FB-6, #1372; ff-4, ff-5; page 94, frames 94-3 to 94-6 approved by Francis
// 2026-12-18, 94-P2 by Claude), on the layout page's invented harbour and causeway, the GM signed in. What it checks, in
// plain words:
//   1. 94-3: at the top of the page the Menu bar and the band are as built: no strip, no band over the page.
//   2. 94-4: scrolled down past the band, the Menu bar is the slim strip: the turn in the title's place (the campaign's
//      name still in its spoken words), Next turn before the "!", 44 px; the band's holder is hidden and inert.
//   3. 94-5: a scroll up of about 150 px brings the band back over the page, folded: the one-row band (pp93-1, 93-18C),
//      with no fold mark during an expedition (gpp-5); a shorter one does not; a scroll down folds it again; back at the
//      top of the page the band over it goes.
//   4. 94-6: after the strip's Next turn brings a new urgent item (the rest due), the band is back with the lit "!", and
//      no pop-up opens.
//   5. 94-P2: on a phone the strip is ≡, "Turn …", Next turn, the "!" and ✉ on one line; a scroll up never brings the
//      band back.
//   6. Reduced motion: the band shows with no slide.
//   7. Nothing scrolls sideways, no target under 44 px, and axe finds no serious problem, light and dark.
// Named pictures go to test-results/layout-screens for sitting C (fb6-94-…). Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const HARBOUR = /The Drowned Marches of the Lantern Coast/;

async function openGm(page: Page, flags: string, campaign: RegExp) {
  await page.goto(`/layout.html?as=gm&${flags}`);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(page.locator('.time-strip .scene-band')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const row = (page: Page) => page.locator('.top-row').first();
const strip = (page: Page) => row(page).locator('.top-row__fold-turn');
const shownBand = (page: Page) => row(page).locator('.top-row__fold-band--shown');

/** Scrolls the window to `y`, in steps, as a finger or a wheel does, and lets a frame pass. */
async function scrollTo(page: Page, y: number) {
  await page.evaluate(async (to) => {
    const from = window.scrollY;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      window.scrollTo(0, from + ((to - from) * i) / steps);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
  }, y);
}

/** Scrolls to the foot of the page, then a little back from it, so a scroll up has room. */
async function scrollDown(page: Page) {
  // The page may still be growing as its reads land: scroll to its foot again until the strip shows.
  let max = 0;
  await expect
    .poll(async () => {
      max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      await scrollTo(page, max);
      return strip(page).count();
    })
    .toBe(1);
  await expect(strip(page)).toBeVisible();
  return max;
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the GM's header folds (1180 px, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme });

    // Purpose (94-3): at the top of the page nothing has folded: the Menu bar names the campaign, the band is in the page.
    test('at the top: as built', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      await expect(strip(page)).toHaveCount(0);
      await expect(row(page).locator('.top-row__fold-band')).toHaveCount(0);
      await expect(row(page).getByText(HARBOUR)).toBeVisible();
      if (scheme === 'light') await page.screenshot({ path: 'test-results/layout-screens/fb6-94-3-top-1180-light.png' });
    });

    // Purpose (94-4, ff-5; gpp-3): scrolled past the band, the strip holds the turn and Next turn before the "!", and the
    // Scene's session line and date (in the bar at the top) leave it; the campaign's name is still in the title's spoken
    // words; the band's holder is hidden from screen readers and the Tab key.
    test('scrolling down: the slim strip, with no session line or date', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      const heading = (await page.locator('.time-strip .scene-band__heading').innerText()).trim();
      await expect(row(page).locator('.top-row__words').first()).toBeVisible();
      await scrollDown(page);
      await expect(row(page).locator('.top-row__words')).toHaveCount(0);
      await expect(strip(page)).toHaveText(heading);
      await expect(row(page).locator('.top-row__title')).toContainText('The Drowned Marches of the Lantern Coast');
      const next = row(page).getByRole('button', { name: 'Next turn' });
      await expect(next).toBeVisible();
      const urgent = row(page).getByRole('button', { name: /^Urgent/ });
      expect((await next.boundingBox())!.x).toBeLessThan((await urgent.boundingBox())!.x);
      expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      const holder = row(page).locator('.top-row__fold-band');
      await expect(holder).toHaveAttribute('aria-hidden', 'true');
      expect(await holder.evaluate((el) => (el as HTMLElement).inert)).toBe(true);
      await expect(holder.getByRole('button', { name: 'Next turn' })).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/fb6-94-4-strip-1180-${scheme}.png` });
      // A tap on the strip's Next turn moves the turn on and leaves the page where it was (the page's scroll padding
      // once scrolled it up about 260 px as the button took the focus, which brought the band back by itself).
      const y = await page.evaluate(() => window.scrollY);
      await next.click();
      await expect(page.locator('.time-strip .scene-band__heading')).not.toHaveText(heading);
      expect(await page.evaluate(() => window.scrollY)).toBe(y);
    });

    // Purpose (94-5, ff-4; pp93-1, gpp-5): a scroll up of about 150 px brings the band back over the page, folded, the
    // one-row band with no fold mark during an expedition; a shorter one does not; scrolling down folds it again; back
    // at the top of the page the band over it goes.
    test('scrolling up: the band comes back, folded', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      const max = await scrollDown(page);
      await scrollTo(page, max - 60);
      await expect(shownBand(page)).toHaveCount(0);
      await scrollTo(page, max - 200);
      const band = shownBand(page);
      await expect(band.locator('.scene-band')).toBeVisible();
      await expect(strip(page)).toHaveCount(0);
      await expect(row(page).getByText(HARBOUR)).toBeVisible();
      await expect(row(page).locator('.top-row__words').first()).toBeVisible();
      // The step is the page's own, behind Move on (#1669).
      await expect(band.getByRole('button', { name: 'Next turn' })).toHaveCount(0);
      await expect(band.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
      // Over the page, under the bar, with a shadow.
      const bar = (await row(page).boundingBox())!;
      const drawn = (await band.locator('.scene-fold-band').boundingBox())!;
      expect(Math.abs(drawn.y - (bar.y + bar.height))).toBeLessThanOrEqual(1);
      expect(await band.locator('.scene-fold-band').evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row')).toEqual([]);
      if (scheme === 'light') await page.screenshot({ path: 'test-results/layout-screens/fb6-94-5-scroll-up-1180-light.png' });
      await scrollTo(page, max - 150);
      await expect(shownBand(page)).toHaveCount(0);
      await expect(strip(page)).toBeVisible();
      await scrollTo(page, 0);
      await expect(row(page).locator('.top-row__fold-band')).toHaveCount(0);
    });

    // Purpose (94-6; F-082 ruled 17 Dec; page 92 ⚑5): a new urgent item (the rest due, after the strip's Next turn) brings
    // the band back over the page with the lit "!", and no pop-up opens by itself. The page gets shorter for a moment as
    // the turn passes, which at its foot would scroll it up and bring the band by itself: so the page here has room under
    // it, and the window never moves up, so only the alert can bring the band. 520 px tall.
    test('a new urgent item: the band comes back, the "!" lit', async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 520 });
      await openGm(page, '', /The Weary Causeway/);
      // `!important`: the tablet's own room at the foot (`.gm:not(.gm--sub) .gm__main`) outranks a plain rule, and the
      // one-row band (pp93-1) leaves a page too short to hold the scroll without it.
      await page.addStyleTag({ content: 'html { overflow-anchor: none; } .gm__main { padding-bottom: 1200px !important; }' });
      await expect(row(page).getByRole('button', { name: /^Urgent, [1-9]/ })).toHaveCount(0);
      // 300 px past the page's band, scrolling down only.
      const y = await page.evaluate(() => Math.round(document.querySelector('.time-strip .scene-band')!.getBoundingClientRect().bottom + window.scrollY + 300));
      await scrollTo(page, y);
      await expect(strip(page)).toBeVisible();
      await row(page).getByRole('button', { name: 'Next turn' }).click();
      await expect(row(page).getByRole('button', { name: /^Urgent, [1-9]\d* waiting$/ })).toBeVisible();
      await expect(shownBand(page).locator('.scene-band')).toBeVisible();
      // The window never moved up, so the alert brought the band, not a scroll.
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(y);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/fb6-94-6-alert-1180-${scheme}.png` });
    });
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the GM's strip on a phone (375 px, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

    // Purpose (94-P2, ff-5): on a phone the strip is ≡, "Turn …", Next turn, the "!" and ✉ on one line, nothing
    // sideways; a scroll up keeps the strip and never brings the band back.
    test('the strip, and no band on a scroll up', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      const max = await scrollDown(page);
      await expect(strip(page)).toHaveText(/^Turn \d+$/);
      const parts = [
        row(page).getByRole('button', { name: 'Menu' }),
        strip(page),
        row(page).getByRole('button', { name: 'Next turn' }),
        row(page).getByRole('button', { name: /^Urgent/ }),
        row(page).getByRole('button', { name: /^Messages/ }),
      ];
      const boxes: { x: number; y: number; width: number; height: number }[] = [];
      for (const part of parts) boxes.push((await part.boundingBox())!);
      boxes.slice(1).forEach((b, i) => expect(b.x).toBeGreaterThanOrEqual(boxes[i]!.x + boxes[i]!.width - 1));
      const tops = boxes.map((b) => b.y + b.height / 2);
      expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(12);
      await expect(row(page).getByRole('button', { name: /^Notices/ })).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/fb6-94-P2-strip-375-${scheme}.png` });
      await scrollTo(page, Math.max(0, max - 400));
      await expect(strip(page)).toBeVisible();
      await expect(row(page).locator('.top-row__fold-band')).toHaveCount(0);
    });
  });
}

test.describe('the band with reduced motion (1180 px)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });

  // Purpose (ff-4): with reduced motion the band just shows: no slide.
  test('the band shows with no slide', async ({ page }) => {
    await openGm(page, 'placePage=spot&session=running', HARBOUR);
    const max = await scrollDown(page);
    await scrollTo(page, max - 200);
    const moving = shownBand(page).locator('> *');
    await expect(moving).toBeVisible();
    expect(await moving.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
  });
});
