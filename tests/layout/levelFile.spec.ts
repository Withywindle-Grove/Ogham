// A level's map file (dungeon-maps DM1; frame 82-7, approved 2026-12-10; DM-D #956), in a real browser on the layout
// page's invented Gull Tower (`?mapParts=levelFile`, `levelFileLong`, `levelFileFound`, `levelFilePicture`). What it
// checks, in plain words:
//   * the tile: its title, the pack's file named, "Add the map file…" a 44 px target; a long file name wraps inside it;
//   * the pop-up of a file with a grid: the file's name over "What the file holds", its four lines, then "Pick another
//     file" and "Use this map", each 44 px high;
//   * the pop-up of a picture with no grid: "This file has no grid", "Pick another file" and "Use it as a picture";
//   * nothing scrolls sideways and axe finds no serious problem, at 375 px and 1180 px, light and dark.
// Each drawn state is saved to test-results/layout-screens/ for the pull request's pictures beside 82-7.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a level's map file (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (82-7, redrawn 17 Dec): the tile offers "Add the map file" across the tile as a 44 px target, with ⓘ a
      // 44 px target at the right; a long file name behind ⓘ wraps inside its pop-up, and nothing scrolls sideways.
      test('the tile: ⓘ and Add the map file across it', async ({ page }) => {
        await page.goto('/layout.html?mapParts=levelFile');
        await expect(page.getByText('This level’s map file')).toBeVisible();
        const add = page.getByRole('button', { name: 'Add the map file' });
        const addBox = (await add.boundingBox())!;
        const tileBox = (await page.locator('.level-file').boundingBox())!;
        expect(addBox.height).toBeGreaterThanOrEqual(44);
        expect(addBox.width).toBeGreaterThan(tileBox.width * 0.8);
        const info = page.getByRole('button', { name: 'About this level’s map file' });
        expect((await info.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.locator('.level-file').screenshot({ path: `test-results/layout-screens/level-file-tile-${size.width}-${scheme}.png` });
        await page.goto('/layout.html?mapParts=levelFileLong');
        await page.getByRole('button', { name: 'About this level’s map file' }).click();
        await expect(page.getByText(/^The pack names /)).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (82-7, redrawn 17 Dec): the file's pop-up says what it holds in four lines and offers "Pick another
      // file" and "Use this map" as one group of one width, each 44 px high, the page passing the layout and
      // accessibility checks.
      test('the pop-up: what the file holds, then its two buttons', async ({ page }) => {
        await page.goto('/layout.html?mapParts=levelFileFound');
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('What the file holds')).toBeVisible();
        await expect(dialog.getByRole('listitem')).toHaveCount(4);
        const boxes = [];
        for (const name of ['Pick another file', 'Use this map']) boxes.push((await dialog.getByRole('button', { name }).boundingBox())!);
        for (const box of boxes) expect(box.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(boxes[0]!.width - boxes[1]!.width)).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/level-file-found-${size.width}-${scheme}.png` });
      });

      // Purpose (82-7): a picture with no grid says so and offers "Pick another file" and "Use it as a picture".
      test('the pop-up: a file with no grid', async ({ page }) => {
        await page.goto('/layout.html?mapParts=levelFilePicture');
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('This file has no grid')).toBeVisible();
        for (const name of ['Pick another file', 'Use it as a picture']) expect((await dialog.getByRole('button', { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/level-file-picture-${size.width}-${scheme}.png` });
      });
    });
  }
}
