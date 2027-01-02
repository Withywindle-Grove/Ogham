// Depart at an Area (EB2, #799; spec encounter-loop-b; page 69 of december, 69-1, approved 2026-12-07; the tree of places,
// #2503), in a real browser on the layout page's invented quay with the Sunken Mill adventure (`?places=mill`: the Mill, a
// `dungeon` Area that names "0. Arrival"). What it checks, in plain words:
//   1. 69-1, and SB2 (#1695; page 97, 97-G55): a tap on Arrive in Start expedition's Where puts "0. Arrival" in Where with the
//      Mill under it, and Way of exploring starts on Dungeon, how the Mill is played.
//   2. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Where Arrive stands in the tree, and its size: arriveInPicker.spec.ts (one tree, one rule).
// Named pictures go to test-results/layout-screens.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { intoPlace, openDepartWhere, startSheet } from './depart.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Depart at an Area (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (69-1; SB2, #1695): Arrive fills Where, and the way of exploring starts on how the Mill is played.
      test('Start expedition after Arrive', async ({ page }) => {
        const picker = await openDepartWhere(page, 'mill');
        await intoPlace(picker, 'Saltwick Island');
        await shoot(page, `69-3A-where-${size.name}-${scheme}`);
        await picker.getByRole('button', { name: 'The Sunken Mill: arrive at 0. Arrival' }).click();
        const sheet = startSheet(page);
        await expect(sheet.getByRole('button', { name: 'Where: 0. Arrival, The Sunken Mill' })).toBeVisible();
        await expect(sheet.getByRole('group', { name: 'Way of exploring' }).getByRole('button', { name: 'Dungeon' })).toHaveAttribute('aria-pressed', 'true');
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        await shoot(page, `69-1-start-${size.name}-${scheme}`);
      });
    });
  }
}
