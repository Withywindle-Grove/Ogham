// A new campaign's first Scene (#2381; first-scene-drawing.png, approved by Francis 2026-12-28), in a real browser.
// Test pictures: test-results/layout-screens/first-scene-<width>-<scheme>.png. Purposes, in plain words:
//   Until the party has set out once the GM's Scene has one card that asks where and when; the old parts are gone; no part
//   overlaps, nothing scrolls sideways, and axe finds no serious problem. On a tablet the card stands beside Start.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`a new campaign's first card (${size.width} px, ${scheme})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      const card = page.getByRole('region', { name: 'Start the campaign' });
      await expect(card.getByRole('heading', { name: 'Where does the campaign start?' })).toBeVisible();
      await expect(card.getByRole('heading', { name: 'When?' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Table library ›' })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Mentors' })).toHaveCount(0);
      if (size.width === 1180) {
        const [left, start] = await Promise.all([card.boundingBox(), page.getByRole('button', { name: 'Start session' }).boundingBox()]);
        expect(left!.x + left!.width).toBeLessThanOrEqual(start!.x);
      }
      await page.evaluate(() => document.fonts.ready);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/first-scene-${size.width}-${scheme}.png` });
    });

    // Purpose (Francis, 2026-12-28, 22:12 UTC): with a calendar, When? sets the date and the time in one sheet, and the
    // row then says both, a long month's name included; the header's day is words only.
    test(`When? sets the date and the time (${size.width} px, ${scheme})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto('/layout.html?as=gm&date=1&first=1');
      await page.getByRole('button', { name: /The Reckoning Mere/ }).first().click();
      await page.getByRole('button', { name: 'When: Day 1. Set the date and the time of day' }).click();
      const sheet = page.getByRole('dialog', { name: /Set the date$/ });
      await sheet.getByLabel('Day', { exact: true }).fill('14');
      await sheet.getByRole('button', { name: /^Month: / }).click();
      await page.getByRole('dialog', { name: /Month$/ }).getByText(/^The month of the long/).click();
      // The long month wraps in its tile, and each small name stands as near over its own control as the others do.
      const gaps = await sheet.evaluate((card) => {
        const box = (selector: string) => [...card.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
        const names = box('.small-name');
        return box('.typed-stepper, .set-date__month').map((control) => {
          const name = names.filter((n) => n.bottom <= control.top && Math.abs(n.left - control.left) <= 1).sort((a, b) => b.bottom - a.bottom)[0];
          return name ? Math.round(control.top - name.bottom) : null;
        });
      });
      expect(gaps).toEqual([8, 8, 8, 8]);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/first-scene-date-${size.width}-${scheme}.png` });
      await sheet.getByRole('button', { name: 'Set the date' }).click();
      await expect(page.getByRole('button', { name: /^When: Day 1, 14 The month of the long .*\. Starts at 06:00$/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Day 1/ })).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/first-scene-when-${size.width}-${scheme}.png` });
    });
  }
}
