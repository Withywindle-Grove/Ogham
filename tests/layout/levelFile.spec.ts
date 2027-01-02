// A level's map file (dungeon-maps DM1; frame 82-7, approved 2026-12-10; DM-D #956), in a real browser on the layout
// page's invented Gull Tower (`?mapParts=levelFile`, `levelFileLong`, `levelFileFound`, `levelFileNoSize`, `levelFileKept`,
// `levelFilePicture`). What it checks, in plain words:
//   * the tile: its title, the pack's file named, "Add the map file…" a 44 px target; a long file name wraps inside it;
//   * the pop-up of a file with a grid: the file's name over "What the file holds", its four lines, then "Pick another
//     file" and "Use this map", each 44 px high;
//   * the pop-up of a picture with no grid: "This file has no grid", "Pick another file" and "Use it as a picture";
//   * the pop-up of a file that is left out because the app draws the level (#1866, page 146): why, then one button;
//   * nothing scrolls sideways and axe finds no serious problem, at 375 px and 1180 px, light and dark.
// Each drawn state is saved to test-results/layout-screens/ for the pull request's pictures beside 82-7.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import type { Locator } from '@playwright/test';
import { accessibilityProblems, layoutProblems } from './checks.ts';

/** Whether ⓘ stands right after the words (std-21): its drawn sign starts within 24 px of where their text ends, on their line. */
async function gapAfter(words: Locator, info: Locator) {
  const ends = (at: Locator) =>
    at.evaluate((el) => {
      const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!;
      const range = document.createRange();
      range.selectNodeContents(text);
      const box = range.getBoundingClientRect();
      return { left: box.left, right: box.right, middle: box.top + box.height / 2 };
    });
  const [said, sign] = [await ends(words), await ends(info)];
  return { beside: sign.left >= said.right && sign.left - said.right <= 24, onLine: Math.abs(sign.middle - said.middle) <= 4 };
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a level's map file (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (82-7, redrawn 17 Dec): the tile offers "Add the map file" across the tile as a 44 px target, with ⓘ a
      // 44 px target right after the title's words (std-21); a long file name behind ⓘ wraps inside its pop-up, and nothing scrolls sideways.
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
        expect(await gapAfter(page.getByText('This level’s map file', { exact: true }), info)).toEqual({ beside: true, onLine: true });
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

      // Purpose (#2429, approved 28 Dec 2026): with no size from the pack the pop-up asks "Feet in one square" in an empty
      // box; ⓘ stands right after the title's words (std-21), clear of the ✕; the words stand beside the pill on a tablet and over it on a phone, and what stops
      // "Use this map" is said in a pop-up. The same row stands on the tile of a level that keeps its map, with its size.
      test('the feet in one square, asked for and on the tile', async ({ page }) => {
        await page.goto('/layout.html?mapParts=levelFileNoSize');
        const dialog = page.getByRole('dialog');
        const box = dialog.getByRole('textbox', { name: 'Feet in one square' });
        await expect(box).toHaveValue('');
        const boxOf = async (at: ReturnType<typeof dialog.getByRole>) => (await at.boundingBox())!;
        const [info, close] = [await boxOf(dialog.getByRole('button', { name: 'About what happens next' })), await boxOf(dialog.getByRole('button', { name: 'Close' }))];
        expect(await gapAfter(dialog.getByText('What the file holds', { exact: true }), dialog.getByRole('button', { name: 'About what happens next' }))).toEqual({ beside: true, onLine: true });
        expect(info.x + info.width <= close.x || info.y >= close.y + close.height).toBe(true);
        expect(Math.min(info.width, info.height)).toBeGreaterThanOrEqual(44);
        const [words, pill] = [await boxOf(dialog.locator('.square-feet__words')), await boxOf(dialog.locator('.typed-stepper'))];
        if (size.name === 'phone') expect(words.y + words.height).toBeLessThanOrEqual(pill.y);
        else expect(words.x + words.width).toBeLessThan(pill.x);
        expect(pill.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/level-file-no-size-${size.width}-${scheme}.png` });
        await dialog.getByRole('button', { name: 'Use this map' }).click();
        await expect(page.getByText('Type the feet in one square first.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/level-file-no-size-why-${size.width}-${scheme}.png` });

        await page.goto('/layout.html?mapParts=levelFileKept');
        await expect(page.getByRole('textbox', { name: 'Feet in one square' })).toHaveValue('5');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.locator('.level-file').screenshot({ path: `test-results/layout-screens/level-file-kept-${size.width}-${scheme}.png` });
      });

      // Purpose (#2429): on the tile of a level that keeps its map, − at the least size says why, a size that is none says
      // that the old one stays, and a save that is refused says so and puts the old size back.
      test('the feet on the tile: the least, no size, and a refused save', async ({ page }) => {
        await page.goto('/layout.html?mapParts=levelFileRefuses');
        const box = page.getByRole('textbox', { name: 'Feet in one square' });
        const shot = (name: string) => page.screenshot({ path: `test-results/layout-screens/level-file-tile-${name}-${size.width}-${scheme}.png` });
        await expect(box).toHaveValue('1');
        await page.locator('.typed-stepper').getByRole('button').first().click();
        await expect(page.getByText('1 at least.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot('least');
        await page.keyboard.press('Escape');
        await box.fill('0');
        await box.blur();
        await expect(page.getByText('It stays 1 ft.')).toBeVisible();
        await expect(box).toHaveValue('1');
        await shot('stays');
        await page.keyboard.press('Escape');
        await box.fill('10');
        await box.blur();
        await expect(page.getByText('You don\'t have permission to do that.')).toBeVisible();
        await expect(box).toHaveValue('1');
        expect(await layoutProblems(page)).toEqual([]);
        await shot('refused');
      });

      // Purpose (#1866, page 146): a file that is left out because the app draws the level says why in bold over its four
      // lines, and its one button, 44 px high, picks another file.
      test('the pop-up: a file that is left out', async ({ page }) => {
        for (const [state, why] of [
          ['levelFileBlurry', 'The app draws this level: the picture is blurry.'],
          ['levelFileNoFit', 'The app draws this level: the file’s grid doesn’t fit the pack’s.'],
        ] as const) {
          await page.goto(`/layout.html?mapParts=${state}`);
          const dialog = page.getByRole('dialog', { name: 'What the file holds' });
          await expect(dialog.getByText(why)).toHaveCSS('font-weight', '700');
          const [said, list] = [(await dialog.getByText(why).boundingBox())!, (await dialog.getByRole('list').boundingBox())!];
          expect(said.y + said.height).toBeLessThanOrEqual(list.y);
          await expect(dialog.getByRole('listitem')).toHaveCount(4);
          await expect(dialog.getByRole('button')).toHaveCount(2);
          expect((await dialog.getByRole('button', { name: 'Pick another file' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/level-file-${state === 'levelFileBlurry' ? 'blurry' : 'no-fit'}-${size.width}-${scheme}.png` });
        }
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
