// The magic marker on a told piece (FB-10, #1395; Francis's ruling of 19 Dec 2026, 05:18 UTC: "The Pack row's Magic
// marker too"), on Wren's Pack with `fb10=1` (src/testing/layoutHarness.tsx). No new look: the row's existing "Magic"
// word, approved from pictures of the real screen at sitting C. Test picture under
// test-results/layout-screens/fb10-magic-mark-1180-light.png (tablet held sideways, light). Purposes, in plain words:
//   A player's row of a still unidentified cutlass in the plain weapon category, whose bonus the GM told, reads "Magic"
//   on its line; a horn whose magic is untold reads no "Magic". Nothing scrolls sideways; axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const row = (page: Page, name: string) => page.locator('.pack-dress .pack__row-main').filter({ has: page.locator('.pack__name', { hasText: name }) }).first();

test.use({ viewport: { width: 1180, height: 820 }, reducedMotion: 'reduce' });

// Purpose: once one piece of an item's magic is told, the players' Pack row shows the Magic marker, though its
// category is plain; an item whose magic is untold shows none.
test('a told piece of magic marks the players’ Pack row as Magic; untold, no mark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/layout.html?as=player&pir=1&fb10=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(row(page, 'Notched cutlass')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(row(page, 'Notched cutlass').locator('.pack__sub--line')).toContainText('Magic');
  await expect(row(page, 'Dented horn')).toBeVisible();
  await expect(row(page, 'Dented horn').locator('.pack__sub--line')).not.toContainText('Magic');
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/layout-screens/fb10-magic-mark-1180-light.png', fullPage: true });
});
