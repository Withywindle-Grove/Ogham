// The plain ember, the one mark for uses (LSC-6 #1324; spec light-speed-charge, "The embers as the uses mark"; lsc-6;
// frames 91-E1 and 91-E2 colour A of december/91, approved 2026-12-17), on the new Player tab (page 99, 99-P2;
// `?new=player`). Two layout.html worlds: `p1=1` (Brannoch, his Steady flame with one use a day, pinned here from the
// Abilities book) and `itemPower=1` (Wren's pinned Thornhilt blade power, once a day). At 1180 and 375 px, light and
// dark. Purposes, each a plain sentence:
//   1. A pinned trait's uses show as plain embers between its words and its button (99-P2), in the `--ember-plain` core
//      (verdigris), level with the button; "1 of 1 left today" is heard in the row's name and not seen, and the line under
//      the name says "Back each day".
//   2. A pinned item power's row is the same: a plain ember by its button, its count heard only. What the power does
//      ("Casts Unmake fear") stands in the pop-up that the row opens.
//   3. Nothing spills sideways, and the layout and accessibility checks find nothing.
//   4. The full sheet's Magic section draws its spells a day as embers in the caster's colour, gold for a divine one
//      (lsc-6; Francis, 2026-12-17), and its Abilities draw their uses as plain embers.
// Each run saves the pictures beside 91-E1 and 91-E2 (`layout-screens/91-E1-embers-plain-<size>-<scheme>.png`,
// `layout-screens/91-E2-embers-plain-item-<size>-<scheme>.png`) and the full sheet's
// (`layout-screens/91-E-full-sheet-embers-plain-<size>-<scheme>.png`; no frame draws it).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

/** The plain ember's core, light and dark (lsc-6). */
const CORE = { light: 'rgb(47, 122, 90)', dark: 'rgb(98, 194, 150)' } as const;
/** The divine ember's core, light and dark (`--ember-divine`). */
const DIVINE = { light: 'rgb(185, 127, 28)', dark: 'rgb(224, 164, 69)' } as const;

async function dark(page: Page, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
}

/** A pinned row with one use left: one plain ember between the words and the button, level with it; the count heard only. */
async function oneEmber(row: Locator, scheme: 'light' | 'dark') {
  await expect(row.locator('.hand-row__line')).toHaveText('Back each day');
  const ember = row.locator('.embers--plain .embers__ember');
  await expect(row.locator('.embers__ember, .embers__spent')).toHaveCount(1);
  await expect(ember).toHaveCount(1);
  expect(await ember.evaluate((el) => getComputedStyle(el, '::after').backgroundColor)).toBe(CORE[scheme]);
  const [words, mark, act] = [(await row.locator('.hand-row__words').boundingBox())!, (await ember.boundingBox())!, (await row.locator('.hand-row__act').boundingBox())!];
  expect(mark.x, 'the ember stands after the words').toBeGreaterThanOrEqual(words.x + words.width - 0.5);
  expect(mark.x + mark.width, 'the ember stands before the button').toBeLessThanOrEqual(act.x + 0.5);
  expect(Math.abs(mark.y + mark.height / 2 - (act.y + act.height / 2)), 'the ember is level with the button').toBeLessThanOrEqual(1);
  // The count's words are the screen reader's: drawn one pixel square, off the reading eye.
  const said = row.locator('.hand-row__name .visually-hidden');
  await expect(said).toHaveText(', 1 of 1 left today');
  expect((await said.boundingBox())!.width).toBeLessThanOrEqual(1);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1, 3. a pinned trait's use is a plain ember by its button, the words heard (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        await page.goto('/layout.html?as=player&new=player&p1=1');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await page.getByRole('button', { name: 'Character', exact: true }).click();
        await page.getByRole('button', { name: 'Abilities', exact: true }).click();
        const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
        await book.getByRole('button', { name: 'Pin Steady flame to top' }).click();
        await expect(book.getByRole('button', { name: /^Unpin Steady flame/ })).toBeVisible();
        await book.getByRole('button', { name: 'Close', exact: true }).click();
        await expect(book).toHaveCount(0);
        const row = page.getByRole('region', { name: 'Pinned' }).locator('.hand-row').filter({ hasText: 'Steady flame' });
        await expect(row).toBeVisible();
        await oneEmber(row, scheme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-E1-embers-plain-${size.name}-${scheme}.png` });
      });

      test(`2, 3. a pinned item power's use is a plain ember by its button, the words heard, its note in the pop-up (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        await page.goto('/layout.html?as=player&new=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.evaluate(() => document.fonts.ready);
        const row = page.getByRole('region', { name: 'Pinned' }).locator('.hand-row').filter({ hasText: 'Thornhilt blade: Bolster courage' });
        await expect(row).toBeVisible();
        await oneEmber(row, scheme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-E2-embers-plain-item-${size.name}-${scheme}.png` });
        await row.locator('.hand-row__open').click();
        const popup = page.getByRole('dialog', { name: 'Thornhilt blade: Bolster courage' });
        await expect(popup.getByText('Casts Unmake fear', { exact: true })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // The full sheet's own page opens from the menu on a phone only (a landscape tablet has no such row); one code
      // draws it on both.
      test(`4, 3. the full sheet's spells a day take the caster's colour, and its Abilities draw plain embers (${size.name}, ${scheme})`, async ({ page }) => {
        test.skip(size.name !== '375', 'the full sheet’s own page opens from the menu on a phone');
        await dark(page, scheme);
        await page.goto('/layout.html?as=player&new=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.evaluate(() => document.fonts.ready);
        await openFullSheetFromMenu(page);
        const levels = page.getByRole('list', { name: 'Spells a day' });
        await expect(levels).toBeVisible();
        // Wren is a divine caster: gold embers, never the plain green (Francis, 2026-12-17).
        await expect(levels.locator('.embers--divine .embers__ember').first()).toBeVisible();
        await expect(levels.locator('.embers--plain')).toHaveCount(0);
        await expect(levels.locator('.use-dots')).toHaveCount(0);
        const gold = await page.evaluate(() => getComputedStyle(document.querySelector('.magic__levels .embers__ember')!, '::after').backgroundColor);
        expect(gold).toBe(DIVINE[scheme]);
        const traits = page.getByRole('region', { name: 'Abilities', exact: true });
        await expect(traits.getByRole('button', { name: /^Send back the restless, 2 uses a day/ })).toBeVisible();
        await expect(traits.locator('.embers--plain').first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await levels.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-E-full-sheet-embers-plain-${size.name}-${scheme}.png` });
      });
    });
  }
}
