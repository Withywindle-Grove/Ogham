// The toast after Add item, in a real browser at 375 px and on a landscape tablet (1180 px), light and dark, on the
// layout page's invented coin (`layout.html?as=player&coin=1`). Add item never pays (pt-21; LR-8 #1029; page 85, 85-C1,
// approved 2026-12-10), so PK10b's "Spend 4 herons" on the Pack is gone; the town's Buy keeps it (TW4a). Each test saves
// its screen under test-results/layout-screens/lr8-toast-*.png. Purposes:
//   1. A thing added on its own: the plain toast ("… added Storm lantern."), no Spend, on the screen.
//   2. Arrows added onto Wren's reed arrows, which she carries loose: Undo at the right, on the screen and 44 px.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, no serious accessibility problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const;

/** `loose`: puts it with what is carried loose, in place of the bag it goes to by itself (#1883). */
async function add(page: Page, scheme: 'light' | 'dark', search: string, name: string, more = 0, loose = false) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto('/layout.html?as=player&coin=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  await page.getByRole('button', { name: 'Add item' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Add item' });
  await sheet.getByLabel('Search items').fill(search);
  await sheet.getByRole('button', { name: `Choose ${name}` }).click();
  for (let n = 0; n < more; n++) await sheet.getByRole('button', { name: `More ${name}` }).click();
  if (loose) {
    await sheet.getByRole('button', { name: /^Into the .* ▾$/ }).click();
    await page.getByRole('dialog', { name: 'Where it goes' }).getByRole('button', { name: 'Carried loose' }).click();
  }
  await sheet.getByRole('button', { name: `Add ${more + 1} ${name}` }).click();
}

/** A built picture, once the book's faces have loaded and a sheet has finished closing (the toast's bar runs on). */
async function shot(page: Page, name: string, width: number, scheme: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const settling = document.getAnimations().filter((a) => !(a.effect instanceof KeyframeEffect && a.effect.target instanceof Element && a.effect.target.closest('.toast')));
    await Promise.all(settling.map((a) => a.finished.catch(() => undefined)));
  });
  await page.screenshot({ path: `test-results/layout-screens/lr8-toast-${name}-${width}-${scheme}.png` });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the toast after Add item (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test('a thing added on its own: the plain toast, no Spend, on the screen', async ({ page }) => {
        await add(page, scheme, 'storm', 'Storm lantern');
        await expect(page.locator('.toast__text')).toHaveText('Wren of the Lantern Wardens added Storm lantern.');
        const toast = page.locator('.toast');
        await expect(toast.getByRole('button', { name: /^Spend/ })).toHaveCount(0);
        const box = (await toast.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        await shot(page, 'added', size.width, scheme);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test('arrows added onto a stack: Undo at the right, on the screen and 44 px', async ({ page }) => {
        await add(page, scheme, 'reed arrows', 'Reed arrows', 1, true);
        await expect(page.locator('.toast__text')).toHaveText('Wren of the Lantern Wardens added Reed arrows ×2.');
        const toast = page.locator('.toast');
        const undo = (await toast.getByRole('button', { name: 'Undo' }).boundingBox())!;
        const box = (await toast.boundingBox())!;
        expect(undo.x + undo.width).toBeLessThanOrEqual(box.x + box.width);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(undo.height).toBeGreaterThanOrEqual(44);
        await shot(page, 'undo', size.width, scheme);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
