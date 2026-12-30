// No way back to a landing place (fixes loop 3, FX3-2, #812 and #932; ruling fx3-1; page 77, frame 77-D1, approved
// 2026-12-09), on a player's Scene at the layout page's invented harbour (`?placePage=spot&ways=1&kinds=p2p`): the party
// stands at 1. The jetty, and has stood at 2. The wreck and 3. The breakwater before. With `&arrival=1` the breakwater is
// the harbour's arrival place (the page's stand-in, as 77-D says). In a real browser at 1180 × 820, the PC (1440) and
// 375, light and dark. Test pictures under test-results/layout-screens/77-D1-*.png, to be set beside the frames.
// Purposes, in plain words:
//   * once the party has left the arrival place, Travel (#1690) lists the wreck and the place not explored (no
//     number, #2045), and no row for the breakwater; the Area's card still names it (it is a place of the Area, only not a way on);
//   * with no arrival place, the same visits leave the breakwater on the list (the rule takes only the landing);
//   * nothing scrolls sideways, no text under 14 px, no tap target under 44 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tab', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'ph', width: 375, height: 812 },
] as const;

async function openScene(page: Page, arrival: boolean) {
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&ways=1&kinds=p2p${arrival ? '&arrival=1' : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
  // The players' ways are in Travel, under Move on (#1690), a row each.
  await page.getByRole('button', { name: 'Move on' }).first().click();
  await page.getByRole('button', { name: 'Travel' }).click();
  const where = page.getByRole('dialog').last();
  await expect(where.getByRole('button', { name: /^The wreck/ }).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return where;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`no way back to a landing place (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: 77-D1. The arrival place the party has left is not in Travel; the other ways stay, each a 44 px
      // button; the page passes the layout and accessibility checks.
      test('Travel without the arrival place the party has left', async ({ page }) => {
        const where = await openScene(page, true);
        await expect(where.getByRole('button', { name: /^Unexplored/ })).toBeVisible();
        await expect(where.getByText(/breakwater/i)).toHaveCount(0);
        for (const button of await allOf(where.getByRole('button'), { atLeast: 1 })) {
          const box = (await button.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.width).toBeGreaterThanOrEqual(44);
        }
        // The frame's view: the sheet of ways in sight.
        await page.screenshot({ path: `test-results/layout-screens/77-D1-where-after-${size.name}-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: the rule takes only the landing. With no arrival place, the breakwater the party has left is listed.
      test('Travel keeps a place left when the Area has no arrival place', async ({ page }) => {
        const where = await openScene(page, false);
        await expect(where.getByRole('button', { name: /^The breakwater/ })).toBeVisible();
      });
    });
  }
}
