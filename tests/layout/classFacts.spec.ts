// Two facts of a class or a kindred on the Player tab, in a real browser on the shared P1-like character
// (layout.html?as=player&new=player&p1=classfacts; src/testing/layoutSaveBonuses.ts). Purposes, in plain words:
//   1. (#2583) A kindred with a bonus against one kind of foe and a penalty in one situation: the Armour class tile keeps
//      its figure and shows a line for each, and its Breakdown names both.
//   2. (#2594) A class that cannot read at this level says so on the Languages page of Details, though the
//      score would let the character read.
//   3. At 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing too small
//      (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openNewP1 } from './atTimesLines.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const shot = (name: string) => `test-results/layout-screens/class-facts-${name}-${size.name}-${scheme}.png`;

    test(`1. two armour class bonuses of one kindred (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'classfacts', size.width, size.height, scheme);
      const tile = page.getByRole('button', { name: "Armour class 13, 15 against giants, 12 in lantern light: how it's worked out" });
      await expect(tile.locator('.stat-tile__value')).toHaveText('13');
      await expect(tile.locator('.stat-tile__at-line')).toHaveCount(2);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: shot('armour-page') });
      await tile.click();
      const pop = page.getByRole('dialog', { name: 'Armour class' });
      await expect(pop.getByText('Bog folk: +2 against giants, counted at the table')).toBeVisible();
      await expect(pop.getByText('Bog folk: −1 in lantern light, counted at the table')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await pop.screenshot({ path: shot('armour-breakdown') });
    });

    test(`2. a class that cannot read (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'classfacts', size.width, size.height, scheme);
      await page.getByRole('button', { name: 'Character', exact: true }).click();
      await page.getByRole('button', { name: 'Details', exact: true }).click();
      const details = page.getByRole('dialog', { name: 'Details' });
      await details.getByRole('button', { name: 'Languages', exact: true }).click();
      await expect(details.getByText('Cannot read.', { exact: true })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await details.screenshot({ path: shot('languages') });
    });
  }
}
