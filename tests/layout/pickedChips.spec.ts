// Picks from a pack's list on the new Player tab (ticket #691, PP8c; frames 64-A1, 64-A4 and 64-A5 of december/64,
// approved 2026-12-05; the Traits row went with PLT13, and a pick is a page of the Abilities book, 99-P10 and 99-Q6),
// in a real browser on the shared P1-like character (layout.html?as=player&new=player&p1=traits and &p1=pickedlong;
// src/testing/layoutSaveBonuses.ts). Purposes, in plain words:
//   1. Two picks (`traits`: Bark hide and the 48-letter gift): the Abilities book names each, the 48-letter name whole
//      inside its row, at 1,180 × 820, 1,440 × 900 and 375, light and dark; the second one opens its own page.
//   2. A phone's full sheet still shows "Picked: Hedge gifts" over two chips (64-A5), the 48-letter name wrapping inside
//      its chip, and the second chip opens its own entry.
//   3. There, one pick from a list named at length (`pickedlong`): the label wraps whole, one chip under it.
//   4. Everywhere: nothing runs past the screen, every chip 44 px tall and 8 px apart, nothing too small
//      (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openNewP1 } from './atTimesLines.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { P1_LONG_LIST, P1_LONG_TRAIT } from '../../src/testing/layoutSaveBonuses.ts';

const SIZES = [
  { name: 'tablet', frame: '64-A1', width: 1180, height: 820 },
  { name: 'pc', frame: '64-A4', width: 1440, height: 900 },
  { name: 'phone', frame: '64-A5', width: 375, height: 812 },
] as const;

/** The Traits section of a phone's full sheet, its own page from the menu. */
async function traitsOfFullSheet(page: Page): Promise<Locator> {
  await openFullSheetFromMenu(page);
  const traits = page.getByRole('region', { name: 'Traits' });
  await traits.scrollIntoViewIfNeeded();
  return traits;
}

/** Each chip at least 44 px tall, and chips on one row 8 px apart or more. */
async function chipsClear(group: Locator) {
  const boxes = await Promise.all((await group.getByRole('button').all()).map(async (c) => (await c.boundingBox())!));
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
  for (let i = 1; i < boxes.length; i++) {
    const [a, b] = [boxes[i - 1]!, boxes[i]!];
    if (Math.abs(a.y - b.y) < 1) expect(b.x - (a.x + a.width)).toBeGreaterThanOrEqual(8);
    else expect(b.y - (a.y + a.height)).toBeGreaterThanOrEqual(8);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose 1.
    test(`the Abilities book names two picks, and the second opens its own page (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'traits', size.width, size.height, scheme);
      await page.getByRole('button', { name: 'Character', exact: true }).click();
      await page.getByRole('button', { name: 'Abilities', exact: true }).click();
      const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
      await expect(book).toBeVisible();
      await book.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const names = book.getByRole('navigation', { name: 'Contents' });
      const long = names.getByRole('button', { name: P1_LONG_TRAIT, exact: true });
      await expect(names.getByRole('button', { name: 'Bark hide', exact: true })).toBeVisible();
      await long.scrollIntoViewIfNeeded();
      // The whole name inside its own row, and the row inside the book.
      expect(await long.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const [row, all] = [(await long.boundingBox())!, (await book.boundingBox())!];
      expect(row.height).toBeGreaterThanOrEqual(43.5);
      expect(row.x + row.width).toBeLessThanOrEqual(all.x + all.width);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/${size.frame}-picked-book-${size.name}-${scheme}.png` });
      await long.click();
      await expect(book.getByRole('article').getByRole('heading', { name: P1_LONG_TRAIT, exact: true })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // The full sheet is checked on a phone only: one code draws its chips at every size.
    if (size.name !== 'phone') continue;

    // Purpose 2.
    test(`${size.frame}: the full sheet shows two picks as "Picked: Hedge gifts" over a chip each (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'traits', size.width, size.height, scheme);
      const traits = await traitsOfFullSheet(page);
      const group = traits.getByRole('group', { name: 'Picked: Hedge gifts' });
      await expect(group.getByRole('heading', { name: 'Picked: Hedge gifts' })).toBeVisible();
      await expect(group.getByRole('button')).toHaveText(['Bark hide', P1_LONG_TRAIT]);
      await chipsClear(group);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await traits.screenshot({ path: `test-results/layout-screens/${size.frame}-picked-chips-${size.name}-${scheme}.png` });
      // The second chip opens its own entry (before #691 only the first could be opened).
      await group.getByRole('button', { name: `${P1_LONG_TRAIT}: open its entry` }).click();
      await expect(page.getByRole('dialog', { name: P1_LONG_TRAIT })).toBeVisible();
    });

    // Purpose 3.
    test(`${size.frame}: one pick from a long-named list, the label wrapping whole (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'pickedlong', size.width, size.height, scheme);
      const traits = await traitsOfFullSheet(page);
      const group = traits.getByRole('group', { name: `Picked: ${P1_LONG_LIST}` });
      await expect(group.getByRole('heading', { name: `Picked: ${P1_LONG_LIST}` })).toBeVisible();
      await expect(group.getByRole('button')).toHaveText(['Bark hide']);
      await chipsClear(group);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await traits.screenshot({ path: `test-results/layout-screens/${size.frame}-picked-chips-long-${size.name}-${scheme}.png` });
    });
  }
}
