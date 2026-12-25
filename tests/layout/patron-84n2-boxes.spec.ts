// The GM's words boxes on the patron pop-up grow with their words in every browser (review of PR 1320, nit 4; page 84,
// frame 84-N2, approved 2026-12-10; MP-6 ruling of 19 Dec 2026: "boxes that grow with their words"). `field-sizing:
// content` does it where the browser has it; elsewhere (WebKit before it) the app sets the box's height from its words.
// The world is layout.html's ?as=gm&magic=1&embers=divine&magicTab=1&patron=displeased: the GM opens Wren's patron
// in disfavour, then its standing (#2136), with a long line to atone. At 375 and 1180 px, light. Purposes, each a plain sentence:
//   1. To atone shows its whole long line: the box is as tall as its words (nothing scrolls inside it), and taller than
//      two lines' start.
//   2. The box has no resize grip (the frame draws none).
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';

const NAME = 'The Lantern Saint of the Drowned Abbey Bells';

for (const size of [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test(`1-2. To atone grows with its long line and has no grip (${size.name})`, async ({ page }) => {
      await page.goto('/layout.html?as=gm&magic=1&embers=divine&magicTab=1&patron=displeased');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await page.evaluate(() => document.fonts.ready);
      await openTab(page, 'Players');
      await page.getByRole('button', { name: /^Open Wren.*magic$/ }).click();
      await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Serves/ }).click();
      await page.getByRole('dialog', { name: NAME }).getByRole('button', { name: 'Disfavoured' }).click();
      const card = page.getByRole('dialog', { name: 'Disfavoured' });
      await expect(card).toBeVisible();
      const atone = card.getByLabel('To atone (optional)');
      await expect(atone).toBeVisible();
      const { scroll, client, line, resize } = await atone.evaluate((el) => {
        const s = getComputedStyle(el);
        return { scroll: el.scrollHeight, client: el.clientHeight, line: parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.4, resize: s.resize };
      });
      expect(scroll, 'nothing scrolls inside the box').toBeLessThanOrEqual(client + 1);
      if (size.name === '375') expect(client, 'the long line wraps past two lines').toBeGreaterThan(2 * line);
      expect(resize, 'no resize grip').toBe('none');
    });
  });
}
