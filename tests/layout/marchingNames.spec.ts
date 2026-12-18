// The marching order's names (FX2-16, item 21; page 72, frames 72-D1 and 72-P4, approved 2026-12-07; circles only since
// #1128), in a real browser on the layout page's invented harbour, on the GM's Scene (`&party=names`: page 72's party,
// a 45-letter name and Old Mother Heronfoot at 0 of 999). What it checks, in plain words:
//   * a name is never cut, and never written on the card: each circle shows its initials, and its label (what a screen
//     reader hears) holds the whole name, the 45-letter one too;
//   * 0 of 999 is in Old Mother Heronfoot's label, not on the card;
//   * a rank of three sits in one column at every width, the phone too (the GM's order reads across since #1133 B,
//     G4, as the players' does);
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, at 1180 × 820, the PC and 375,
//     in light and dark. Each run saves its picture (test-results/layout-screens) for the as-built pictures.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = 'Bartholomew Reedwater-Finch of the Lower Fens';

// On the GM's Scene since LA-T7 #899. Since #1133 B, G4 the GM's card reads its ranks left to right too, as the
// players' does (la-13, 79-12; checked in playersMarchingRanks.spec.ts).
async function openScene(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&party=names');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('list', { name: 'Marching order, front to back' })).toBeVisible();
}

const card = (page: Page) => page.locator('section.marching');

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the marching order's names (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (#1128, point 4; #1133 B, G4): a 45-letter name is its initials on the circle and whole in its label; 0 of 999 is in a label only; a rank of three sits in one column.
      test('a long name: initials on the circle, whole in its label', async ({ page }) => {
        await openScene(page);
        const long = card(page).getByRole('button', { name: new RegExp(`^${LONG}, `) });
        await expect(long).toHaveCount(1);
        await expect(long).toHaveText(/^\S{1,2}$/);
        // Not written in the ranks (the line over them still names the light's carrier: "One light lit: …").
        await expect(card(page).locator('.marching__rows').getByText(LONG)).toHaveCount(0);
        await expect(card(page).getByRole('button', { name: /^Old Mother Heronfoot, 0 of 999 hit points/ })).toHaveCount(1);
        await expect(card(page).getByText('0 of 999')).toHaveCount(0);

        const ranks = card(page).locator('.marching__rank');
        await expect(ranks).toHaveCount(3);
        // Across since #1133 B, G4: a rank is a column, its circles one above the other in one column.
        for (const rank of await ranks.all()) {
          const boxes = await Promise.all((await rank.locator('.party-circle').all()).map(async (p) => (await p.boundingBox())!));
          for (const b of boxes) expect(Math.abs(b.x - boxes[0]!.x)).toBeLessThan(1);
        }

        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The picture of the card, whole.
        await page.setViewportSize({ width: size.width, height: 3000 });
        await card(page).screenshot({ path: `test-results/layout-screens/marching-names-${size.name}-${size.width}-${scheme}.png` });
      });
    });
  }
}
