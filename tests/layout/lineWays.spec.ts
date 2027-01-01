// The eye of a line that describes a hidden way (#2437), when the way can't be shown, in a real browser on the layout
// page's invented places (`&bookRows=1&lineWay=fails`, `&bookRows=folds&lineWay=slow`): the line stays shown, and words
// beside the eye say that players don't have the way yet; a toast says it where the line was folded away by then. Which
// ways a line shows, and the next tap: src/app/lineWays.test.tsx.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const TITLE = 'The hidden way isn’t shown';
const WHY = 'Players read this line, but they don’t have the way yet. Tap the eye to try again.';

/** The GM's place card with this book text, its hidden way failing. */
async function openCard(page: Page, flags: string) {
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function pictured(page: Page, name: string) {
  await waitForSettled(page, name);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a hidden way that did not follow its line (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });

      // Purpose: the GM reads what players have and what to do next, whole and inside the screen, and the line's eye stays
      // open beside the words.
      test('is said beside the eye, and the line stays shown', async ({ page }) => {
        await openCard(page, 'bookRows=1&lineWay=fails');
        const eye = page.getByRole('switch', { name: 'Show players: Straw' });
        await eye.click();
        await expect(page.getByText(TITLE)).toBeInViewport({ ratio: 1 });
        await expect(page.getByText(WHY)).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.toast')).toHaveCount(0);
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await pictured(page, `line-way-failed-${width}-${scheme}`);
      });

      // Purpose: the GM folded the heading before the answer came, so there is no eye to say it beside: a toast says the
      // same, and the failure is never silent.
      test('is said in a toast when the line is folded away', async ({ page }) => {
        await openCard(page, 'bookRows=folds&lineWay=slow');
        const heading = page.getByRole('button', { name: /^Crack in the Floor/ });
        await heading.click();
        await page.getByRole('switch', { name: /^Show players: A crack as wide/ }).click();
        await heading.click();
        await expect(page.locator('.toast').filter({ hasText: `${TITLE}. ${WHY}` })).toBeInViewport({ ratio: 1 });
        await pictured(page, `line-way-failed-toast-${width}-${scheme}`);
      });
    });
  }
}
