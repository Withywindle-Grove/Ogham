// Divide the stash (MG-6, #1036; spec docs/specs/pack-tab-make-give-reveal.md, "Divide the stash"; page 85, frame
// 85-E1, approved 2026-12-10), in a real browser at 375 px and on a landscape tablet (1180), light and dark. Purposes:
//   1. The stash's foot holds Divide beside Put in; the sheet draws Who shares (Pell marked Down), the coin's words and
//      table, and a row a thing with its group: no sideways scrolling, every target at least 44 px, readable text, no
//      serious accessibility problem.
//   2. Messy data: Wren's name at 45 letters in every group and 999 beads with a long name; the groups become the list
//      where their words don't fit, and nothing runs past the sheet.
//   3. An empty stash (no coin, no thing): the sheet still draws, and Divide explains that nothing would move.
//   4. Divided: the toast says what moved, with Undo.
// The pictures it saves (deviceScaleFactor 2) are the as-built pictures beside 85-E1 in the ticket's status.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const;

async function openDivide(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&stash=1&coin=1&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: /^Party stash/ }).click();
  const stash = page.getByRole('region', { name: 'Party stash' });
  const divide = stash.getByRole('button', { name: 'Divide' });
  await expect(divide).toBeVisible();
  expect((await divide.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  await divide.click();
  const sheet = page.getByRole('dialog', { name: 'Divide the stash' });
  await expect(sheet).toBeVisible();
  // The phone's sheet slides up (200 ms): measured once it has come to rest.
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return sheet;
}

/** Every button in the sheet is at least 44 px high and inside the sheet's width. */
async function targetsFit(sheet: ReturnType<Page['getByRole']>) {
  const card = (await sheet.boundingBox())!;
  // At least the ✕ and Divide.
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 2 })) {
    if (!(await button.isVisible())) continue;
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2, colorScheme: scheme });

      test('divide-sheet: Who shares, the coin and its table, the things (85-E1)', async ({ page }) => {
        const sheet = await openDivide(page, 'divide=1');
        await expect(sheet.getByRole('group', { name: 'Who shares' }).getByRole('button', { name: 'Pell, Down' })).toHaveAttribute('aria-pressed', 'true');
        await expect(sheet.getByText('103 crowns and 7 herons each')).toBeVisible();
        await expect(sheet.getByText('2 herons left over stays in the stash')).toBeVisible();
        await expect(sheet.getByRole('table', { name: 'Coin' })).toBeVisible();
        // The things run on below the foot: it says how many, and once scrolled to the end it says nothing.
        const more = sheet.locator('.divide__more');
        await expect(more).toHaveText(/^\d+ more things? below$/);
        await targetsFit(sheet);
        await page.screenshot({ path: `test-results/layout-screens/divide-sheet-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await sheet.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        await expect(more).toHaveCount(0);
      });

      test('divide-sheet-messy: a 45-letter name and 999 beads fit the sheet', async ({ page }) => {
        const sheet = await openDivide(page, 'divide=1&stashName=long');
        await expect(sheet.getByRole('group', { name: 'Who shares' }).getByRole('button', { name: 'Wren of the Lantern Wardens, Keeper of Fenmor' })).toBeVisible();
        await expect(sheet.getByText(/^Glass trade beads .* ×999$/)).toBeVisible();
        // Nothing in the sheet runs past its own width.
        expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await targetsFit(sheet);
        await page.screenshot({ path: `test-results/layout-screens/divide-sheet-messy-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test('divide-sheet-empty: no coin and no thing, and Divide explains', async ({ page }) => {
        const sheet = await openDivide(page, 'divide=empty');
        await expect(sheet.getByText('Coin: No coin')).toBeVisible();
        await expect(sheet.getByText('Things: 0')).toBeVisible();
        await sheet.getByRole('button', { name: 'Divide' }).click();
        await expect(page.getByText(/^Nothing would move/)).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/divide-sheet-empty-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test('divide-done: the toast says what moved, with Undo', async ({ page }) => {
        const sheet = await openDivide(page, 'divide=1');
        await sheet.getByRole('group', { name: /^Who gets Silver ewer/ }).getByRole('button', { name: 'Orrin' }).click();
        await sheet.getByRole('button', { name: 'Divide' }).click();
        const toast = page.locator('.toast');
        await expect(toast).toContainText(/^Divided: 103 crowns and 7 herons each, 1 thing given\./);
        await expect(toast.getByRole('button', { name: /Undo/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/divide-done-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
