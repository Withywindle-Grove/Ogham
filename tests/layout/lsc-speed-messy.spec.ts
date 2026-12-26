// The speeds' messy figures in the app (lsc-5; frame 91-S2s, approved 2026-12-17; ticket #1323; review of PR 1349,
// finding 4), on the shared P1-like character with 9,999 paces out of a fight and 999 in one
// (`layout.html?as=player&new=player&p1=paces999`). The new Player tab has one Movement (99-P1, 99-Q2, approved
// 2026-12-22): the speed out of a fight on the tile, the one in a fight in its pop-up. Purposes:
//   1. The tile's figure stays whole, on one line and inside its tile, at 1180, 1024 and 375, at the token's 36 px, and
//      the page has no sideways scroll. Its unit stays whole too; at 375 it goes under the figure.
//   2. The tile's pop-up says the speed in a fight, and writes 9,999 with its comma.
//   3. A phone's full sheet still has both speeds in two boxes: side by side, the same size (30 px), no figure or unit
//      on two lines, no box wider than its room.
// Named pictures go to test-results/layout-screens for sitting C, beside 91-S2s: the tile at 1180 (light and dark),
// 1024 and 375, and the full sheet's boxes at 375.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf, layoutProblems } from './checks.ts';
import { openFullSheetFromMenu } from './fullSheetMenu.ts';

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=paces999');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Movement' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** How many lines the words of `part` itself (not its children's) are drawn on, by where the browser put them. */
const linesOf = (part: Locator) =>
  part.evaluate((el) => {
    const tops = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).flatMap((n) => {
      const range = document.createRange();
      range.selectNodeContents(n);
      return [...range.getClientRects()].map((r) => Math.round(r.top));
    });
    return new Set(tops).size;
  });

const CASES = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 1024, height: 768, scheme: 'light' },
  { width: 375, height: 812, scheme: 'light' },
] as const;

for (const { width, height, scheme } of CASES) {
  test.describe(`messy speeds in the app (${width} px, ${scheme})`, () => {
    test.use({ viewport: { width, height }, colorScheme: scheme });

    // Purposes 1, 2.
    test(`9,999 paces stay whole in the Movement tile, and its pop-up has the 999 (${width} px, ${scheme})`, async ({ page }) => {
      await openPlayer(page);
      const movement = page.getByRole('region', { name: 'Movement' });
      const tile = movement.getByRole('button', { name: /^Movement 9,999 paces/ });
      const figure = tile.locator('.page-tile__figure');
      await expect(figure).toHaveText('9,999paces');
      await expect(figure).toHaveCSS('font-size', '36px');
      expect(await linesOf(figure)).toBe(1);
      expect(await linesOf(figure.locator('.page-tile__unit'))).toBe(1);
      expect(await tile.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      expect(await layoutProblems(page)).toEqual([]);
      await movement.screenshot({ path: shot(`lsc5-91-S2s-app-${width}-${scheme}`) });
      await tile.click();
      const sheet = page.getByRole('dialog', { name: 'Movement' });
      await expect(sheet).toContainText('In a fight: 999 paces.');
      // Its lines write the figure as the tile does, with the comma (PR 2201's review).
      await expect(sheet).toContainText('9,999');
      await expect(sheet).not.toContainText(/\d{4}/);
      expect(await layoutProblems(page)).toEqual([]);
    });

    if (width !== 375) return;

    // Purpose 1. Beside 9,999 the tile has no room for the unit there: "paces" broke as "pace" / "s" (#1849).
    test('the unit stays whole under 9,999 on a phone', async ({ page }) => {
      await openPlayer(page);
      const figure = page.getByRole('region', { name: 'Movement' }).locator('.page-tile__figure');
      const unit = figure.locator('.page-tile__unit');
      await expect(unit).toBeVisible();
      expect(await linesOf(unit)).toBe(1);
      expect((await unit.boundingBox())!.x).toBeCloseTo((await figure.boundingBox())!.x, 0);
    });

    // Purpose 3.
    test('999 and 9,999 paces stay whole in the full sheet’s two boxes', async ({ page }) => {
      await openPlayer(page);
      await openFullSheetFromMenu(page);
      const movement = page.locator('section[aria-label="Movement"]:visible').last();
      const boxes = movement.locator('.sheet__speed');
      const figures = movement.locator('.sheet__speed-figure');
      await expect(figures).toHaveText(['999', '9,999']);
      for (const part of await allOf(movement.locator('.sheet__speed-figure, .sheet__speed-unit'), { atLeast: 4 })) expect(await linesOf(part)).toBe(1);
      expect(await boxes.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent))).toEqual([]);
      const [fight, out] = [(await boxes.nth(0).boundingBox())!, (await boxes.nth(1).boundingBox())!];
      expect(Math.abs(fight.y - out.y)).toBeLessThan(1);
      expect(await figures.evaluateAll((els) => els.map((el) => getComputedStyle(el).fontSize))).toEqual(['30px', '30px']);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      expect(await layoutProblems(page)).toEqual([]);
      await movement.screenshot({ path: shot(`lsc5-91-S2s-full-sheet-${width}-${scheme}`) });
    });
  });
}
