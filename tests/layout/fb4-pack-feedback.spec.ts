// The feedback fixes on the Pack (FB-4, #1370; F-040, F-068, F-070, ff-10; frame 94-10B and 94-P5, approved
// 2026-12-18; the removals and words are Francis's rulings, approved from these pictures at sitting C). On Wren's Pack
// with ?lr7=1&coin=1 (src/testing/layoutHarness.tsx), and the GM's view of it (?as=gm&viewPack=1). In a real browser at
// 1180 × 820 and 375 px, light and dark. Purposes, in plain words:
//   1. 94-10B: on a tablet Heaviest goes across the tiles' column, and Purse and Party Stash stand side by side under it;
//      the phone keeps Purse and Party Stash side by side (94-P5).
//   2. F-040: Make an item and Add item at the foot stand the same height.
//   3. F-068: no row's weight reads "—".
//   4. ff-10: the GM's view of Wren's Pack has the Party Stash tile; it opens the stash's screen, whose bar reads
//      "Party Stash" and whose way back returns to Wren's pack.
//   Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Each run saves a picture into layout-screens, for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPack(page: Page) {
  await page.goto('/layout.html?as=player&stash=1&lr7=1&coin=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('group', { name: 'Pack at a glance' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

for (const scheme of SCHEMES) {
  test.describe(`FB-4 on the Pack (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`94-10B: the tiles, the foot and the weights (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPack(page);
        const purse = await boxOf(page, '.pack-tiles__purse');
        const stash = await boxOf(page, '.pack-tiles__stash');
        // Purse and Party Stash side by side, the same top, on every width (94-10B, 94-P5).
        expect(Math.abs(purse.y - stash.y)).toBeLessThanOrEqual(1);
        expect(stash.x).toBeGreaterThan(purse.x);
        await expect(page.locator('.pack-tiles__stash .tile__label')).toHaveText('Party Stash');
        if (size.name === 'tablet') {
          // Heaviest across the column, as wide as Load and movement, above Purse.
          const load = await boxOf(page, '.pack-tiles__load');
          const heaviest = await boxOf(page, '.pack-tiles__heaviest');
          expect(Math.abs(heaviest.width - load.width)).toBeLessThanOrEqual(1);
          expect(heaviest.y + heaviest.height).toBeLessThanOrEqual(purse.y);
        }
        // F-040: the foot's two buttons, one height.
        const make = await boxOf(page, '.pack__foot .pack__make');
        const add = await boxOf(page, '.pack__foot .pack__add');
        expect(Math.abs(make.height - add.height)).toBeLessThanOrEqual(1);
        // F-068: a weightless row shows nothing, never the dash.
        expect(await page.locator('.pack__weight').allInnerTexts()).not.toContain('—');
        await page.screenshot({ path: `test-results/layout-screens/fb4-pack-tab-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test(`ff-10: the GM's view of Wren's Pack has the Party Stash tile, and comes back from it (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto('/layout.html?as=gm&viewPack=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Players');
        await page.getByRole('button', { name: 'Open Wren of the Lantern Wardens’ pack' }).click();
        const tile = page.getByRole('group', { name: 'Pack at a glance' }).getByRole('button', { name: /^Party Stash: / });
        await expect(tile).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `test-results/layout-screens/fb4-gm-view-stash-tile-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        await tile.click();
        await expect(page.getByRole('region', { name: 'Party Stash' })).toBeVisible();
        await expect(page.locator('.top-row__title')).toHaveText('Party Stash');
        await page.screenshot({ path: `test-results/layout-screens/fb4-gm-view-stash-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.getByRole('button', { name: /Wren of the Lantern Wardens’ pack/ }).first().click();
        await expect(page.getByRole('group', { name: 'Pack at a glance' })).toBeVisible();
      });
    }
  });
}
