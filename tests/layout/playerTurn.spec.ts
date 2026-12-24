// The players' page in a turn (frame 82-13 C of december/82, approved 2026-12-10; scene-build SB14, SB18, #1693), in a
// real browser on the layout page (`?playerTurn=tile`, `icons`; src/gallery/PlayerTurnSpecimens.tsx). What a character
// does is said aloud (pts-1), so the old "What do you do?" and its sheet (DT2, #947) are gone.
// What it checks, in plain words:
//   1. The turn tile says "Dungeon" and "Turn 14" and asks the player nothing: no button in it; the weather tile shows
//      its icon.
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

      // Purpose 1 (82-13 C; pts-1): the turn, with nothing to press, and the weather's icon.
      test('82-13 C: the turn tile says the turn and asks nothing; the weather shows its icon', async ({ page }) => {
        await page.goto('/layout.html?playerTurn=tile');
        const tiles = page.locator('.players-facts__time');
        await expect(tiles).toHaveCount(2);
        await page.evaluate(() => document.fonts.ready);
        await expect(tiles.first()).toContainText('Dungeon');
        await expect(tiles.first()).toContainText('Turn 14');
        await expect(tiles.getByRole('button')).toHaveCount(0);
        await expect(page.getByText('What do you do?')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Weather: Drizzle' }).locator('svg')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/82-13c-turn-tile-${size.name}-${scheme}.png`, fullPage: true });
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
