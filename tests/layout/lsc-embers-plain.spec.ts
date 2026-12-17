// The plain ember, the one mark for uses (LSC-6 #1324; spec light-speed-charge, "The embers as the uses mark"; lsc-6;
// frames 91-E1 and 91-E2 colour A of december/91, approved 2026-12-17). Two layout.html worlds: `p1=1` (Brannoch, his
// Steady flame with one use a day) and `itemPower=1` (Wren's pinned Thornhilt blade power, once a day). At 1180 and
// 375 px, light and dark. Purposes, each a plain sentence:
//   1. A trait's uses show as plain embers beside its name, in the `--ember-plain` core (verdigris), on the name's line;
//      the words "1 of 1 left, back each day" leave the row and are heard in the row's name.
//   2. A pinned item power's line shows its note and a plain ember, its count heard only.
//   3. Nothing spills sideways, and the layout and accessibility checks find nothing.
//   4. The full sheet's Magic section draws its spells a day as embers in the caster's colour, gold for a divine one
//      (lsc-6; Francis, 2026-12-17), and no trait chip keeps a pip.
// Each run saves the pictures beside 91-E1 and 91-E2 (`layout-screens/91-E1-embers-plain-<size>-<scheme>.png`,
// `layout-screens/91-E2-embers-plain-item-<size>-<scheme>.png`) and the full sheet's
// (`layout-screens/91-E-full-sheet-embers-plain-<size>-<scheme>.png`; no frame draws it).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';
import { openTab } from './playerTabs.ts';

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

/** The colour of the first plain ember's core (its `::after`) inside `scope`. */
const coreColour = (page: Page, scope: string) =>
  page.evaluate((sel) => {
    const ember = document.querySelector(`${sel} .embers--plain .embers__ember`);
    return ember ? getComputedStyle(ember, '::after').backgroundColor : null;
  }, scope);

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1, 3. a trait's use is a plain ember beside its name, the words heard (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        await page.goto('/layout.html?as=player&p1=1');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await openTab(page, 'Player');
        const list = page.getByRole('region', { name: 'Abilities and traits' }).first();
        const row = list.getByRole('button', { name: 'Steady flame, 1 of 1 left, back each day' });
        await expect(row).toBeVisible();
        await expect(row.locator('.list-row__sub')).toHaveCount(0);
        const embers = row.locator('.list-row__title .embers--plain');
        await expect(embers.locator('.embers__ember')).toHaveCount(1);
        expect(await coreColour(page, '.list-row__title')).toBe(CORE[scheme]);
        // On the name's line: the ember's middle within the name's own height.
        const name = (await row.locator('.list-row__title').boundingBox())!;
        const ember = (await embers.boundingBox())!;
        expect(ember.y, 'the ember sits on the name’s line').toBeGreaterThanOrEqual(name.y - 0.5);
        expect(ember.y + ember.height, 'the ember sits on the name’s line').toBeLessThanOrEqual(name.y + name.height + 0.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-E1-embers-plain-${size.name}-${scheme}.png` });
      });

      test(`2, 3. a pinned item power's name carries a plain ember, its line the note (${size.name}, ${scheme})`, async ({ page }) => {
        await dark(page, scheme);
        await page.goto('/layout.html?as=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.evaluate(() => document.fonts.ready);
        await openTab(page, 'Player');
        const block = page.getByRole('list', { name: 'Pinned item powers' });
        const line = block.locator('.pack__sub');
        await expect(line).toHaveText('Casts Unmake fear, 1 of 1 left today');
        await expect(line.locator('.embers')).toHaveCount(0);
        // Francis 17 Dec: the ember sits beside the name, even if it wraps.
        const name = block.locator('.pack__name');
        const ember = name.locator('.embers--plain');
        await expect(ember.locator('.embers__ember')).toHaveCount(1);
        const [n, e] = [(await name.boundingBox())!, (await ember.boundingBox())!];
        expect(e.y + e.height).toBeLessThanOrEqual(n.y + n.height + 0.5);
        // The words are the screen reader's: drawn one pixel square, off the reading eye.
        const said = (await line.locator('.visually-hidden').boundingBox())!;
        expect(said.width).toBeLessThanOrEqual(1);
        expect(await coreColour(page, '.pack__name')).toBe(CORE[scheme]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await block.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-E2-embers-plain-item-${size.name}-${scheme}.png` });
      });

      // The full sheet's own page opens from the menu on a phone only (a landscape tablet has no such row); one code
      // draws it on both.
      test(`4, 3. the full sheet's spells a day take the caster's colour, and no chip keeps a pip (${size.name}, ${scheme})`, async ({ page }) => {
        test.skip(size.name !== '375', 'the full sheet’s own page opens from the menu on a phone');
        await dark(page, scheme);
        await page.goto('/layout.html?as=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.evaluate(() => document.fonts.ready);
        await openFullSheetFromMenu(page);
        const levels = page.getByRole('list', { name: 'Spells a day' });
        await expect(levels).toBeVisible();
        // Wren is a divine caster: gold embers, never the plain green (Francis, 2026-12-17).
        await expect(levels.locator('.embers--divine .embers__ember').first()).toBeVisible();
        await expect(levels.locator('.embers--plain')).toHaveCount(0);
        await expect(levels.locator('.use-pips')).toHaveCount(0);
        const gold = await page.evaluate(() => getComputedStyle(document.querySelector('.magic__levels .embers__ember')!, '::after').backgroundColor);
        expect(gold).toBe(DIVINE[scheme]);
        await expect(page.locator('.chip--trait .use-pips')).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await levels.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/91-E-full-sheet-embers-plain-${size.name}-${scheme}.png` });
      });
    });
  }
}
