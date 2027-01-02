// Read in the level-up preview on an ability written in blocks (#2021; frames 72-B2 and 75-E1), in a real browser:
// `layout.html?as=player&new=player&p1=1&levelUp=previewblocks`.
// Purposes:
//   The sub-headings, list, labelled lines, a table of 20 rows and the setting's own table stand in the pop-up, which
//   scrolls down and never sideways; a link's entry opens over it, in its own form. Targets are 44 px and axe finds no
//   serious problem, in light and dark at 1180 × 820 and 375 × 812.
//   Pictures: 2021-read-<width>-<scheme>.png, 2021-read-link-… (the entry over it) and 2021-read-end-… (its foot).
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`Read sets out an ability in blocks (${size.width} px, ${scheme})`, async ({ page }) => {
      if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      await page.setViewportSize(size);
      await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=previewblocks');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      const tile = page.locator('.player-page .level-tile');
      await expect(tile).toContainText('Level up');
      await page.evaluate(() => document.fonts.ready);
      await tile.click();
      await page.getByRole('button', { name: 'Read Beacon call' }).click();
      const read = page.getByRole('dialog', { name: 'Beacon call' });
      const checked = async (name: string) => {
        await page.screenshot({ path: `test-results/layout-screens/2021-${name}-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };
      await expect(read.getByRole('heading', { name: 'Raising the beacon' })).toBeVisible();
      await expect(read.getByRole('listitem')).toHaveCount(3);
      await expect(read.getByRole('link', { name: /whale fat/ })).toHaveCount(0);
      await checked('read');
      await read.getByRole('link', { name: /beacon oil/ }).click();
      const entry = page.getByRole('dialog', { name: 'Beacon oil' });
      await expect(entry).toBeVisible();
      await checked('read-link');
      await entry.getByRole('button', { name: 'Close' }).click();
      await expect(read.getByText('A ferryman')).toBeAttached();
      await read.getByText('1 use, back each day.').scrollIntoViewIfNeeded();
      await checked('read-end');
    });
  }
}
