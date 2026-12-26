// The space under the Menu bar and between the Magic tab's parts (specs/magic-tab.md, MGT6, #2141; page 104, frames
// 104-A1, A2 and Q1, approved 2026-12-24, which draw no head row: the row of tiles comes first). The world is
// layout.html's ?magic=1&embers=<kind>&magicTab=1 (as magic-tab.spec.ts). Purposes, each a plain sentence:
//   1. The row of tiles starts close under the Menu bar, 16 px at most on a tablet and 24 px on a phone.
//   2. The spells start close under the row, 32 px at most, so the list is in sight as the tab opens.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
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

      test(`1-2. the row sits close under the Menu bar and the spells close under the row (${size.name}, ${kind})`, async ({ page }) => {
        await openMagic(page, kind);
        // The Menu bar on a tablet; the top row on a phone.
        const bar = (await page.locator('.top-row:visible').first().boundingBox())!;
        const row = (await page.getByRole('group', { name: 'Magic today' }).boundingBox())!;
        const spells = (await page.locator('.prepared-spells').boundingBox())!;
        const above = Math.round(row.y - (bar.y + bar.height));
        const under = Math.round(spells.y - (row.y + row.height));
        expect(above, `the space above the row is ${above} px`).toBeLessThanOrEqual(size.width >= 900 ? 16 : 24);
        expect(under, `the space under the row is ${under} px`).toBeLessThanOrEqual(32);
        await expect(page.locator('.prepared-spell').first()).toBeInViewport({ ratio: 1 });
      });
    });
  }
}
