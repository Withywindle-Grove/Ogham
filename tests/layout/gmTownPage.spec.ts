// A long town name on the GM's page, in a real browser on the layout page's invented river town (`?gmTown=under`;
// `&name=long` a 72-character name): it wraps inside the card, at 375 px and 1024 px, light and dark, and nothing
// scrolls sideways. The town's page itself: townPageGm.spec.ts (#2246). The tests of the town on the page of another
// place went with that page (#2279).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

async function openTown(page: Page, when: 'under' | 'between', extra = '') {
  await page.goto(`/layout.html?as=gm&gmTown=${when}${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

const card = (page: Page) => page.locator('.place-page__card');

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's town on the place page (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: a 72-character town name wraps inside the card and nothing scrolls sideways.
      test('a long town name wraps inside the card', async ({ page }) => {
        await openTown(page, 'under', '&name=long');
        const name = page.locator('.place-page__name');
        const [n, c] = [await name.boundingBox(), await card(page).boundingBox()];
        expect(n!.x + n!.width).toBeLessThanOrEqual(c!.x + c!.width + 1);
        expect(n!.height).toBeGreaterThan(40);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
