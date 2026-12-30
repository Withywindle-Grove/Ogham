// An item's spell-like power, pinned (loop 9a, RC-10 #988; spec magic-tab-read-and-cast, Further Notes B2; frame 84-I1,
// approved 2026-12-10), as a row of the new Player tab's Pinned part (page 99, 99-P2; `?new=player`). The world is
// layout.html's ?magic=1&embers=divine&magicTab=1&turning=1&itemPower=1: Wren, a Lantern Warden, with Glimmer and Turn the
// undead pinned, carries the Thornhilt blade, whose power casts Unmake fear once a day, pinned after them. With
// itemPower=long the row's title is 72 letters. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The pinned power stands after Turn the undead: its title "<item>: <power>", the line "Back each day", its use as
//      one plain ember between the words and the button (lsc-6; heard "1 of 1 left today" in the title, not seen), and Use
//      at the right, a 44 px target inside the row. "Casts Unmake fear" stands in the pop-up that the row opens.
//   2. A 72-letter title stays inside its row, clear of the ember and of Use, and whole in the pop-up; nothing spills
//      sideways, and the layout and accessibility checks find nothing.
// Each run saves the row's picture (`layout-screens/84-I1-item-power-at-hand-<size>-<scheme>.png`).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

const POWER = 'Thornhilt blade: Bolster courage';
const LONG = 'Thornhilt blade of the drowned abbey: Bolster the courage of the fearful';

async function open(page: Page, scheme: 'light' | 'dark', itemPower: '1' | 'long' = '1') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&new=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=${itemPower}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await expect(page.getByRole('region', { name: 'Pinned' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const pinned = (page: Page, name: string) => page.getByRole('region', { name: 'Pinned' }).locator('.hand-row').filter({ hasText: name });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`1-2. the pinned power after Turn the undead, with its line, its ember and Use, its note in the pop-up (${size.name}, ${scheme})`, async ({ page }) => {
        await open(page, scheme);
        const row = pinned(page, POWER);
        await expect(row).toHaveCount(1);
        // The count is a plain ember beside the button; its words are heard only (lsc-6).
        await expect(row.locator('.hand-row__line')).toHaveText('Back each day');
        await expect(row.locator('.embers--plain .embers__ember')).toHaveCount(1);
        await expect(row.locator('.hand-row__line .embers')).toHaveCount(0);
        await expect(row.locator('.hand-row__name .visually-hidden')).toHaveText(', 1 of 1 left today');
        const turning = (await pinned(page, 'Send back the restless').boundingBox())!;
        const b = (await row.boundingBox())!;
        expect(turning.y + turning.height, 'Turn the undead comes first').toBeLessThanOrEqual(b.y + 0.5);
        const use = (await row.getByRole('button', { name: `Use ${POWER}` }).boundingBox())!;
        expect(Math.round(use.height), 'Use is 44 px tall').toBeGreaterThanOrEqual(44);
        expect(Math.round(use.width), 'Use is 44 px wide').toBeGreaterThanOrEqual(44);
        expect(use.x + use.width, 'Use stays inside the row').toBeLessThanOrEqual(b.x + b.width + 0.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await row.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/84-I1-item-power-at-hand-${size.name}-${scheme}.png`, fullPage: true });
        await row.locator('.hand-row__open').click();
        await expect(page.getByRole('dialog', { name: POWER }).getByText('Casts Unmake fear', { exact: true })).toBeVisible();
      });

      test(`2. a 72-letter title stays inside its row and its pop-up (${size.name}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, 'long');
        const row = pinned(page, LONG);
        await expect(row).toHaveCount(1);
        const b = (await row.boundingBox())!;
        const name = (await row.locator('.hand-row__name').boundingBox())!;
        const ember = (await row.locator('.embers__ember').boundingBox())!;
        const use = (await row.getByRole('button', { name: `Use ${LONG}` }).boundingBox())!;
        expect(name.x + name.width, 'the title ends before the ember').toBeLessThanOrEqual(ember.x + 0.5);
        expect(ember.x + ember.width, 'the ember ends before Use').toBeLessThanOrEqual(use.x + 0.5);
        expect(use.x + use.width, 'Use stays inside the row').toBeLessThanOrEqual(b.x + b.width + 0.5);
        expect(name.y, 'the title starts inside the row').toBeGreaterThanOrEqual(b.y);
        expect(name.y + name.height, 'the title ends inside the row').toBeLessThanOrEqual(b.y + b.height + 0.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/item-power-at-hand-long-${size.name}-${scheme}.png`, fullPage: true });
        await row.locator('.hand-row__open').click();
        await expect(page.getByRole('dialog', { name: LONG }).getByRole('heading', { name: LONG })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/item-power-popup-long-${size.name}-${scheme}.png` });
      });
    });
  }
}
