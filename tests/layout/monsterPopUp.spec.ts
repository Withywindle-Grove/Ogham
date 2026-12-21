// The monster pop-up (FB-5, #1371; page 94, frame 94-1R, approved 2026-12-18; rulings ff-1 and ff-2), opened from the
// GM's "An encounter" card on the layout page's invented harbour (`&encounter=before`: two bog lurkers). What it checks,
// in plain words:
//   * the count stands in the title, "Bog lurker (2)", and no "How many" line is left under it (ff-1);
//   * the kinds follow Hit points in the quiet colour, "Hit points 2d8 (9), beast, fen", and the foot has no Kinds line
//     (ff-2; after a comma, as words rule 11 refuses the frame's middle dot); the card's own stat line keeps the hit
//     points without them;
//   * nothing scrolls sideways, and axe finds no serious problem, at 1180 × 820, the PC (1440) and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openPopUp(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&encounter=before');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  const row = page.locator('.waiting-encounter').getByRole('button', { name: 'Bog lurker: read it' });
  // The card's stat line keeps the hit points alone (94-1R draws the card without the kinds).
  await expect(row).not.toContainText('beast');
  await row.click();
  const popUp = page.getByRole('dialog', { name: 'Bog lurker (2)' });
  await expect(popUp).toBeVisible();
  await popUp.evaluate((card) => Promise.all(card.getAnimations().map((a) => a.finished)));
  return popUp;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The monster pop-up (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (ff-1, ff-2; 94-1R): the title carries the count and no "How many" line is left; the kinds follow Hit
      // points after a comma in the quiet colour, not the label's, and no Kinds line is at the foot; the page passes
      // the layout and accessibility checks.
      test('the count in the title, the kinds beside Hit points', async ({ page }) => {
        const popUp = await openPopUp(page);
        await expect(popUp.getByRole('heading', { name: 'Bog lurker (2)' })).toBeVisible();
        await expect(popUp.getByText(/How many/)).toHaveCount(0);
        await expect(popUp.getByText(/Kinds/)).toHaveCount(0);
        const aside = popUp.locator('.stat-block__aside');
        await expect(aside).toHaveText(', beast, fen');
        const pair = popUp.locator('.stat-block__pair:has(.stat-block__aside)');
        await expect(pair).toHaveText('Hit points 2d8 (9), beast, fen');
        const colours = await pair.evaluate((el) => ({
          aside: getComputedStyle(el.querySelector('.stat-block__aside')!).color,
          label: getComputedStyle(el.querySelector('.stat-block__label')!).color,
        }));
        expect(colours.aside).not.toBe(colours.label);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/monster-popup-${size.width}-${scheme}.png` });
      });
    });
  }
}
