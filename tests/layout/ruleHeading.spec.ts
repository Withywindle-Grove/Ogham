// The rule lines in the headings' rows (plan dec-13 C5; sv-3, pf-20, rl-1; on the new Player tab page 99, 99-P1 and
// 99-Q2, approved 2026-12-22), in a real browser, on the shared P1-like character (layout.html ?new=player&p1=1:
// Brannoch Fenward on the invented fixture pack, a rules set above it carrying `rolls`).
// Purposes:
//   On a landscape tablet (1180) and a phone (375) the Saves heading's row carries "d20, the number or higher" beside
//   the heading, on the same line, and the Scores heading's row "d20, your score or lower"; nothing in either is cut or
//   runs past its section or the screen, and the tiles stand under it.
//   Each line is drawn once (not again under the tiles).
//   The shared character's screen shows the lit storm lantern in the light's tile (79-11, la-5), its turns left inside
//   the ring and its refills in its own pop-up, from its name (lsc-1, lsc-3, lsc-4; 91-PP, 91-R5).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

async function openP1(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('heading', { name: 'Saves' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
]) {
  test(`the Saves and Scores headings carry their rule lines (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await openP1(page);
    for (const [name, words] of [
      ['Saves', 'd20, the number or higher'],
      ['Scores', 'd20, your score or lower'],
    ] as const) {
      const section = page.getByRole('region', { name, exact: true });
      const line = section.locator('.page-figures__line');
      await expect(line).toHaveText(words);
      const [h, l, s, tile] = (await Promise.all([section.getByRole('heading', { name, exact: true }), line, section, section.locator('.stat-tile').first()].map((part) => part.boundingBox()))) as { x: number; y: number; width: number; height: number }[];
      // Inside its section and the screen, whole.
      expect(l!.x).toBeGreaterThanOrEqual(s!.x - 0.5);
      expect(l!.x + l!.width).toBeLessThanOrEqual(Math.min(s!.x + s!.width, size.width) + 0.5);
      expect(await line.evaluate((el) => el.scrollWidth <= Math.max(el.clientWidth, Math.ceil(el.getBoundingClientRect().width)))).toBe(true);
      // Beside the heading, on the same line, over the tiles.
      expect(l!.x).toBeGreaterThanOrEqual(h!.x + h!.width);
      expect(Math.abs(l!.y + l!.height / 2 - (h!.y + h!.height / 2))).toBeLessThanOrEqual(8);
      expect(tile!.y).toBeGreaterThanOrEqual(l!.y + l!.height);
      // Drawn once.
      await expect(page.getByText(words)).toHaveCount(1);
    }
  });
}

test("the shared character's lantern: its ring shows the turns left, and its refills are in its pop-up (375 px)", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openP1(page);
  // The lit lantern sits in its own tile with no Light heading (79-11, la-5), as the light tile (lsc-1; 91-PP): "4"
  // over "turns" inside the ring, no refills line and no Refill on the tile (lsc-4).
  const light = page.locator('.player-tiles__light .light-block--at-hand');
  await expect(light.getByRole('button', { name: 'Put out Storm lantern' })).toBeVisible();
  await expect(light.locator('.light-ring__figure')).toHaveText('4');
  await expect(light.getByText(/refills left/)).toHaveCount(0);
  await expect(light.getByRole('button', { name: /^Refill/ })).toHaveCount(0);
  // The lantern's own pop-up, from its name, holds Refill with its count (lsc-3; 91-R5).
  await light.getByRole('button', { name: 'Storm lantern', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Refill (3 left)' })).toBeVisible();
});
