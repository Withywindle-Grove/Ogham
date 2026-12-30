// The players' page in a turn (frame 82-13 C of december/82, approved 2026-12-10; scene-build SB14, SB18, #1693), in a
// real browser on the layout page (`?playerTurn=tile`, `icons`; src/gallery/PlayerTurnSpecimens.tsx). What a character
// does is said aloud (pts-1), so the old "What do you do?" and its sheet (DT2, #947) are gone, and the time tile too (#2178).
// What it checks, in plain words:
//   1. The page asks the player nothing; the weather tile shows its icon.
//   2. Each weather icon draws in its tile.
//   3. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the players' page in a turn (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-13 C; pts-1): the page asks nothing, and the weather shows its icon.
      test('82-13 C: the page asks nothing; the weather shows its icon', async ({ page }) => {
        await page.goto('/layout.html?playerTurn=tile');
        await expect(page.getByRole('button', { name: 'Weather: Drizzle' }).locator('svg')).toHaveCount(1);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.getByText('What do you do?')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/82-13c-weather-tile-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2: every weather icon draws.
      test('each weather icon draws in its tile', async ({ page }) => {
        await page.goto('/layout.html?playerTurn=icons');
        // The seven icons, and the plain cloud where the pack names none.
        await expect(page.getByRole('button', { name: /^Weather: / }).locator('svg')).toHaveCount(8);
        await page.screenshot({ path: `test-results/layout-screens/weather-icons-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
