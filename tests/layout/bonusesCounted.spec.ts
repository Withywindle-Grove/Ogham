// Bonuses counted in the figures (pp-14, ticket #626; frames 64-A1, A2, A4 and A5 of december/64, approved 2026-12-05),
// in a real browser on the shared P1-like character (layout.html?as=player&new=player&p1=traits; src/testing/layoutSaveBonuses.ts):
// a level 3 Lantern Warden with no armour worn who picked Bark hide and a 48-letter gift from the Hedge gifts list.
// Purposes, in plain words:
//   1. 64-A1, A4, A5: the Armour class tile reads 15, the picked Bark hide counted in, with its at-times line "16 in the
//      dark" from the long-named gift, and the Fever tile counts the gift's +1 (12), at 1,180 × 820, 1,440 × 900 and
//      375, light and dark.
//   2. 64-A2: tapped, its Breakdown names the kindred's and Bark hide's rows and the long-named gift's at-times row, not
//      added in, and the 48-letter name fits (nothing runs past the screen).
//   3. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openNewP1 } from './atTimesLines.ts';
import { P1_LONG_TRAIT } from '../../src/testing/layoutSaveBonuses.ts';

const SIZES = [
  { name: 'tablet', frame: '64-A1', width: 1180, height: 820 },
  { name: 'phone', frame: '64-A5', width: 375, height: 812 },
  { name: 'pc', frame: '64-A4', width: 1440, height: 900 },
] as const;

const TILE = "Armour class 15, 16 in the dark: how it's worked out";

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`${size.frame}: the Armour class tile counts a picked trait, with its at-times line (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'traits', size.width, size.height, scheme);
      const tile = page.getByRole('button', { name: TILE });
      await expect(tile.locator('.stat-tile__value')).toHaveText('15');
      await expect(tile.locator('.stat-tile__at-times')).toHaveText('16 in the dark');
      // The long-named gift's +1 to Fever is counted on the Save tile (13 without it): the sheet passes the picks to the
      // save working.
      await expect(page.getByRole('button', { name: 'Fever 12: where it comes from' }).locator('.stat-tile__value')).toHaveText('12');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${size.frame}-traits-counted-${size.name}-${scheme}.png` });
    });

    if (size.name === 'pc') continue;
    test(`64-A2: the Breakdown names the kindred's and the trait's rows, the at-times row not added in (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'traits', size.width, size.height, scheme);
      await page.getByRole('button', { name: TILE }).click();
      const pop = page.getByRole('dialog', { name: 'Armour class' });
      await expect(pop).toBeVisible();
      await expect(pop.locator('.reading')).toHaveText([
        'Unarmoured, Lantern Warden level 3: 12',
        'Nimbleness: +1',
        'Bog folk: +1',
        'Bark hide: +1',
        `${P1_LONG_TRAIT}: +1 in the dark, counted at the table`,
        'No armour worn, so your class’s armour class for your level is used.',
      ]);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await pop.screenshot({ path: `test-results/layout-screens/64-A2-traits-ac-breakdown-${size.name}-${scheme}.png` });
    });
  }
}
