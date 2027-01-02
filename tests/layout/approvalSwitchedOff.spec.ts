// The switched-off rows on the approval card (#537; mockup december/62, frame 62-6, tablet approved 2026-12-04), in a
// real browser: `?supplement=1&flag=3`, where a waiting character with a 43-letter name, from a player with a long one,
// uses a long-named kin-class and a kindred that are both off.
// Purposes:
//   Two rows under "From …" and above the review, each 44 px high at least and 8 px apart, their words inside them; a
//   tap opens the pop-up in its own form. Nothing scrolls sideways and axe finds no serious problem, in light and dark
//   at 1180 × 820 and 375 × 812. Pictures: 62-6-approval-<width>-<scheme>.png and 62-6-approval-pop-….
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

for (const size of [
  { width: 1180, height: 820, form: /dialog--centred/ },
  { width: 375, height: 812, form: /dialog--sheet/ },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`switched-off rows on the approval card (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('two rows, apart, above the review, opening the pop-up', async ({ page }) => {
        await page.goto('/layout.html?as=gm&supplement=1&flag=3');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Players');
        const card = page.getByRole('group', { name: 'New character waiting: Hollis Ashgrove-Underhill of the Long Roads' });
        const rows = card.getByRole('button', { name: /^Uses .*, off in this campaign$/ });
        await expect(rows).toHaveCount(2);
        await page.evaluate(() => document.fonts.ready);
        let above = (await card.getByText(/^From Aoife/).boundingBox())!;
        for (const [n, row] of (await allOf(rows, { atLeast: 2 })).entries()) {
          const [box, words] = [(await row.boundingBox())!, (await row.locator('.warning-line').boundingBox())!];
          expect(box.height, 'the row 44 px').toBeGreaterThanOrEqual(43.5);
          const gap = box.y - (above.y + above.height);
          if (n > 0) expect(Math.round(gap), 'the rows 8 px apart').toBe(8);
          else expect(gap, 'under whose it is').toBeGreaterThanOrEqual(0);
          expect(words.x >= box.x - 1 && words.x + words.width <= box.x + box.width + 1, 'the words inside the row').toBe(true);
          above = box;
        }
        expect((await card.getByRole('region', { name: /, as made$/ }).boundingBox())!.y, 'above the review').toBeGreaterThanOrEqual(above.y + above.height);
        await card.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/62-6-approval-${size.width}-${scheme}.png` });
        await rows.first().click();
        const dialog = page.getByRole('dialog', { name: /is off in this campaign$/ });
        await expect(dialog).toHaveClass(size.form);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/62-6-approval-pop-${size.width}-${scheme}.png` });
      });
    });
  }
}
