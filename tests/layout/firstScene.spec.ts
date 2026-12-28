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
  }
}
