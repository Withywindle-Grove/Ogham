// The load's pop-up in the armour mode, for a suit that carries as another category than it is worn in (al-1, point 4;
// #2448), on the app's Pack tab (`?new=pack&p1=armour&packPage=armour&suit=light|none`). In plain words:
//   1. The pop-up names the suit and says what it carries as, and the row it counts in is the one in bold.
//   2. With a long name, on a tablet and a phone, light and dark: nothing cut, nothing sideways, axe clean.
// Each run saves its pictures (`layout-screens/2448-<suit>-<width>-<scheme>.png`). Every name is invented.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }] as const)
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`${size.width} ${scheme}`, () => {
      test.use({ viewport: size });
      for (const [suit, says, row] of [
        ['light', 'carries as light.', 'Light'],
        ['none', 'carries as no armour.', 'None'],
      ] as const)
        test.fails(`the load says the suit ${says}`, async ({ page }) => {
          if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
          await page.goto(`/layout.html?as=player&new=pack&p1=armour&packPage=armour&suit=${suit}`);
          await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
          await openTab(page, 'Pack');
          await page.locator('.pack-load').click();
          const card = page.getByRole('dialog', { name: 'Encumbrance' });
          await expect(card).toContainText(`Gleamwoven mail of the Seven Drowned Lanterns, ${says}`);
          await expect(card).toContainText(`${row}, carrying treasure`);
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: `test-results/layout-screens/2448-${suit}-${size.width}-${scheme}.png`, animations: 'disabled' });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
    });
