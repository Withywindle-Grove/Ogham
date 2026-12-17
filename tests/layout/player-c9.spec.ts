// dec-13 C9 (docs/plans/dec-13-the-player-screen.md; ps-9, frames P1 and P2 of december/14, approved 2026-11-14): the
// light on the Player tab, on the shared P1-like character (`layout.html?as=player&p1=1`, src/testing/layoutP1Character.ts).
// Purposes:
//   The lit storm lantern sits in its own tile beside the level, above At hand (79-11, la-5; it replaces P1's place
//   inside At hand), and the screen has no "Light" heading.
//   Its line reads "Lit, 4 turns left. 3 refills left"; its name (it opens the lantern's sheet), its ring (the tap,
//   "Put out"; lt-1) and Refill are 44 px targets (no Keep lit, #1132)
//   at least, and the light's block stays inside its tile's width at 375 px (no sideways scroll).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'At hand' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  test(`the lit light sits in its own tile with no Light heading (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page);
    const atHand = page.locator('.player-tiles__light');
    const light = atHand.locator('.light-block--at-hand');
    await expect(light).toBeVisible();
    await expect(light.getByText('Lit, 4 turns left. 3 refills left')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Light', exact: true })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'At hand' }).locator('.light-block--at-hand')).toHaveCount(0);

    // Above At hand (79-11): the tile's foot is over At hand's top.
    const tile = (await atHand.boundingBox())!;
    const rest = (await page.getByRole('region', { name: 'At hand' }).boundingBox())!;
    expect(rest.y).toBeGreaterThanOrEqual(tile.y + tile.height - 0.5);

    // 44 px targets (t44-1): the name, the ring, Refill; no Keep lit (#1132).
    await expect(light.getByRole('switch')).toHaveCount(0);
    const name = light.getByRole('button', { name: 'Storm lantern', exact: true });
    expect((await name.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    for (const target of [light.getByRole('button', { name: 'Put out Storm lantern' }), light.getByRole('button', { name: 'Refill' })]) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }

    // Inside its tile's width, and no sideways scroll on the page.
    const [outer, inner] = await Promise.all([atHand.boundingBox(), light.boundingBox()]);
    expect((inner?.x ?? 0) + (inner?.width ?? 0)).toBeLessThanOrEqual((outer?.x ?? 0) + (outer?.width ?? 0) + 0.5);
    const scrolls = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(scrolls).toBe(false);
  });
}
