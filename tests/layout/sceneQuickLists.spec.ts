// The Scene's quick fixes, batch C, the lists (plan dec-scene-quickfix Q1; F1 a, ruled 2026-11-25), in a real browser
// on the layout page's invented campaigns. What it checks, in plain words:
//   * Start expedition's Where lists an Area's Locations by number as numbers ("0." before "1.", "2." before "10."),
//     then those that have no map number, by name (SB2, #1695), though the pack lists them out of order;
//   * only the order changes: nothing scrolls sideways, every row is a 44 px tap, and axe finds no serious problem,
//     at 375 and 1180 px, in light and dark. Each test saves its picture.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openDepartWhere } from './depart.ts';

for (const [width, height] of [[375, 812], [1180, 820]] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the lists' order (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (Q1; SB2, #1695): the list's Locations come by number, 0 a number, 2 before 10, one with no number last.
      test("Start expedition's Where, in map-number order", async ({ page }) => {
        const picker = await openDepartWhere(page, 'isle');
        await expect(picker.getByRole('region', { name: 'The Drowned Harbour' }).locator('.depart-pick__row')).toHaveText([
          '0. The Breakwater',
          '1. The Jetty',
          '2. The Wreck',
          '10. The Customs Shed of the Old Lantern Wardens, Long Since Flooded',
          'The Anchorage',
        ]);
        // The Shingle Beach starts folded (sf-2, ⚑ 10): unfolded, its own order too.
        await picker.getByRole('button', { name: 'Show The Shingle Beach' }).click();
        await expect(picker.getByRole('region', { name: 'The Shingle Beach' }).locator('.depart-pick__row')).toHaveText(['1. The Sea Stack', 'The Landing']);
        for (const row of await allOf(picker.getByRole('region').getByRole('button'), { atLeast: 1 })) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/scene-quick-lists-depart-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
