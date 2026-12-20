// The Magic tab's head space, both bounds and between the phone and the tablet (delta review 1 of PR 1009, nit 4; frames
// 84-Q1 to 84-Q4 approved 2026-12-13). Beside magic-tab-head-space.spec.ts, whose upper bound stays as it is; a new file
// because a committed test on a fix- branch takes only `.fails` additions (bq-6). The world is layout.html's
// ?magic=1&embers=<kind>&magicTab=1 (as magic-tab.spec.ts). Purpose, as a plain sentence:
//   The head row never touches the Menu bar (4 px or more above it, 16 at most) and the bento starts about 16 px under
//   the head, at the tablet's 1180 px, the phone's 375 px and an upright tablet's 820 px between them.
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

      test(`the head sits 4 to 16 px under the Menu bar and the bento about 16 px under it (${size.name}, ${kind})`, async ({ page }) => {
        await openMagic(page, kind);
        // The Menu bar on a tablet; the top row on a phone.
        const bar = (await page.locator('.top-row:visible').first().boundingBox())!;
        const head = (await page.locator('.magic-head').boundingBox())!;
        const bento = (await page.getByRole('group', { name: 'Magic today' }).boundingBox())!;
        const above = Math.round(head.y - (bar.y + bar.height));
        const under = Math.round(bento.y - (head.y + head.height));
        expect(above, `the space above the head is ${above} px`).toBeGreaterThanOrEqual(4);
        expect(above, `the space above the head is ${above} px`).toBeLessThanOrEqual(16);
        expect(under, `the space under the head is ${under} px`).toBeGreaterThanOrEqual(12);
        expect(under, `the space under the head is ${under} px`).toBeLessThanOrEqual(20);
      });
    });
  }
}
