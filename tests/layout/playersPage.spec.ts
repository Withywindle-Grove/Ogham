// A place's open rule on the players' Scene (rgs-2; #1688, scene-build SB14), in a real browser on the layout page's
// invented harbour. The page's structure, with something of the place shown and before, is checked by
// playersSceneTiles.spec.ts (#1683), the card itself by playersPlaceCard.spec.ts.
//   * the rule's name and the book's words stand under the place's name, however long the name is, with no rule button
//     beside it;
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
    test.describe(`the place's open rule (${width} px, ${name} name)`, () => {
      test.use({ viewport: { width, height: 1000 }, colorScheme: 'light', reducedMotion: 'reduce' });

      // Purpose (rgs-2, replacing PL1's rule button): the open rule's heading and words stand under the place's name, inside
      // the card, and no button of the card opens a rule; the name has the head's whole width, however long.
      test('stands under the name, words whole, with no rule button', async ({ page }) => {
        await openScene(page, name === 'long' ? '&name=long' : '');
        const card = page.locator('.players-page__area[data-area="card"] .players-page__card').first();
        const rule = card.locator('.headed-piece');
        await expect(rule).toHaveText(/^Falling into the harbour.*A character in the harbour’s water is cold at once\.$/);
        await expect(card.getByRole('button', { name: /Falling into the harbour|Someone fell in|Rules/ })).toHaveCount(0);
        const [cardBox, headBox, nameBox, ruleBox] = await Promise.all([card.boundingBox(), card.locator('.players-place__head').boundingBox(), card.locator('.players-place__name').boundingBox(), rule.boundingBox()]);
        expect(Math.abs(nameBox!.width - headBox!.width)).toBeLessThanOrEqual(1);
        expect(ruleBox!.y).toBeGreaterThanOrEqual(nameBox!.y + nameBox!.height);
        expect(ruleBox!.x + ruleBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
        await page.screenshot({ path: `test-results/layout-screens/players-page-open-rule-${width}-${name}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
