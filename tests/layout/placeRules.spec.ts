// A place's open rules on the players' Scene set out like the book (rgs-2; #1688, scene-build SB14), in a real browser on
// the layout page's invented harbour (`?placeRules=1`: two open rules that carry a button in the pack, one of them with a
// sub-heading, a term and a table, and a third that the pack keeps for the GM).
// What it checks, in plain words:
//   * the two open rules stand in the card one under the other, each its name and the book's words whole, the table
//     inside the card on a phone; no button opens a rule, though the pack gives each one;
//   * nothing of the rule the pack keeps for the GM is on the page;
//   * nothing scrolls sideways, every tap is 44 px and no text is under 14 px. Each test saves its picture.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  test.describe(`a place's open rules set out like the book (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

    // Purpose (rgs-2; hard rule 5): both open rules are read in the card with every block of the book, in place of the
    // rule buttons; the rule the pack keeps for the GM leaves no trace.
    test('stand in the card with their words whole, and the GM’s rule is nowhere', async ({ page }) => {
      await page.goto('/layout.html?as=player&placeRules=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Scene');
      const card = page.getByRole('region', { name: /^Where you are: / });
      const rules = card.locator('.headed-piece');
      await expect(rules.locator('.headed-piece__heading')).toHaveText(['Falling into the harbour', 'Rowing and swimming']);
      const [falling, rowing] = [rules.nth(0), rules.nth(1)];
      for (const words of ['in danger within the turn.', 'Each turn in the water', 'becomes Exhausted.', 'A boat alongside', 'The Reed Marches, p. 40.']) await expect(falling).toContainText(words);
      await expect(rowing).toContainText('A boat crosses between two spots in a turn; a swimmer takes three.');
      await expect(page.getByRole('button', { name: /Someone (fell in|is swimming)/ })).toHaveCount(0);
      await expect(page.getByText(/Tidewife/)).toHaveCount(0);
      const [box, a, b, table] = await Promise.all([card.boundingBox(), falling.boundingBox(), rowing.boundingBox(), falling.getByRole('table').boundingBox()]);
      expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
      expect(table!.x + table!.width).toBeLessThanOrEqual(box!.x + box!.width);
      await page.screenshot({ path: `test-results/layout-screens/place-open-rules-${size.name}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
