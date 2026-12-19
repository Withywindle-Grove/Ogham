// The GM's Player Actions (DT2, #948; frames 82-1 and 82-11 of december/82, approved 2026-12-10), in a real browser on
// the layout page (`?gmTurn=tile`, `sheet`, `ready`, `setfor`, `messy`; src/gallery/GmTurnSpecimens.tsx).
// What it checks, in plain words:
//   1. 82-1: the tile reads "Player Actions" with its button "5 of 6 ready ›" (at least 44 px tall, inside the tile,
//      filling its width; no "is choosing." line since #1133 B, G7); the button opens the sheet.
//   2. 82-11: six characters, each row inside the card; chances with their die glyphs, "no roll", "Choosing…" with
//      "Set for Orrin"; Next turn the one accent, at the sheet's right; "Everyone is ready" once all are.
//   3. Set for Orrin opens over the sheet as a card, even on a phone (a pop-up opened from inside a sheet keeps its form).
//   4. Messy data: long names, a long place and long words wrap inside the card at turn 999.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's Player Actions (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-1; #1133 B, G7): the tile and its count on a button that fills it, no "is choosing." line; its
      // button opens the sheet.
      test('82-1: "Player Actions" and "5 of 6 ready ›" filling the tile', async ({ page }) => {
        await page.goto('/layout.html?gmTurn=tile');
        const tile = page.locator('.gm-turn-actions');
        await tile.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(tile.getByText('Player Actions')).toBeVisible();
        await expect(tile.getByText('Orrin is choosing.')).toHaveCount(0);
        const button = tile.getByRole('button', { name: '5 of 6 ready' });
        const b = await box(button);
        const frame = await box(tile);
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.x + b.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        // The button takes the tile's width, less its padding.
        expect(b.width).toBeGreaterThan(frame.width * 0.8);
        await page.screenshot({ path: `test-results/layout-screens/82-1-player-actions-tile-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await button.click();
        await expect(page.getByRole('dialog', { name: /5 of 6 ready/ })).toBeVisible();
      });

      // Purpose 2 (82-11): six rows inside the card, chances and their dice, Set for, Next turn the accent at the right.
      test('82-11: six characters, chances with dice, Set for and Next turn', async ({ page }) => {
        await page.goto('/layout.html?gmTurn=sheet');
        const sheet = page.getByRole('dialog', { name: /5 of 6 ready/ });
        await sheet.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(sheet.getByText('Player Actions, turn 14')).toBeVisible();
        const rows = sheet.locator('.gm-turn-actions__row');
        await expect(rows).toHaveCount(6);
        await expect(rows.nth(0)).toContainText('1–2 on d8');
        await expect(rows.nth(0).locator('.die-glyph--d8')).toHaveCount(1);
        await expect(rows.nth(4)).toContainText('no roll');
        await expect(rows.nth(2).getByRole('button', { name: 'Set for Orrin' })).toBeVisible();
        const card = await box(sheet);
        for (let i = 0; i < 6; i++) {
          const r = await box(rows.nth(i));
          expect(r.x + r.width).toBeLessThanOrEqual(card.x + card.width + 1);
        }
        const next = sheet.getByRole('button', { name: 'Next turn' });
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        await expect(next).toHaveClass(/button-primary/);
        const n = await box(next);
        expect(n.x + n.width).toBeGreaterThan(card.x + card.width / 2);
        await page.screenshot({ path: `test-results/layout-screens/82-11-player-actions-sheet-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        await page.goto('/layout.html?gmTurn=ready');
        await expect(page.getByRole('dialog', { name: /Everyone is ready/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-11-player-actions-ready-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3: Set for over the sheet, as a card.
      test('Set for Orrin opens over the sheet as a card', async ({ page }) => {
        await page.goto('/layout.html?gmTurn=setfor');
        const pick = page.getByRole('dialog', { name: /Set for Orrin/ });
        await pick.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(pick.getByRole('button', { name: 'Set' })).toBeVisible();
        await expect(pick).not.toHaveClass(/dialog--sheet/);
        // It stands over the GM's sheet: its own buttons take the tap (nothing of the sheet covers them).
        await pick.getByRole('button', { name: 'Set' }).click({ trial: true, timeout: 2000 });
        await pick.getByRole('button', { name: 'Search' }).click({ trial: true, timeout: 2000 });
        await page.screenshot({ path: `test-results/layout-screens/82-11-player-actions-setfor-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 4: messy words wrap inside the card.
      test('messy: long names, places and words wrap inside the sheet', async ({ page }) => {
        await page.goto('/layout.html?gmTurn=messy');
        const sheet = page.getByRole('dialog', { name: /3 of 6 ready/ });
        await sheet.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(sheet.getByText('Player Actions, turn 999')).toBeVisible();
        const card = await box(sheet);
        const rows = sheet.locator('.gm-turn-actions__row');
        for (let i = 0; i < (await rows.count()); i++) {
          const r = await box(rows.nth(i));
          expect(r.x + r.width).toBeLessThanOrEqual(card.x + card.width + 1);
        }
        await page.screenshot({ path: `test-results/layout-screens/82-11-player-actions-messy-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
