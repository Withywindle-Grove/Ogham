// The GM's turn tile (DT1, #946; frames 82-1 and 82-12 of december/82, approved 2026-12-10), in a real browser on the
// layout page (`?turnTile=plain`, `familiar`, `nospeed`, `messy`; src/gallery/TurnTileSpecimens.tsx). What it checks,
// in plain words:
//   1. 82-1: the tile beside the encounter check reads "Dungeon, turn 14" (words rule 11's comma) over "100 ft a turn", with the Familiar
//      ground switch under it, off; its row is a 44 px target across the tile; a tap turns it on and the figure reads
//      "200 ft a turn".
//   2. No member with a speed: the tile says what is missing, and the switch stays.
//   3. 82-12 and messy data: 999 ft and 0 ft as they are, a long mode name and a rate in long words wrap inside the
//      tile; no tile runs past another.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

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
    test.describe(`the GM's turn tile (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-1): the turn, its distance and the switch.
      test('82-1: the turn, "100 ft a turn" and Familiar ground', async ({ page }) => {
        await page.goto('/layout.html?turnTile=plain');
        const tile = page.locator('.gm-turn');
        await tile.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await expect(tile.locator('.tile__label')).toHaveText('Dungeon, turn 14');
        await expect(tile.locator('.tile__figure')).toHaveText('100 ft a turn');
        const toggle = tile.getByRole('switch', { name: 'Familiar ground' });
        await expect(toggle).toHaveAttribute('aria-checked', 'false');
        const row = await box(toggle);
        const frame = await box(tile);
        expect(row.height).toBeGreaterThanOrEqual(44);
        expect(row.x + row.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
        await page.screenshot({ path: `test-results/layout-screens/82-1-turn-tile-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await toggle.click();
        await expect(tile.locator('.tile__figure')).toHaveText('200 ft a turn');
        await expect(toggle).toHaveAttribute('aria-checked', 'true');
        await page.screenshot({ path: `test-results/layout-screens/82-1-turn-tile-familiar-${size.name}-${scheme}.png` });
      });

      // Purpose 2: no speed to count.
      test('no member with a speed: what is missing', async ({ page }) => {
        await page.goto('/layout.html?turnTile=nospeed');
        const tile = page.locator('.gm-turn');
        await tile.waitFor();
        await expect(tile.locator('.tile__figure')).toHaveCount(0);
        await expect(tile.getByText('No speed for anyone in the group. Set a speed on a character.')).toBeVisible();
        await expect(tile.getByRole('switch', { name: 'Familiar ground' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/turn-tile-nospeed-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3 (82-12): 999 ft, 0 ft and long words.
      test('82-12: 999 ft, 0 ft, a long name and long words wrap inside their tiles', async ({ page }) => {
        await page.goto('/layout.html?turnTile=messy');
        const tiles = page.locator('.gm-turn');
        await expect(tiles).toHaveCount(4);
        await page.evaluate(() => document.fonts.ready);
        await expect(tiles.nth(0).locator('.tile__figure')).toHaveText('999 ft a turn');
        await expect(tiles.nth(1).locator('.tile__figure')).toHaveText('0 ft a turn');
        await expect(tiles.nth(3).getByRole('switch')).toHaveCount(0);
        for (const t of await tiles.all()) {
          const frame = await box(t);
          for (const part of await allOf(t.locator('.tile__label, .tile__figure, .tile__line, .switch'), { atLeast: 1 })) {
            const at = await box(part);
            expect(at.x + at.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
          }
        }
        await page.screenshot({ path: `test-results/layout-screens/82-12-turn-tile-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
