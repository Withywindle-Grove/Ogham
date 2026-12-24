// A place's own activities on the players' Scene (#915, then #1688; 97-P2), in a real browser on the layout page's
// invented harbour with invented actions (?activities=1: the setting's common ones; &own=1: the jetty's own). The page
// lists none of either: the setting's rules are behind the Adventure tile (sceneQuest.spec.ts, #1691). What it checks, in
// plain words:
//   * before anything is shown Adventure is there, and nothing of the place's own (d5-18);
//   * nothing scrolls sideways, no text is under 14 px, and axe finds no serious problem, at 375, 834 and 1024 px, in
//     light and dark. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page) {
  await page.goto('/layout.html?as=player&placePage=spot&session=running&activities=1&own=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

for (const width of [375, 834, 1024] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Activities (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (d5-18, 2026-11-20; #1683; #1688): before anything of the place is shown the Adventure tile stands; the
      // place's name is there, and none of its own activities, which the page never lists.
      test('Adventure before anything is shown', async ({ page }) => {
        await openScene(page);
        await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Adventure' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Activities' })).toHaveCount(0);
        await expect(page.locator('.players-page')).not.toContainText(/skiff|end post/i);
        await page.screenshot({ path: `test-results/layout-screens/players-activities-before-shown-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
