// The Settlement tab (STL5, #1143; docs/specs/town-settlement.md SM3, Testing seam 4; page 87, 87-A1, 87-B1, 87-B2 and
// 87-P1, approved 2026-12-11), in a real browser on the layout page's invented stay (`?settled=1|long`). What it checks,
// in plain words:
//   * the player of a character in a settlement gets Settlement in the Scene's place, never both; the tab shows the
//     settlement's name over its tiles;
//   * the GM's tab follows the party to Settlement, with the size under the name, and its ⋯ holds "View the Scene tab"
//     and the Asynchronous switch (87-B2);
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, at 375 px and on a landscape
//     tablet (1180 and 1024 px), in light and dark, a long settlement name too. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openStay(page: Page, as: 'gm' | 'player', settled: '1' | 'long' = '1') {
  await page.goto(`/layout.html?as=${as}&settled=${settled}`);
  await page.getByRole('button', { name: /The Mossford Stay/ }).click();
}

const nav = (page: Page, as: 'gm' | 'player') => page.getByRole('navigation', { name: as === 'gm' ? 'Campaign sections' : 'Main' });

for (const width of [375, 1024, 1180] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Settlement tab (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: the player's tab is Settlement in the Scene's place (87-A1, 87-P1): the name over the tiles, no Scene tab.
      test('a player in a settlement', async ({ page }) => {
        await openStay(page, 'player');
        await nav(page, 'player').getByRole('button', { name: /^Settlement\b/ }).click();
        await expect(page.getByRole('heading', { name: 'Mossford', exact: true })).toBeVisible();
        await expect(nav(page, 'player').getByRole('button', { name: /^Scene\b/ })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/settlement-player-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: the GM's tab follows the party to Settlement (87-B1): the name, its size, Start expedition.
      test("the GM's tab", async ({ page }) => {
        await openStay(page, 'gm');
        await expect(page.getByRole('heading', { name: 'Mossford', exact: true })).toBeVisible();
        await expect(page.getByText('Small town', { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start expedition' })).toBeVisible();
        await expect(nav(page, 'gm').getByRole('button', { name: /^Settlement\b/ })).toHaveAttribute('aria-current', 'page');
        await page.screenshot({ path: `test-results/layout-screens/settlement-gm-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: the GM's ⋯ (87-B2) holds View the Scene tab and the Asynchronous switch, each 44 px.
      test("the GM's ⋯", async ({ page }) => {
        await openStay(page, 'gm');
        await expect(page.getByRole('heading', { name: 'Mossford', exact: true })).toBeVisible();
        await page.getByRole('button', { name: 'Account and device options' }).click();
        await expect(page.getByRole('button', { name: 'View the Scene tab' })).toBeVisible();
        await expect(page.getByRole('switch', { name: /Asynchronous/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/settlement-gm-menu-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose (messy data): a settlement name long enough to wrap stays inside the screen, on a phone and a tablet.
for (const width of [375, 1180] as const) {
  test.describe(`a long settlement name (${width} px)`, () => {
    test.use({ viewport: { width, height: 812 }, reducedMotion: 'reduce' });
    test('wraps inside the screen', async ({ page }) => {
      await openStay(page, 'gm', 'long');
      await expect(page.getByRole('heading', { name: /^Mossford-under-the-Drowned-Bell/ })).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/settlement-gm-long-${width}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
