// The pop-up of a thing that the place's text links (#1019), on the layout page's wreck with `details=1&itemLink=1|messy`
// (src/testing/layoutHarness.tsx): a heron hook, a weapon with a bonus. In a real browser on a tablet held sideways
// (1180 × 820) and a phone (375), light and dark. Pictures under test-results/layout-screens/linked-item-*.png.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const [itemLink, name, bonus] of [
      ['1', 'Heron hook', '+2'],
      ['messy', 'Long-hafted Heron Hook of the Drowned Wardens of Saltwick', '+999'],
    ] as const) {
      // Purpose: a tap on the link opens the thing, its Weapon, Damage and Bonus each on a line of its own, and all of it fits.
      test(`a linked weapon says its bonus on a line of its own (${size.name}, ${scheme}, ${itemLink === '1' ? 'plain' : 'messy'})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&details=1&itemLink=${itemLink}`);
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await page.getByText('heron hook', { exact: true }).click();
        const pop = page.getByRole('dialog', { name });
        await expect(pop.locator('dt')).toHaveText(['Weapon', 'Damage', 'Bonus', 'Range', 'Qualities', 'Category', 'Slot']);
        await expect(pop.locator('dt', { hasText: /^Bonus$/ }).locator('xpath=following-sibling::dd[1]')).toHaveText(bonus);
        await page.evaluate(() => document.fonts.ready);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/linked-item-${itemLink}-${size.name}-${scheme}.png` });
      });
    }
  }
}
