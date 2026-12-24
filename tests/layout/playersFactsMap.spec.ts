// A player's tap on a fact (plan dec-9-the-players-scene P10; page 18, PL8) and the players' map (P5; 01-08, 01-08c,
// PL1, PL5b), in a real browser on the layout page's invented harbour. What it checks, in plain words:
//   * the Encounter check's pop-up: its labelled lines in the book's faces, nothing cut or scrolling sideways, every
//     tap 44 px, axe content (the Light tile's own checks: sceneLightNotes.spec.ts, #1692);
//   * the shared map in its area, its picture alone, the pop-up with its tools opening on a tap;
//   * at 375, 834 and 1024 px, in light and dark. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openHarbour(page: Page, map: boolean) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&placePage=spots&session=running${map ? '&map=shown' : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('group', { name: 'Scene facts' })).toBeVisible();
}

for (const width of [375, 834, 1024] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a player's facts and map (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (PL8): the Encounter check opens its pop-up with "When." and "Chance." as the book's labelled lines,
      // and nothing in it is cut or scrolls sideways.
      test('the Encounter check pop-up', async ({ page }) => {
        await openHarbour(page, false);
        await page.getByRole('group', { name: 'The time' }).getByRole('button', { name: /^Encounter check:/ }).click();
        const pop = page.getByRole('dialog', { name: 'Encounter check' });
        await expect(pop.getByText('When.')).toBeVisible();
        await expect(pop.getByText('Chance.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/players-fact-check-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (P5; 97-P1, 97-Q2; #1952): the shared map stands in its area as its picture alone, no title and no zoom, one
      // tap that fills the tile and opens the pop-up, where the magnifiers are.
      test('the shared map', async ({ page }) => {
        await openHarbour(page, true);
        const map = page.locator('.players-page__area[data-area="map"]').getByRole('region', { name: 'The map' });
        await expect(map.locator('img')).toBeVisible();
        await expect(map).toHaveText('');
        await expect(map.getByRole('button')).toHaveCount(1);
        const [tile, picture] = [(await map.boundingBox())!, (await map.locator('img').boundingBox())!];
        expect([picture.width, picture.height].map(Math.round)).toEqual([tile.width, tile.height].map(Math.round));
        await map.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/players-map-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await map.locator('img').click();
        await expect(page.getByRole('dialog', { name: /The map/ }).getByRole('button', { name: 'Zoom in' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/players-map-open-${width}-${scheme}.png` });
      });
    });
  }
}
