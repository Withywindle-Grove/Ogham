// The players' town (loop 5b piece K1, TC14; ticket #278; spec docs/specs/town-rest.md "Piece K", seam 4; page 54,
// 54-1, 54-3, 54-3b, 54-3c, 54-4, 54-5, 54-6, approved 2026-11-29, l5b-5), in a real browser on the layout page's
// invented Reedmouth (`?as=player&playersTown=N`, `&name=long`, `&placePicture=1`, `&fail=list|sheet`). What it checks, in
// plain words:
//   * "Places you know" in the town's card at the left, under its description, with no count; eight rows then "4 more
//     places. Show all 12"; a setting's stall as a plain row; "Closed today." on the closed row; nothing shown: the
//     empty line; a failed read: the line and Try again under what was there;
//   * a row's tap opens the wide sheet: the town's name over the heading, the picture beside the words from 960 px, one
//     column without; "Closed today." under a closed place's heading; a failed read with Try again in the sheet; the
//     72-character name numbered 999 wraps in the row and the heading; ✕ brings focus back to the row;
//   * the picture opened from the sheet keeps its own form (a centred card, not placed beside its button);
//   * at 375 px and 1,024 px, light and dark (Larger text at 375 px): nothing scrolls sideways, every tap is 44 px, one
//     accent at most, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens/players-town-*.png, to set beside page 54's frames; not compared pixel
// by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra = '') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
  const known = page.getByRole('group', { name: 'Places you know' });
  await expect(known).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
  return known;
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/players-town-${name}.png`, fullPage: true });
const sheetShot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/players-town-${name}.png` });

