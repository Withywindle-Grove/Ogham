// FX2-4 (#745): the Player tab's notices box, the save's pop-up and the bonus band, as page 72 draws them
// (docs/design/mockups/december/72-fixes-loop-2-sitting-a.html, frames 72-A1, A3, A3b, A4, E1 and P1, approved
// 2026-12-07) and as they stand on the new Player tab (page 99; `?new=player`), at 1180 × 820, the PC and 375, light and
// dark. Details' own pages are in playerPageDetails.spec.ts. Purposes, each a plain sentence:
//   1. 72-A1 and P1 retired by notices-for-the-gm (92-11, 92-P4): "No light" is not on the Player tab or in its head;
//      the "!" holds it, and the top row's Notices has no count.
//   2. From the "!": one tap in the Urgent pop-up lights it, with no toast (page 92 part 2, 92-7; #1337); the pop-up
//      closes and the "!" goes quiet. The log's Undo is a unit test's (src/app/startClock.test.tsx).
//   3. 72-A3b: two notices are the count on the top row's Notices, a 44 px target, and a tap opens the sheet: at every
//      width (mpd-3; the phone's own box went, 99-Q2).
//   4. 72-A4: a save's pop-up lists the base and each modifier on its own line, with the number it gives.
//   5. 72-E1: a bonus the clock ends says its time left under the bar, "Bark hide, 6 turns left", and from an hour up
//      "2 hours left"; a +999 temporary with a 48-letter source stays inside the screen.
//   6. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPage(page: Page, url: string, campaign: RegExp, size: (typeof SIZES)[number], scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(url);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`92-11: "No light" is not on the Player tab; one tap in the "!"'s pop-up lights it with no toast, and the "!" goes quiet (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&new=player&torch=1', /The Weary Causeway/, size, scheme);
      const urgent = page.getByRole('button', { name: 'Urgent, 1 waiting' });
      await expect(urgent).toBeVisible();
      await expect(page.getByRole('button', { name: /^No light\./ })).toHaveCount(0);
      await expect(page.locator('.notice-strip')).toHaveCount(0);
      // The top row's Notices is quiet, and the page has no box of its own for them (99-Q2).
      await expect(page.locator('.top-row').getByRole('button', { name: 'Notices', exact: true })).toBeVisible();
      await expect(page.locator('.notices-box')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await urgent.click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      await pop.getByRole('button', { name: /^Light a .+ \(\d+ left\)$/ }).click();
      await expect(pop).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeVisible();
      // No "Lit …" toast since page 92 part 2 (#1337, a light lit: 92-7); its Undo is the log's, which
      // src/app/startClock.test.tsx takes ("the '!' holds No light once more").
      await expect(page.getByRole('status').filter({ hasText: /^Lit / })).toHaveCount(0);
    });

    test(`72-A3b: two notices are a count on the top row's Notices, and a tap opens the sheet (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&new=player&p1=finish', /The Storm Lantern Road/, size, scheme);
      const notices = page.locator('.top-row').getByRole('button', { name: 'Notices, 2 new' });
      const box = (await notices.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      await expect(page.locator('.notices-box')).toHaveCount(0);
      await page.screenshot({ path: `test-results/layout-screens/72-A3b-two-notices-${size.name}-${scheme}.png` });
      await notices.click();
      await expect(page.getByRole('dialog', { name: 'Notices' }).getByText('1 of 2')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`72-A4: a save's pop-up lists the base and each modifier (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&new=player&p1=saves', /The Storm Lantern Road/, size, scheme);
      // Wisps: 14 at level 3, +2 from Bog folk always, so the tile's number is 12, the one to roll.
      const tile = page.getByRole('button', { name: /^Wisps 12/ });
      await tile.scrollIntoViewIfNeeded();
      await tile.click();
      const pop = page.getByRole('dialog', { name: 'Wisps' });
      await expect(pop).toBeVisible();
      await expect(pop.getByText('Modifiers', { exact: true })).toBeVisible();
      // The base (the class at its level), then each modifier, each on its own line with its number.
      await expect(pop.getByText('Lantern Warden at level 3')).toBeVisible();
      await expect(pop.getByText('+2 from Bog folk')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-A4-save-pop-${size.name}-${scheme}.png` });
    });

    test(`72-E1: a bonus the clock ends says its time left; a +999 temporary stays inside (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&new=player&p1=bonushptimed', /The Storm Lantern Road/, size, scheme);
      const vitals = page.getByRole('region', { name: 'Vitals' });
      await expect(vitals.getByText('Bark hide, 6 turns left')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await vitals.screenshot({ path: `test-results/layout-screens/72-E1-band-time-left-${size.name}-${scheme}.png` });
      await openPage(page, '/layout.html?as=player&new=player&p1=bonushphours', /The Storm Lantern Road/, size, scheme);
      await expect(page.getByRole('region', { name: 'Vitals' }).getByText('Bark hide, 2 hours left')).toBeVisible();
      await openPage(page, '/layout.html?as=player&new=player&p1=bonushp999', /The Storm Lantern Road/, size, scheme);
      await expect(page.getByRole('region', { name: 'Vitals' }).getByText('+999 temporary')).toBeVisible();
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(spill).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.getByRole('region', { name: 'Vitals' }).screenshot({ path: `test-results/layout-screens/72-E1-band-999-${size.name}-${scheme}.png` });
    });
  }
}
