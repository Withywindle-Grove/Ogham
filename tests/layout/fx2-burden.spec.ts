// FX2-5 (#746): the burden tile and its levels, as page 72 draws them (docs/design/mockups/december/72-fixes-loop-2-
// sitting-a.html, frames 72-A1, A2, A2b and P1, approved 2026-12-07), on the shared P1-like character
// (src/testing/layoutP1Character.ts, heads burdennames, burdenown and burden999), at 1180 × 820, the PC and 375, light
// and dark. Purposes, each a plain sentence:
//   1. 72-A1, P1: the burden has its own heading beside Movement's (under it on a phone, lsc-5), "Encumbrance"; a tap anywhere on the tile (its bar
//      too, not only the level's name) opens the levels; its button is 44 px or more.
//   2. 72-A2: the pop-up is titled "Encumbrance", names the levels with the homebrew pack's names, and its "Level names"
//      line says which pack gave them; it fits the screen.
//   3. 72-A2b: the setting's own word, "Load", heads the tile and titles the pop-up, with no "Level names" line.
//   4. P1's messy data: 999 coins past the level of 800 reads "Overloaded", and nothing runs past the screen.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPlayer(page: Page, head: string, size: (typeof SIZES)[number], scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const movement = page.getByRole('region', { name: 'Movement' });
  await movement.scrollIntoViewIfNeeded();
  return movement;
}

for (const size of SIZES) {
  const frame = size.name === 'phone' ? '72-P1' : '72-A1';
  for (const scheme of SCHEMES) {
    test(`${frame}, 72-A2: the burden under its own heading, the whole tile opens levels another pack named (${size.name}, ${scheme})`, async ({ page }) => {
      const movement = await openPlayer(page, 'burdennames', size, scheme);
      await expect(movement.getByRole('heading', { name: 'Encumbrance' })).toBeVisible();
      // The two headings side by side, on one line (72-A1); on a phone the burden's under Movement's, which takes the
      // whole row from lsc-5 (frame 91-P at 375).
      const [move, load] = [await movement.getByRole('heading', { name: 'Movement' }).boundingBox(), await movement.getByRole('heading', { name: 'Encumbrance' }).boundingBox()];
      if (size.name === 'phone') expect(load!.y).toBeGreaterThan(move!.y + move!.height);
      else expect(Math.abs(move!.y - load!.y)).toBeLessThanOrEqual(1);
      const tile = movement.getByRole('button', { name: 'Encumbrance: Burdened, 412 of 800 coins’ weight. Open the levels' });
      expect((await tile.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await movement.screenshot({ path: `test-results/layout-screens/${frame}-burden-tile-${size.name}-${scheme}.png` });
      // A tap on the bar, not the level's name, opens the levels: the whole tile is the button.
      const bar = (await movement.locator('.load-bar').boundingBox())!;
      await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
      const dialog = page.getByRole('dialog', { name: 'Encumbrance' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('region', { name: 'Encumbrance by weight' })).toBeVisible();
      await expect(dialog.getByText('from your Reed Marches homebrew pack.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-A2-burden-pop-${size.name}-${scheme}.png` });
    });

    test(`72-A2b: the setting's own word and names, no Level names line (${size.name}, ${scheme})`, async ({ page }) => {
      const movement = await openPlayer(page, 'burdenown', size, scheme);
      await expect(movement.getByRole('heading', { name: 'Load' })).toBeVisible();
      await movement.getByRole('button', { name: 'Load: Weighed down, 412 of 800 coins’ weight. Open the levels' }).click();
      const dialog = page.getByRole('dialog', { name: 'Load' });
      await expect(dialog.getByRole('region', { name: 'Load by weight' })).toBeVisible();
      await expect(dialog.getByText('Level names')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-A2b-burden-own-${size.name}-${scheme}.png` });
    });

    test(`72-P1's messy data: 999 past the level of 800 reads Overloaded (${size.name}, ${scheme})`, async ({ page }) => {
      const movement = await openPlayer(page, 'burden999', size, scheme);
      await expect(movement.getByRole('button', { name: 'Encumbrance: Overloaded, 999 of 1,600 coins’ weight. Open the levels' })).toBeVisible();
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(spill).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await movement.screenshot({ path: `test-results/layout-screens/72-P1-burden-999-${size.name}-${scheme}.png` });
    });
  }
}
