// Make an item (MG-2, #1032; spec pack-tab-make-give-reveal, The screens: the make sheet; page 85, frame 85-D1,
// approved 2026-12-10, redrawn and approved 17 Dec 2026), on Wren's Pack with ?lr7=1 (a worn backpack, a belt pouch, a
// quiver) and ?lr9=1 (the Equipment lists). In a real browser at 1180 × 820 and 375 px, light and dark. Purposes, in
// plain words:
//   1. 85-D1: the make sheet from the tab's foot: Name, Type as a group with icons, the weight with "or small", How
//      many, Value, What it is, Copy from, and the foot with the place and Add (#1825: a player's thing counts at once): no
//      sideways scrolling, every target at least 44 px, no serious accessibility problem; no ⓘ at its head.
//   2. A weapon's Damage, armour's Armour class and a container's room each show beside the weight's row and break
//      nothing.
//   3. A 45-letter name, a weight of 999 and 999 of it break nothing at either width.
//   4. Copy from an item in the lists opens the lists over the make sheet; a pick fills the form.
// Each run saves a picture of the frame into layout-screens, for the side-by-side with the mockup.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openMake(page: Page) {
  // ?coin=1: the setting names coins, so Value shows (it is left out where none are named).
  await page.goto('/layout.html?as=player&lr7=1&lr9=1&coin=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: 'Make an item' }).click();
  await expect(page.getByRole('dialog', { name: 'Make an item' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

/** Every button in the open pop-up is a 44 px target. */
async function smallTargets(page: Page, dialog: string): Promise<string[]> {
  const buttons = page.getByRole('dialog', { name: dialog }).getByRole('button');
  const small: string[] = [];
  for (const button of await allOf(buttons, { atLeast: 1 })) {
    const box = await button.boundingBox();
    if (box && (box.height < 44 || box.width < 44)) small.push(`${(await button.getAttribute('aria-label')) ?? (await button.innerText())}: ${box.width}×${box.height}`);
  }
  return small;
}

async function clean(page: Page, dialog: string) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await noSidewaysScroll(page)).toBe(true);
  expect(await smallTargets(page, dialog)).toEqual([]);
}

for (const scheme of SCHEMES) {
  test.describe(`Make an item (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`85-D1: the make sheet (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openMake(page);
        const sheet = page.getByRole('dialog', { name: 'Make an item' });
        await sheet.getByLabel('Name').fill('Bone whistle');
        await sheet.getByLabel('Value (optional)').fill('2 herons');
        await sheet.getByLabel('What it is').fill('Carved from a heron’s wing bone. Heard a mile off across the fen.');
        await expect(sheet.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
        await expect(sheet.getByRole('button', { name: /Your GM sees it first/ })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/85-D1-make-item-${size.width}-${scheme}.png` });
        await clean(page, 'Make an item');
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      test(`each type's own field breaks nothing (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openMake(page);
        const sheet = page.getByRole('dialog', { name: 'Make an item' });
        for (const [type, field] of [
          ['Weapon', 'Damage'],
          ['Armour', 'Armour class'],
          ['Container', 'Holds, in coins'],
        ] as const) {
          await sheet.getByRole('button', { name: type, exact: true }).click();
          // Exact: the stepper's Lower and Raise buttons carry the field's name too.
          await expect(sheet.getByLabel(field, { exact: true })).toBeVisible();
          await clean(page, 'Make an item');
        }
        await page.screenshot({ path: `test-results/layout-screens/85-D1-make-item-container-${size.width}-${scheme}.png` });
      });

      test(`a 45-letter name, 999 and 999 of it break nothing (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openMake(page);
        const sheet = page.getByRole('dialog', { name: 'Make an item' });
        await sheet.getByLabel('Name').fill('Long hooded lantern of the drowned ferrymen');
        await sheet.getByLabel('Weight in coins', { exact: true }).fill('999');
        await sheet.getByLabel('How many', { exact: true }).fill('999');
        await sheet.getByRole('button', { name: 'Weapon', exact: true }).click();
        await sheet.getByLabel('Damage').fill('2d6 and the river takes them');
        await page.screenshot({ path: `test-results/layout-screens/mg2-make-item-messy-${size.width}-${scheme}.png` });
        await clean(page, 'Make an item');
      });

      test(`Copy from an item in the lists fills the form (${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openMake(page);
        const sheet = page.getByRole('dialog', { name: 'Make an item' });
        await sheet.getByRole('button', { name: 'Copy from an item in the lists' }).click();
        const lists = page.getByRole('dialog', { name: 'Copy from an item in the lists' });
        await expect(lists).toBeVisible();
        await clean(page, 'Copy from an item in the lists');
        const first = lists.getByRole('button', { name: /^Copy / }).first();
        const named = (await first.getAttribute('aria-label'))!.replace(/^Copy /, '');
        await first.click();
        await expect(lists).toBeHidden();
        await expect(sheet.getByLabel('Name')).toHaveValue(named);
        await clean(page, 'Make an item');
      });
    }
  });
}
