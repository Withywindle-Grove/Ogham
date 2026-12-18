// FX2-4 (#745): the Player tab's notices box, the save's pop-up and the bonus band, as page 72 draws them
// (docs/design/mockups/december/72-fixes-loop-2-sitting-a.html, frames 72-A1, A3, A3b, A4, E1 and P1, approved
// 2026-12-07), at 1180 × 820, the PC and 375, light and dark. Details' own frames are in player-p3-details.spec.ts.
// Purposes, each a plain sentence:
//   1. 72-A1 and P1 retired by notices-for-the-gm (92-11, 92-P4): "No light" is no longer in the Player tab's box or
//      head; the "!" holds it, and the phone's box reads "No notices".
//   2. From the "!": one tap in the Urgent pop-up lights it, with the toast and Undo as built; the pop-up closes and the
//      "!" goes quiet; the toast's Undo turns it on again.
//   3. 72-A3b, B15: two notices read "2 notices", at the box's same height, and a tap opens the sheet.
//   From mpa2 (#1168; mpd-3) on tablet and PC: two notices are the count on the bar's Notices button; the box stays on
//   the phone.
//   4. 72-A4: a save's pop-up lists the base and each modifier on its own line, with the number it gives.
//   5. 72-E1: a bonus the clock ends says its time left under the bar, "Bark hide, 6 turns left", and from an hour up
//      "2 hours left"; a +999 bonus with a 48-letter source stays inside the screen.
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

const noticesBox = (page: Page) => page.locator('.notices-box');

for (const size of SIZES) {
  const phone = size.name === 'phone';
  for (const scheme of SCHEMES) {
    test(`92-11: "No light" is not on the Player tab; one tap in the "!"'s pop-up lights it, and Undo turns the "!" on again (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&torch=1', /The Weary Causeway/, size, scheme);
      const urgent = page.getByRole('button', { name: 'Urgent, 1 waiting' });
      await expect(urgent).toBeVisible();
      await expect(page.getByRole('button', { name: /^No light\./ })).toHaveCount(0);
      await expect(page.locator('.notice-strip')).toHaveCount(0);
      // The phone's box keeps its row, quiet.
      if (phone) await expect(page.getByRole('button', { name: 'No notices, nothing new' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await urgent.click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      await pop.getByRole('button', { name: /^Light a .+ \(\d+ left\)$/ }).click();
      await expect(pop).toHaveCount(0);
      const toast = page.getByRole('status').filter({ hasText: /^Lit / });
      await expect(toast).toBeVisible();
      await expect(page.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeVisible();
      // The toast's Undo puts the light out again, and the "!" holds "No light" once more.
      await toast.getByRole('button', { name: 'Undo' }).click();
      await expect(page.getByRole('button', { name: 'Urgent, 1 waiting' })).toBeVisible();
    });

    test(`72-A3b: two notices read as a count at the same height, and a tap opens the sheet (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&p1=finish', /The Storm Lantern Road/, size, scheme);
      // Phone: the box says "2 notices" at its own height (B15). Tablet and PC: the bar's Notices button with its count
      // (mpd-3).
      const box = phone ? page.getByRole('button', { name: '2 notices, open them' }) : page.getByRole('button', { name: 'Notices, 2 new' });
      if (phone) await expect(box).toHaveText('2 notices');
      const height = (await box.boundingBox())!.height;
      if (phone) {
        const want = await noticesBox(page).evaluate((el) => parseFloat(getComputedStyle(el).blockSize));
        expect(Math.abs(height - want)).toBeLessThanOrEqual(0.5);
      }
      expect(height).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: `test-results/layout-screens/72-A3b-two-notices-${size.name}-${scheme}.png` });
      await box.click();
      await expect(page.getByRole('dialog', { name: 'Notices' }).getByText('1 of 2')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`72-A4: a save's pop-up lists the base and each modifier (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&p1=saves', /The Storm Lantern Road/, size, scheme);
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

    test(`72-E1: a bonus the clock ends says its time left; a +999 bonus stays inside (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, '/layout.html?as=player&p1=bonushptimed', /The Storm Lantern Road/, size, scheme);
      const vitals = page.getByRole('region', { name: 'Vitals' });
      await expect(vitals.getByText('Bark hide, 6 turns left')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await vitals.screenshot({ path: `test-results/layout-screens/72-E1-band-time-left-${size.name}-${scheme}.png` });
      await openPage(page, '/layout.html?as=player&p1=bonushphours', /The Storm Lantern Road/, size, scheme);
      await expect(page.getByRole('region', { name: 'Vitals' }).getByText('Bark hide, 2 hours left')).toBeVisible();
      await openPage(page, '/layout.html?as=player&p1=bonushp999', /The Storm Lantern Road/, size, scheme);
      await expect(page.getByRole('region', { name: 'Vitals' }).getByText('+999 bonus')).toBeVisible();
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(spill).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.getByRole('region', { name: 'Vitals' }).screenshot({ path: `test-results/layout-screens/72-E1-band-999-${size.name}-${scheme}.png` });
    });
  }
}
