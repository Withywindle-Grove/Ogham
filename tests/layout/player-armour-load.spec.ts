// pss-12 (docs/specs/player-sitting.md, piece 6; ticket #167): armour mode's load on the Player tab, as page 99 draws it
// (99-P1, Q2, approved 2026-12-22; ptb-1, ptb-25), on `layout.html?as=player&new=player&p1=armour`: the P1 character in a
// light coat, carrying a pouch of pearls, by invented armour rules in src/testing/layoutP1Character.ts. Purposes:
//   The speed is said once: "60 paces" on the Movement tile; the Load tile says "Carrying treasure", once, with
//   "Treasure 120 of 1,600" under it, and no speed.
//   The Load tile is a 44 px tap that opens the Pack tab (ptb-25, which ended the burden's levels here; the Pack tab
//   keeps them, loadSheet.spec.ts).
//   No text under 14 px, no sideways scroll, no serious accessibility problem, at 375 px and on a tablet, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const loadTile = (page: Page) => page.getByRole('button', { name: /^Load: / });

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&new=player&p1=armour');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(loadTile(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const scheme of SCHEMES) {
  test.describe(`armour mode's load tile (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of SIZES) {
      test(`the speed on Movement alone; the treasure words once, on Load (${size.name}, ${size.width} px, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        await expect(page.getByRole('button', { name: "Movement 60 paces: how it's worked out" })).toBeVisible();

        const load = loadTile(page);
        await expect(load).toHaveAccessibleName('Load: Carrying treasure, Treasure 120 of 1,600. Open the Pack');
        await expect(page.locator('.player-page').getByText('Carrying treasure', { exact: true })).toHaveCount(1);
        await expect(load).not.toContainText(/Move|paces/);
        const box = (await load.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/player-armour-load-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await noSidewaysScroll(page)).toBe(true);
        expect(await accessibilityProblems(page, '.player-page')).toEqual([]);
      });
    }

    test(`a tap on Load opens the Pack (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: SIZES[1].width, height: SIZES[1].height });
      await openPlayer(page);
      await loadTile(page).click();
      await expect(page.locator('.pack-load')).toHaveAccessibleName('Load: Carrying treasure, Treasure 120 of 1,600');
    });
  });
}
