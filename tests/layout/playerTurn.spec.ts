// The players' page in a turn (frame 82-13 C of december/82, approved 2026-12-10; scene-build SB14, SB18, #1693), in a
// real browser on the layout page (`?playerTurn=tile`, `icons`; src/gallery/PlayerTurnSpecimens.tsx). What a character
// does is said aloud (pts-1), so the old "What do you do?" and its sheet (DT2, #947) are gone, and the time tile too (#2178).
// What it checks, in plain words:
//   1. The page asks the player nothing; the weather tile shows its icon.
//   2. Each weather icon draws in its tile, in the colour of its weather (std-29, #2459).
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
/** The approved colours (Francis, 29 Dec 2026), as the browser says them: each icon's class and colour, in the page's order. */
const COLOURS = {
  light: [['clear', 'rgb(176, 118, 20)'], ['cloudy', 'rgb(94, 87, 76)'], ['rain', 'rgb(43, 106, 159)'], ['storm', 'rgb(91, 74, 156)'], ['snow', 'rgb(42, 131, 158)'], ['fog', 'rgb(127, 120, 109)'], ['wind', 'rgb(71, 120, 108)'], ['cold', 'rgb(42, 131, 158)'], ['heat', 'rgb(194, 86, 47)'], ['cloudy', 'rgb(94, 87, 76)']],
  dark: [['clear', 'rgb(230, 186, 102)'], ['cloudy', 'rgb(181, 170, 150)'], ['rain', 'rgb(122, 179, 230)'], ['storm', 'rgb(179, 162, 238)'], ['snow', 'rgb(191, 224, 240)'], ['fog', 'rgb(149, 138, 120)'], ['wind', 'rgb(143, 192, 177)'], ['cold', 'rgb(191, 224, 240)'], ['heat', 'rgb(233, 132, 95)'], ['cloudy', 'rgb(181, 170, 150)']],
};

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

      // Purpose 2: every weather icon draws, in the colour approved for its weather (std-29, #2459).
      test('each weather icon draws in its tile, in the colour of its weather', async ({ page }) => {
        await page.goto('/layout.html?playerTurn=icons');
        // The nine icons, and the cloud where the pack names none.
        const icons = page.getByRole('button', { name: /^Weather: / }).locator('svg');
        await expect(icons).toHaveCount(10);
        expect(await icons.evaluateAll((all) => all.map((icon) => [icon.classList[2]?.replace('weather-symbol--', ''), getComputedStyle(icon).color]))).toEqual(COLOURS[scheme]);
        await page.screenshot({ path: `test-results/layout-screens/weather-icons-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