/** Every tap target in a box is 44 px at least (the row's open button, Show all's link line aside). */
async function targetsOf(scope: ReturnType<Page['locator']>) {
  return scope.locator('button').evaluateAll((els) => els.filter((el) => !el.classList.contains('button-quiet--inline')).map((el) => ({ name: el.textContent ?? '', height: el.getBoundingClientRect().height })));
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' town (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (54-1, 54-4, 54-5 D; trb-2): in the town's card at the left, under the description, eight rows then
      // "4 more places. Show all 12" (on a phone too); the stall a plain row; Closed today on the fifth; no count; 44 px.
      test('Places you know: eight, then Show all; the stall a plain row', async ({ page }) => {
        const known = await openTown(page, '&playersTown=12');
        const card = page.locator('.players-place').filter({ has: known });
        await expect(card.getByRole('heading', { name: 'Reedmouth' })).toBeVisible();
        await expect(known.locator('.list-row__title')).toHaveCount(8);
        await expect(known.getByText('4 more places.', { exact: false })).toBeVisible();
        await expect(known.locator('.players-town__line').filter({ hasText: 'A forge that never seems to go out.' }).getByText('Closed today.')).toBeVisible();
        await expect(known.getByRole('heading', { name: 'Places you know' })).toHaveText('Places you know');
        for (const t of await targetsOf(known)) expect(t.height, t.name).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, `twelve-${size.name}-${scheme}`);
        await known.getByRole('button', { name: 'Show all 12' }).click();
        await expect(known.locator('.list-row__title')).toHaveCount(12);
        const stall = known.locator('.list-row').filter({ hasText: 'The Ferry Stall' });
        await expect(stall.getByText('Shop, sells')).toBeVisible();
        await expect(stall.getByRole('button')).toHaveCount(0);
        expect(await page.locator('.button-primary:visible').count()).toBeLessThanOrEqual(1);
      });

      // Purpose (54-5 A, E): nothing shown, the empty line, no blank box; a failed read, the line and Try again.
      test('the empty line, and a failed read with Try again', async ({ page }) => {
        const known = await openTown(page, '&playersTown=0');
        await expect(known.getByText('Your GM hasn’t shown any places here yet.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `empty-${size.name}-${scheme}`);
        const failed = await openTown(page, '&playersTown=2&fail=list');
        await expect(failed.getByText('Couldn’t load the places you know.')).toBeVisible();
        const retry = failed.getByRole('button', { name: 'Try again' });
        expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, `failed-${size.name}-${scheme}`);
      });

      // Purpose (54-3, 54-3b): a tap opens the wide sheet, the town over the heading, the picture beside the words from
      // 960 px and above them under it; ✕ brings focus back to the row; the picture opened large keeps its own form.
      test('a place opened, with its picture', async ({ page }) => {
        const known = await openTown(page, '&playersTown=3&placePicture=1');
        const row = known.getByRole('button', { name: 'Open 1. The Lantern Chapel' });
        await row.click();
        const sheet = page.getByRole('dialog', { name: /1\. The Lantern Chapel/ });
        await expect(sheet.getByText('Brass, green with age, never let go out.', { exact: false })).toBeVisible();
        await expect(sheet.getByText('Reedmouth', { exact: true })).toBeVisible();
        await expect(sheet.locator('.town-sheet__left img')).toBeVisible();
        const left = (await sheet.locator('.town-sheet__left').boundingBox())!;
        const right = (await sheet.locator('.town-sheet__right').boundingBox())!;
        if (size.width >= 960) expect(right.x).toBeGreaterThan(left.x + left.width - 1);
        else expect(right.y).toBeGreaterThanOrEqual(left.y + left.height - 1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await sheetShot(page, `sheet-picture-${size.name}-${scheme}`);
        // The picture opened large: a centred card of its own (SheetScope), not placed beside its button, and never the
        // sheet from the foot, though the town sheet now is one (FX3-3; a pop-up opened from a sheet keeps its own form).
        await sheet.locator('.town-sheet__left button').first().click();
        const big = page.getByRole('dialog').last();
        await expect(big).toBeVisible();
        await expect(big).not.toHaveClass(/dialog--sheet/);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Close' }).last().click();
        await expect(row).toBeFocused();
      });

      // Purpose (54-3b, 54-3c, 54-6 D): no picture, one column; a closed place says Closed today under its heading;
      // a failed sheet read says so with Try again and the sheet stays open.
      test('a closed place in one column, and a failed sheet', async ({ page }) => {
        const known = await openTown(page, '&playersTown=6');
        await known.getByRole('button', { name: 'Open 5. Hob Tanner’s (bladesmith)' }).click();
        const sheet = page.getByRole('dialog', { name: /5\. Hob Tanner/ });
        await expect(sheet.getByText('Closed today.')).toBeVisible();
        await expect(sheet.locator('.town-sheet--two')).toHaveCount(0);
        // l.356: the one column is held to the reading width (65ch), never the sheet's whole width.
        const column = await sheet.locator('.town-sheet').evaluate((el) => ({ width: el.getBoundingClientRect().width, max: getComputedStyle(el).maxInlineSize }));
        expect(column.max).not.toBe('none');
        expect(column.width).toBeLessThanOrEqual(parseFloat(column.max) + 0.5);
        expect(await layoutProblems(page)).toEqual([]);
        await sheetShot(page, `sheet-closed-${size.name}-${scheme}`);
        const again = await openTown(page, '&playersTown=2&fail=sheet');
        await again.getByRole('button', { name: 'Open 1. The Lantern Chapel' }).click();
        const failed = page.getByRole('dialog', { name: /1\. The Lantern Chapel/ });
        await expect(failed.getByText('Couldn’t open what you know of this place.')).toBeVisible();
        expect((await failed.getByRole('button', { name: 'Try again' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await accessibilityProblems(page)).toEqual([]);
        await sheetShot(page, `sheet-failed-${size.name}-${scheme}`);
      });

      // Purpose (seam 4): a 72-character name numbered 999 wraps inside its row and the sheet's heading, never cut; a
  // 300-character description is one line in the row and whole in the sheet.
      test('a long name numbered 999 wraps', async ({ page }) => {
        const known = await openTown(page, '&playersTown=2&name=long');
        const title = known.locator('.list-row__title').first();
        await expect(title).toHaveText(/^999\. The Chapel of the Seven Drowned Lanterns/);
        expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        // Its 300-character description is cut to one line in the row (ppf-4), whole in the sheet.
        const line = known.locator('.players-town__words').first();
        const lineBox = await line.evaluate((el) => ({ height: el.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(el).lineHeight) }));
        expect(lineBox.height).toBeLessThanOrEqual(lineBox.lineHeight + 1);
        await known.getByRole('button', { name: /Open 999\./ }).click();
        await expect(page.getByRole('dialog').getByText(/where the ferry families write the names of the drowned each year\./)).toBeVisible();
        const heading = page.getByRole('dialog').getByRole('heading', { name: /999\./ });
        expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        await sheetShot(page, `sheet-long-${size.name}-${scheme}`);
      });
    });
  }
}

test.describe("the players' town, Larger text at 375 px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  // Purpose (seam 4): with Larger text the rows, Show all and the sheet still fit at 375 px.
  test('fits with Larger text', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    const known = await openTown(page, '&playersTown=12');
    expect(await layoutProblems(page)).toEqual([]);
    await shot(page, 'larger-phone');
    await known.getByRole('button', { name: 'Open 1. The Lantern Chapel' }).click();
    expect(await layoutProblems(page)).toEqual([]);
  });
});
