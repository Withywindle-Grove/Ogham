// FX2-5 (#746): the burden and its levels, as page 72 draws them (docs/design/mockups/december/72-fixes-loop-2-
// sitting-a.html, frames 72-A1, A2, A2b and P1, approved 2026-12-07), on the shared P1-like character
// (src/testing/layoutP1Character.ts, heads burdennames, burdenown and burden999), at 1180 × 820, the PC and 375, light
// and dark. On the new Player tab (99-P1, 99-Q2) the tile is "Load" and opens the Pack (ptb-25), whose own load tile
// opens the levels. Purposes, each a plain sentence:
//   1. The Load tile says the level by the homebrew pack's name, 44 px or more; a tap anywhere on it (its bar too)
//      opens the Pack.
//   2. 72-A2: from the Pack's load, the pop-up is titled "Encumbrance", names the levels with the homebrew pack's names,
//      and its "Level names" line says which pack gave them; it fits the screen.
//   3. 72-A2b: the setting's own word, "Load", titles the pop-up, with no "Level names" line.
//   4. P1's messy data: 999 coins past the level of 800 reads "Overloaded", and nothing runs past the screen.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

/** The Player tab, at its Load tile. */
async function openPlayer(page: Page, head: string, size: (typeof SIZES)[number], scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const tile = page.locator('.player-page .load-tile');
  await tile.scrollIntoViewIfNeeded();
  return tile;
}

/** The levels: a tap on the tile's bar, not its words, opens the Pack; the Pack's load opens them. */
async function openLevels(page: Page, tile: Locator, level: string) {
  // In the middle of the screen, clear of a phone's tabs at the foot.
  await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const bar = (await tile.locator('.load-bar').boundingBox())!;
  await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await expect(page.getByRole('region', { name: 'Brannoch Fenward’s pack' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^Load and movement: ${level}, .*Open the levels$`) }).click();
}

for (const size of SIZES) {
  const frame = size.name === 'phone' ? '72-P1' : '72-A1';
  for (const scheme of SCHEMES) {
    // Purposes 1, 2.
    test(`${frame}, 72-A2: the Load tile opens the Pack, and its load the levels another pack named (${size.name}, ${scheme})`, async ({ page }) => {
      const tile = await openPlayer(page, 'burdennames', size, scheme);
      await expect(tile).toHaveAccessibleName('Load: Burdened, 412 of 800, Overloaded at 600. Open the Pack');
      expect((await tile.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await tile.screenshot({ path: `test-results/layout-screens/${frame}-burden-tile-${size.name}-${scheme}.png` });
      await openLevels(page, tile, 'Burdened');
      const dialog = page.getByRole('dialog', { name: 'Encumbrance' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('region', { name: 'Encumbrance by weight' })).toBeVisible();
      await expect(dialog.getByText('from your Reed Marches homebrew pack.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-A2-burden-pop-${size.name}-${scheme}.png` });
    });

    // Purpose 3.
    test(`72-A2b: the setting's own word and names, no Level names line (${size.name}, ${scheme})`, async ({ page }) => {
      const tile = await openPlayer(page, 'burdenown', size, scheme);
      await expect(tile).toHaveAccessibleName('Load: Weighed down, 412 of 800, Staggering at 600. Open the Pack');
      await openLevels(page, tile, 'Weighed down');
      const dialog = page.getByRole('dialog', { name: 'Load' });
      await expect(dialog.getByRole('region', { name: 'Load by weight' })).toBeVisible();
      await expect(dialog.getByText('Level names')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-A2b-burden-own-${size.name}-${scheme}.png` });
    });

    // Purpose 4.
    test(`72-P1's messy data: 999 past the level of 800 reads Overloaded (${size.name}, ${scheme})`, async ({ page }) => {
      const tile = await openPlayer(page, 'burden999', size, scheme);
      await expect(tile).toHaveAccessibleName('Load: Overloaded, 999 of 1,600. Open the Pack');
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(spill).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await tile.screenshot({ path: `test-results/layout-screens/72-P1-burden-999-${size.name}-${scheme}.png` });
    });
  }
}
