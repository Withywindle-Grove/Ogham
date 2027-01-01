// The skyline of a town with no picture (town TWN6, #2253; M105 and M109, approved 2026-12-27, in the private notes), in a
// real browser: the drawing alone on the layout page (`?skyline=…`), because no screen draws one until the arrival (#2252).
//   * the four sizes of M109 and a town with no size, on a tablet and a phone, in light and dark, with a picture for review;
//   * it fills its box and is cut there, never squeezed.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SCREENS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const;
const TOWNS = [
  { step: 'hamlet', name: 'Thornwick Ferry', word: 'Hamlet' },
  { step: 'village', name: 'Eelstow', word: 'Village' },
  { step: 'town', name: 'Mossford', word: 'Small town' },
  { step: 'city', name: 'Greywater', word: 'City' },
  { step: 'none', name: 'Reedwick', word: '' },
] as const;
const address = (town: { name: string; word: string }) => `/layout.html?skyline=${encodeURIComponent(town.name)}&size=${encodeURIComponent(town.word)}`;

for (const screen of SCREENS)
  for (const scheme of ['light', 'dark'] as const)
    test.describe(`the skyline (${screen.name}, ${scheme})`, () => {
      test.use({ viewport: { width: screen.width, height: screen.height }, colorScheme: scheme });

      for (const town of TOWNS)
        // Purpose: the picture fills the screen to each edge, its circle of a sun stays a circle, and nothing scrolls.
        test(`${town.step}: fills its box and is not squeezed`, async ({ page }) => {
          await page.goto(address(town));
          const skyline = page.locator('.skyline');
          await expect(skyline).toBeVisible();
          expect(await skyline.boundingBox()).toEqual({ x: 0, y: 0, width: screen.width, height: screen.height });
          const sun = (await page.locator('.skyline__sun').boundingBox())!;
          expect(sun.width / sun.height).toBeCloseTo(1, 1);
          // The sky reaches past the box on both sides, or just to it: no bare edge.
          const sky = (await skyline.locator('rect').boundingBox())!;
          expect(sky.x).toBeLessThanOrEqual(0.5);
          expect(sky.y).toBeLessThanOrEqual(0.5);
          expect(sky.x + sky.width).toBeGreaterThanOrEqual(screen.width - 0.5);
          expect(sky.y + sky.height).toBeGreaterThanOrEqual(screen.height - 0.5);
          await page.screenshot({ path: `test-results/layout-screens/skyline-${town.step}-${screen.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
    });
