// Two hidden lines of one person and of one hoard, where what players were shown before can't be read (#2672, #2673), on the
// layout page's invented wreck (`&twoLines=unread`; src/testing/layoutHarness.tsx). In plain words: a tap on "Edit the piece's
// words" opens no form; a pop-up from that row says that the place isn't read yet, whole on the screen, and the sheet stays.
// Pictures under test-results/layout-screens/lines-not-read-*.png.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const DOORS = [
  { of: 'person', box: /^Open Mother Sedge/, sheet: /Mother Sedge$/ },
  { of: 'hoard', box: 'Open the treasure: Strongbox', sheet: 'Treasure here' },
] as const;

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the edit row while the lines are not read (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });

      // Purpose: while what was shown before is read, the Encounter sheet's Location says that it still reads who is here.
      test('Location says that it still reads who is here', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=wreck&session=running&carries=1&twoLines=slow');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.getByRole('button', { name: DOORS[0].box })).toBeVisible();
        await page.getByRole('button', { name: 'Encounter', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Encounter' });
        await sheet.getByRole('button', { name: 'Location' }).click();
        await expect(sheet.getByText('Still reading who is here.')).toBeInViewport({ ratio: 1 });
        await waitForSettled(page, `lines-not-read-location-${width}-${scheme}`);
        await page.screenshot({ path: `test-results/layout-screens/lines-not-read-location-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      for (const { of, box, sheet } of DOORS) {
        // Purpose: the edit row of the sheet says why it opens nothing, and both the pop-up and the sheet are whole.
        test(`says so over the ${of}'s sheet, which stays`, async ({ page }) => {
          await page.goto('/layout.html?as=gm&placePage=wreck&session=running&carries=1&twoLines=unread');
          await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
          await page.getByRole('button', { name: box }).click();
          const opened = page.getByRole('dialog', { name: sheet });
          await opened.getByRole('button', { name: "Edit the piece's words" }).click();
          await expect(page.getByText('The place isn’t read yet')).toBeInViewport({ ratio: 1 });
          await expect(page.getByText('Try again in a moment.')).toBeInViewport({ ratio: 1 });
          await expect(opened).toBeVisible();
          await expect(page.getByRole('dialog', { name: 'Edit piece' })).toHaveCount(0);
          await waitForSettled(page, `lines-not-read-${of}-${width}-${scheme}`);
          await page.screenshot({ path: `test-results/layout-screens/lines-not-read-${of}-${width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }
    });
  }
}
