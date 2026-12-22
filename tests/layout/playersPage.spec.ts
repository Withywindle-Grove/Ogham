// The place's rule button on the players' Scene (page 18 of the December mockups, PL1; Francis's fix, 2026-11-20), in a
// real browser on the layout page's invented harbour. The page's structure, with something of the place shown and before,
// is checked by playersSceneTiles.spec.ts (scene-build SB14, #1683).
//   * the rule button stands at the card's top right, level with the place's name, a long name wrapping beside it
//     without touching it;
//   * nothing scrolls sideways, every tap is 44 px and no text is under 14 px, at 375 and 1024 px. Each test saves its
//     picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { layoutProblems } from './checks.ts';

async function openScene(page: Page, extra = '') {
  await page.goto(`/layout.html?as=player&placePage=spots&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

for (const width of [375, 1024] as const) {
  for (const name of ['short', 'long'] as const) {
    test.describe(`the place's rule button (${width} px, ${name} name)`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: 'light', reducedMotion: 'reduce' });

      // Purpose (PL1; Francis's fix, 2026-11-20): the place's rule button stands at the top of the place's card, its top
      // level with the place's name, ending at the card's right padding (Move on is a tile of its own since #1683); a
      // long name wraps beside it and never runs under it.
      test('stands at the card’s top right, level with the name', async ({ page }) => {
        await openScene(page, name === 'long' ? '&name=long' : '');
        const card = page.locator('.players-page__area[data-area="card"] .players-page__card').first();
        const heading = card.locator('.players-place__name');
        const button = card.getByRole('button', { name: /Falling into the harbour/ });
        await expect(button).toBeVisible();
        const [cardBox, nameBox, buttonBox] = await Promise.all([card.boundingBox(), heading.boundingBox(), button.boundingBox()]);
        const padding = await card.evaluate((el) => parseFloat(getComputedStyle(el).paddingRight) + parseFloat(getComputedStyle(el).borderRightWidth));
        // Level with the name: both start on the card's first line.
        expect(Math.abs(buttonBox!.y - nameBox!.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(cardBox!.x + cardBox!.width - padding - (buttonBox!.x + buttonBox!.width))).toBeLessThanOrEqual(1);
        // The name keeps to its side of the button, however long.
        expect(nameBox!.x + nameBox!.width).toBeLessThanOrEqual(buttonBox!.x);
        // The place's words start under the row, not beside the button.
        const text = await card.locator('.players-place__piece').first().boundingBox();
        expect(text!.y).toBeGreaterThanOrEqual(Math.max(nameBox!.y + nameBox!.height, buttonBox!.y + buttonBox!.height));
        expect(buttonBox!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/players-page-rule-button-${width}-${name}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
