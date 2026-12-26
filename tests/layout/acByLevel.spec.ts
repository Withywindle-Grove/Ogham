// A class's armour class by level in the Armour class tile's Breakdown (pp-8, ticket #622; frame 64-A2 of december/64,
// approved 2026-12-05), in a real browser on the shared P1-like character (layout.html?as=player&new=player&p1=acbylevel;
// src/testing/layoutSaveBonuses.ts): a level 3 Lantern Warden with no armour worn and a reed shield.
// Purposes, in plain words:
//   1. 64-A2: the Armour class tile reads 15; tapped, its Breakdown starts with "Unarmoured, Lantern Warden level 3: 12",
//      the shield, Nimbleness and the kindred added, the at-times row as built, and ends saying the class's figure is
//      used because no armour is worn.
//   2. At 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing too small
//      (layoutProblems), and no serious accessibility problem, with the Breakdown open.
// Named pictures go to test-results/layout-screens for sitting C.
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
    test(`64-A2: the unarmoured row from the class's level in the Armour class Breakdown (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'acbylevel', size.width, size.height, scheme);
      const tile = page.getByRole('button', { name: "Armour class 15, 16 in the dark: how it's worked out" });
      await expect(tile.locator('.stat-tile__value')).toHaveText('15');
      await tile.click();
      const pop = page.getByRole('dialog', { name: 'Armour class' });
      await expect(pop).toBeVisible();
      const lines = pop.locator('.reading');
      await expect(lines).toHaveText([
        'Unarmoured, Lantern Warden level 3: 12',
        'Reed shield: +1',
        'Nimbleness: +1',
        'Bog folk: +1',
        'Lantern Warden: +1 in the dark, counted at the table',
        'No armour worn, so your class’s armour class for your level is used.',
      ]);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await pop.screenshot({ path: `test-results/layout-screens/64-A2-ac-by-level-${size.name}-${scheme}.png` });
    });
  }
}
