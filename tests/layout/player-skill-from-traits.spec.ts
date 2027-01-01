// A picked trait's better chance at a skill (#2662), on the P1-like character (`&p1=traitskill`, layoutSaveBonuses.ts):
// Bark hide makes Hark 3+ at all times, and a gift with a long name makes it 2+ in one situation. Purposes:
//   The skill's page in the open book, and its pop-up on the full sheet, name each trait with its chance under "From
//   your traits", whole and wrapping, on a tablet and on a 375 px phone, in light and dark.
//   No sideways scroll, no text too small, no serious accessibility problem.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { P1_LONG_TRAIT } from '../../src/testing/layoutSaveBonuses.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const WORDS = `From your traits Bark hide, 3+. ${P1_LONG_TRAIT}, 2+ when rowing at night.`;

/** The open pop-up says the line whole and fits the screen; then its picture. */
async function checkLine(page: Page, dialog: Locator, picture: string) {
  const line = dialog.locator('.book-line', { hasText: 'From your traits' });
  await expect(line).toHaveText(WORDS);
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, picture);
  expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: `test-results/layout-screens/${picture}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`"From your traits" (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test.beforeEach(async ({ page }) => {
        await page.goto('/layout.html?as=player&new=player&p1=traitskill');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.locator('.player-page .score-row').first()).toBeVisible();
      });

      test(`the skill's page in the book (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.getByRole('button', { name: 'Character', exact: true }).click();
        await page.getByRole('button', { name: 'Skills', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Skills' });
        await dialog.getByRole('button', { name: /^Hark/ }).click();
        await checkLine(page, dialog, `skill-from-traits-page-${size.name}-${scheme}`);
      });

      test(`the skill's pop-up on the full sheet (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await page.getByRole('button', { name: 'Full character sheet' }).click();
        await page.getByRole('button', { name: /^Hark/ }).click();
        await checkLine(page, page.getByRole('dialog', { name: 'Hark' }), `skill-from-traits-popup-${size.name}-${scheme}`);
      });
    }
  });
}
