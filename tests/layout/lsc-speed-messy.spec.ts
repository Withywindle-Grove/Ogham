// The speed tile's messy figures in the app (lsc-5; frame 91-S2s, approved 2026-12-17; ticket #1323; review of PR 1349,
// finding 4), on the shared P1-like character with 9,999 paces out of a fight and 999 in one
// (`layout.html?as=player&p1=paces999`). Purposes:
//   1. Both figures stay whole: no figure or unit breaks over two lines, and no box is wider than its room, at 1180,
//      1024 and 375 (the app's own type, not the gallery's).
//   2. The two figures stay the same size, side by side, and the page has no sideways scroll.
//   3. That size is a type token: 30 px at 1180 and 375; at 1024, where a box has about 78 px of room, both step down
//      to 24 px (`--text-24`; delta review of PR 1349, Important 3 and nit 4).
// Named pictures go to test-results/layout-screens for sitting C, beside 91-S2s: the app at 1180 (light and dark),
// 1024 and 375.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=paces999');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Movement' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const CASES = [
  { width: 1180, height: 820, scheme: 'light', size: '30px' },
  { width: 1180, height: 820, scheme: 'dark', size: '30px' },
  { width: 1024, height: 768, scheme: 'light', size: '24px' },
  { width: 375, height: 812, scheme: 'light', size: '30px' },
] as const;

for (const { width, height, scheme, size } of CASES) {
  test.describe(`messy speeds in the app (${width} px, ${scheme})`, () => {
    test.use({ colorScheme: scheme });

    test(`999 and 9,999 paces stay whole in their boxes (${width} px, ${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openPlayer(page);
      const movement = page.getByRole('region', { name: 'Movement' });
      const boxes = movement.locator('.sheet__speed');
      await expect(movement.locator('.sheet__speed-figure')).toHaveText(['999', '9,999']);

      // Purpose 1: no figure or unit on two lines, and nothing wider than its box.
      const broken = await movement
        .locator('.sheet__speed-figure, .sheet__speed-unit')
        .evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight === 'normal' ? getComputedStyle(el).fontSize : getComputedStyle(el).lineHeight) * 1.5).map((el) => el.textContent));
      expect(broken).toEqual([]);
      const overflowing = await boxes.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
      expect(overflowing).toEqual([]);

      // Purpose 2: side by side, the same size, no sideways scroll.
      const [fight, out] = [await boxes.nth(0).boundingBox(), await boxes.nth(1).boundingBox()];
      expect(Math.abs((fight?.y ?? 0) - (out?.y ?? 1))).toBeLessThan(1);
      const sizes = await movement.locator('.sheet__speed-figure').evaluateAll((els) => els.map((el) => getComputedStyle(el).fontSize));
      expect(new Set(sizes).size).toBe(1);
      // Purpose 3: the size is the token this width asks for.
      expect(sizes[0]).toBe(size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      expect(await layoutProblems(page)).toEqual([]);

      await movement.screenshot({ path: shot(`lsc5-91-S2s-app-${width}-${scheme}`) });
    });
  });
}
