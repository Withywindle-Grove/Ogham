// The players' Activities tile (SC5 of docs/specs/scene-loop.md, #915; rulings sl-5 to sl-8, sb-2; frames 81-1, 81-5
// and 81-P1 of docs/design/mockups/december/81-scene-loop-sitting-a.html, approved 2026-12-09; was P6's card, mc-45a,
// frames 01-08 and 01-08j), in a real browser on the layout page's invented harbour with invented actions
// (?activities=1, =long, =blocks: the setting's common ones; &own=1, =long: the jetty's own). What it checks, in plain
// words:
//   * with something of the place shown, the tile stands under the place's card, with the place's own activities as
//     buttons, each at least 44 px tall, a long name wrapping inside its button and never past the tile's edge; no
//     button for the common ones: the setting's rules are behind the Adventure tile (sceneQuest.spec.ts, #1691);
//   * an own activity's button opens its rule's sheet: "Activities", the name, the words, the source, and no button but
//     the ✕;
//   * before anything is shown Adventure is there too, and no tile for the place's own (d5-18);
//   * nothing scrolls sideways, no text is under 14 px, and axe finds no serious problem, at 375, 834 and 1024 px, in
//     light and dark. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openScene(page: Page, state: 'spots' | 'spot', activities: '1' | 'long' | 'blocks' = '1', own: '' | '1' | 'long' = '1') {
  await page.goto(`/layout.html?as=player&placePage=${state}&session=running&activities=${activities}${own ? `&own=${own}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

for (const width of [375, 834, 1024] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Activities (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (SC5; 81-1, 81-P1; #1683): the place's own activities stand in a tile under the place, as buttons in the
      // pack's order, each a 44 px tap, the long name wrapped inside its button; no button for the common ones.
      test('the tile under the place', async ({ page }) => {
        await openScene(page, 'spots', '1', 'long');
        const card = page.locator('.players-page__area[data-area="card"]');
        const tile = card.getByRole('region', { name: 'Activities' });
        await expect(tile).toBeVisible();
        const [placeBox, tileBox] = await Promise.all([card.getByRole('heading', { name: 'The Drowned Harbour' }).boundingBox(), tile.boundingBox()]);
        expect(tileBox!.y).toBeGreaterThan(placeBox!.y + placeBox!.height);
        const own = tile.locator('.players-activities__button');
        await expect(own).toHaveText(['Haul up the skiff', 'Climb the end post', 'Sound the depth under the jetty with the ferryman’s weighted line']);
        await expect(tile.getByRole('button', { name: 'Search' })).toHaveCount(0);
        for (const box of await Promise.all((await allOf(own, { atLeast: 1 })).map((b) => b.boundingBox()))) {
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.x + box!.width).toBeLessThanOrEqual(tileBox!.x + tileBox!.width + 0.5);
        }
        await page.screenshot({ path: `test-results/layout-screens/players-activities-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (01-08j; mc-45a): an own activity's button opens its rule's sheet, a reading aid with no button but ✕.
      test('an activity’s rule', async ({ page }) => {
        await openScene(page, 'spots');
        await page.getByRole('region', { name: 'Activities' }).getByRole('button', { name: 'Climb the end post' }).click();
        const sheet = page.getByRole('dialog', { name: 'Climb the end post' });
        await expect(sheet.getByText('Activities', { exact: true })).toBeVisible();
        await expect(sheet.getByText('Slick with weed; from the top you see the whole bar.')).toBeVisible();
        await expect(sheet.getByText('From your setting: p. 38')).toBeVisible();
        await expect(sheet.getByRole('button')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/players-activity-rule-${width}-${scheme}.png`, fullPage: false });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (d5-18, 2026-11-20; #1683): before anything of the place is shown the Adventure tile stands; the place's own
      // activities come with the place, so their tile is not there, and the place's name is still nowhere on the page.
      test('Adventure before anything is shown', async ({ page }) => {
        await openScene(page, 'spot');
        await expect(page.getByRole('heading', { name: 'Somewhere new' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Adventure' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Activities' })).toHaveCount(0);
        await expect(page.locator('.players-page')).not.toContainText(/jetty|skiff/i);
        await page.screenshot({ path: `test-results/layout-screens/players-activities-before-shown-${width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
