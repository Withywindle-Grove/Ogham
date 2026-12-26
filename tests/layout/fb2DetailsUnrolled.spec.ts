// FB-2 (#1368; F-076, Francis 17 Dec: "if left blank (not rolled) do not display"), in a real browser, on the shared
// P1-like character with the age and height left at the kindred's average and the weight rolled
// (`layout.html?as=player&new=player&p1=unrolled`, src/testing/layoutP1Character.ts). No mockup: a removal in Francis's
// words, approved from these pictures at sitting C. Purposes, each a plain sentence:
//   1. The new Player tab's Details book (99-P12; #1839) names the rolled Weight and no Age or Height, and never says
//      "the average, not rolled".
//   2. The full sheet's "Details and backstory", opened from a phone's menu, does the same.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, scheme: 'light' },
  { name: 'tablet', width: 1180, height: 820, scheme: 'dark' },
  { name: 'phone', width: 375, height: 812, scheme: 'light' },
] as const;

async function openCharacter(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=unrolled');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .level-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  test.describe(`Details with an unrolled age and height, ${size.name}, ${size.scheme}`, () => {
    test.use({ colorScheme: size.scheme, viewport: { width: size.width, height: size.height } });

    test(`1. the Details book names Weight alone (${size.name}, ${size.scheme})`, async ({ page }) => {
      await openCharacter(page);
      await page.getByRole('button', { name: 'Character', exact: true }).click();
      await page.getByRole('button', { name: 'Details', exact: true }).click();
      const details = page.getByRole('dialog', { name: 'Details' });
      const weight = details.getByRole('button', { name: 'Weight', exact: true });
      await expect(weight).toBeVisible();
      await expect(details.getByRole('button', { name: 'Age', exact: true })).toHaveCount(0);
      await expect(details.getByRole('button', { name: 'Height', exact: true })).toHaveCount(0);
      await weight.click();
      await expect(details.getByRole('heading', { name: 'Weight', exact: true })).toBeVisible();
      await expect(details.getByText(/the average, not rolled/)).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await details.screenshot({ path: `test-results/layout-screens/fb-2-details-unrolled-${size.name}-${size.scheme}.png` });
    });

    // The phone opens the full sheet from the menu; a tablet held sideways has no row for it.
    if (size.name === 'phone') test(`2. the full sheet's Details and backstory shows Weight alone (${size.name}, ${size.scheme})`, async ({ page }) => {
      await openCharacter(page);
      await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Full character sheet', exact: true }).click();
      const section = page.getByRole('region', { name: 'Details and backstory' });
      await section.scrollIntoViewIfNeeded();
      await expect(section).toBeVisible();
      await expect(section.getByText('Weight', { exact: true })).toBeVisible();
      await expect(section.getByText('Age', { exact: true })).toHaveCount(0);
      await expect(section.getByText('Height', { exact: true })).toHaveCount(0);
      await expect(section.getByText(/the average, not rolled/)).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await section.screenshot({ path: `test-results/layout-screens/fb-2-sheet-details-unrolled-${size.name}-${size.scheme}.png` });
    });
  });
}
