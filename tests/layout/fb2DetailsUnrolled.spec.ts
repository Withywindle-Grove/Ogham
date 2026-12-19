// FB-2 (#1368; F-076, Francis 17 Dec: "if left blank (not rolled) do not display"), in a real browser, on the shared
// P1-like character with the age and height left at the kindred's average and the weight rolled
// (`layout.html?as=player&p1=unrolled`, src/testing/layoutP1Character.ts). No mockup: a removal in Francis's words,
// approved from these pictures at sitting C. Purposes, each a plain sentence:
//   1. The Player screen's Details shows the rolled Weight and no Age or Height row, and no "the average, not rolled".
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
  await page.goto('/layout.html?as=player&p1=unrolled');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  test.describe(`Details with an unrolled age and height, ${size.name}, ${size.scheme}`, () => {
    test.use({ colorScheme: size.scheme, viewport: { width: size.width, height: size.height } });

    test(`1. the Player screen's Details shows Weight alone (${size.name}, ${size.scheme})`, async ({ page }) => {
      await openCharacter(page);
      const details = page.getByRole('region', { name: 'Details' });
      const fold = details.getByRole('button', { name: 'Details' });
      await fold.scrollIntoViewIfNeeded();
      await fold.click();
      await expect(fold).toHaveAttribute('aria-expanded', 'true');
      const labels = await details.locator('.book-line > .book-label').allTextContents();
      expect(labels).toContain('Weight');
      expect(labels).not.toContain('Age');
      expect(labels).not.toContain('Height');
      await expect(details.getByText(/the average, not rolled/)).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await details.screenshot({ path: `test-results/layout-screens/fb-2-details-unrolled-${size.name}-${size.scheme}.png` });
    });

    // On a landscape tablet the full sheet has no Details of its own (dec-13 C1: Details is the play column's, above);
    // the phone opens it from the menu.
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
