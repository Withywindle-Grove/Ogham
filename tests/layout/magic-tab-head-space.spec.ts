// The Magic tab's head and phone values, as the approved frames draw them (loop 9a, review fixes B on PR 1009, Important
// 2 and 3; frames 84-Q1 to 84-Q4 approved 2026-12-13, 84-P1 approved 2026-12-10). The world is layout.html's
// ?magic=1&embers=<kind>&magicTab=1 (as magic-tab.spec.ts). Purposes, each a plain sentence:
//   1. The head row sits close under the Menu bar (about 8 px, at most 16) and the bento starts about 16 px under the
//      head, so the bento starts where the frame draws it, on a tablet and on a phone.
//   2. On a phone (under 600 px) the half-width tiles' values are 20 px, as 84-P1 and 84-Q4 draw them.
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

      test.fails(`1. the head sits close under the Menu bar and the bento starts about 16 px under it (${size.name}, ${kind})`, async ({ page }) => {
        await openMagic(page, kind);
        // The Menu bar on a tablet; the top row on a phone.
        const bar = (await page.locator('.top-row:visible').first().boundingBox())!;
        const head = (await page.locator('.magic-head').boundingBox())!;
        const bento = (await page.getByRole('group', { name: 'Magic today' }).boundingBox())!;
        const above = Math.round(head.y - (bar.y + bar.height));
        const under = Math.round(bento.y - (head.y + head.height));
        expect(above, `the space above the head is ${above} px`).toBeLessThanOrEqual(16);
        expect(under, `the space under the head is ${under} px`).toBeGreaterThanOrEqual(12);
        expect(under, `the space under the head is ${under} px`).toBeLessThanOrEqual(20);
      });
    });
  }
}

for (const kind of ['arcane', 'divine'] as const) {
  test.describe(`375 ${kind} values`, () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test.fails(`2. the half-width tiles' values are 20 px on a phone (${kind})`, async ({ page }) => {
      await openMagic(page, kind);
      const figures = await page.getByRole('group', { name: 'Magic today' }).locator('.tile:not(.tile--phone-full) .tile__figure').all();
      expect(figures.length, 'the bento has half-width tiles with values').toBeGreaterThan(0);
      for (const figure of figures) {
        expect(await figure.evaluate((el) => getComputedStyle(el).fontSize), `"${await figure.textContent()}" is 20 px`).toBe('20px');
      }
    });
  });
}
