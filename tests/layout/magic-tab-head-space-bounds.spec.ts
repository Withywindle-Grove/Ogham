// The Magic tab's space, its lower bounds, and an upright tablet between the phone and the wide one (specs/magic-tab.md,
// MGT6, #2141; page 104, frames 104-A1, A2 and Q1, approved 2026-12-24). Beside magic-tab-head-space.spec.ts, which
// holds the upper bounds. The world is layout.html's ?magic=1&embers=<kind>&magicTab=1. Purpose, as a plain sentence:
//   The row of tiles never touches the Menu bar (4 px or more under it) and the spells never touch the row (12 px or
//   more under it), at 1180 px, an upright tablet's 820 px and a phone's 375 px.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '820', width: 820, height: 1180 },
  { name: '375', width: 375, height: 812 },
] as const;

async function openMagic(page: Page, kind: 'arcane' | 'divine') {
  await page.goto(`/layout.html?as=player&magic=1&embers=${kind}&magicTab=1`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
}

for (const size of SIZES) {
  for (const kind of ['arcane', 'divine'] as const) {
    test.describe(`${size.name} ${kind}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test(`the row clears the Menu bar by 4 px and the spells clear the row by 12 px (${size.name}, ${kind})`, async ({ page }) => {
        await openMagic(page, kind);
        // The Menu bar on a tablet; the top row on a phone.
        const bar = (await page.locator('.top-row:visible').first().boundingBox())!;
        const row = (await page.getByRole('group', { name: 'Magic today' }).boundingBox())!;
        const spells = (await page.locator('.prepared-spells').boundingBox())!;
        const above = Math.round(row.y - (bar.y + bar.height));
        const under = Math.round(spells.y - (row.y + row.height));
        expect(above, `the space above the row is ${above} px`).toBeGreaterThanOrEqual(4);
        expect(under, `the space under the row is ${under} px`).toBeGreaterThanOrEqual(12);
      });
    });
  }
}
