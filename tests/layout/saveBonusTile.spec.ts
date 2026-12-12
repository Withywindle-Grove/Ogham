// The guards for the one exception under 14 px (pp-24; row 4 of docs/plans/dec-15-save-bonus.md; frames 42-29 and
// 42-28's third picture of december/42, approved 2026-11-25), in WebKit and in Chromium: this is the one spec file
// Chromium runs (ruling 5; playwright.config.ts). On the shared P1-like character with the widest figures
// (layout.html?as=player&p1=saves20: Barrow 15 with "20 vs venom", Mire 11 with "1 vs venom"). Purposes, in plain words:
//   1. "20 vs venom" is one line, or breaks "20 vs" / "venom", and nothing else, the number never alone on a line: at
//      1,024 px (the narrowest tablet tile, 85 px inside the Saves tile since no tab column takes room, mpd-1; 80 px on
//      page 42), 1,180 px (102 px) and on a phone (59 px, five
//      across: the labels fit, "Drown" for Drowning, so the line is seen not to drop the row).
//   2. The at-times line is 12 px, and with Larger text it grows with everything else (15 px), inside its tile.
//   3. Nothing on the page is under 14 px but the at-times line, which is never under 12 (layoutProblems lets that one
//      selector through by name), and nothing runs past the screen; light and dark.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { drawnLines, openP1 } from './atTimesLines.ts';

const SIZES = [
  // On a tablet the save boxes sit inside the Saves tile (la-11, 79-11; #901), 12 px in from each side: about 4 px
  // narrower each than in the bare section.
  { width: 1024, height: 768, tile: [82, 88] },
  { width: 1180, height: 820, tile: [99, 105] },
  { width: 375, height: 812, tile: [55, 63] },
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`"20 vs venom" on one line or broken after "vs", the number never alone (${size.width} px, ${scheme})`, async ({ page }) => {
      await openP1(page, 'saves20', size.width, size.height, scheme);
      const barrow = page.getByRole('button', { name: 'Barrow 15, 20 against venom: where it comes from' });
      const width = (await barrow.boundingBox())!.width;
      expect(width).toBeGreaterThanOrEqual(size.tile[0]);
      expect(width).toBeLessThanOrEqual(size.tile[1]);
      const lines = await drawnLines(barrow.locator('.stat-tile__at-line'));
      expect([['20 vs venom'], ['20 vs', 'venom']]).toContainEqual(lines);
      // The other end of the die: "1 vs venom" keeps its number with "vs" too.
      const mire = await drawnLines(page.getByRole('button', { name: /^Mire 11, 1 against venom/ }).locator('.stat-tile__at-line'));
      expect([['1 vs venom'], ['1 vs', 'venom']]).toContainEqual(mire);
      // 12 px, the one exception; the figure keeps its own size.
      expect(await barrow.locator('.stat-tile__at-times').evaluate((el) => getComputedStyle(el).fontSize)).toBe('12px');
      // Five across, one height.
      const tiles = await page.locator('.save-tiles .stat-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      expect(tiles).toHaveLength(5);
      for (const t of tiles) {
        expect(Math.abs(t.top - tiles[0]!.top)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(t.height - tiles[0]!.height)).toBeLessThanOrEqual(0.5);
      }
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}

test('with Larger text the at-times line is 15 px and stays inside its tile, nothing under 14 but the line', async ({ page }) => {
  await openP1(page, 'saves20', 1180, 820, 'light');
  await page.evaluate(() => document.documentElement.style.setProperty('--text-scale', '1.25'));
  const barrow = page.getByRole('button', { name: /^Barrow 15, 20 against venom/ });
  await expect.poll(() => barrow.locator('.stat-tile__at-times').evaluate((el) => getComputedStyle(el).fontSize)).toBe('15px');
  const lines = await drawnLines(barrow.locator('.stat-tile__at-line'));
  expect([['20 vs venom'], ['20 vs', 'venom']]).toContainEqual(lines);
  const inside = await barrow.locator('.stat-tile__at-times').evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= el.closest('.stat-tile')!.getBoundingClientRect().right);
  expect(inside).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
});

test('the size check lets the at-times line through by name, down to 12 px and no further', async ({ page }) => {
  // Purpose: the check that finds text under 14 px still finds it everywhere else, and the exception has a floor.
  await openP1(page, 'saves20', 1180, 820, 'light');
  await page.locator('.save-tiles .stat-tile__label').first().evaluate((el) => ((el as HTMLElement).style.fontSize = '13px'));
  await page.locator('.stat-tile__at-times').first().evaluate((el) => ((el as HTMLElement).style.fontSize = '11px'));
  const problems = await layoutProblems(page);
  expect(problems.some((p) => p.startsWith('text under 14px (13px)'))).toBe(true);
  expect(problems.some((p) => p.startsWith('at-times line under 12px (11px)'))).toBe(true);
});
