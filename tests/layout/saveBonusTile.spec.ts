// The guards for the one exception under 14 px (pp-24; row 4 of docs/plans/dec-15-save-bonus.md; frames 42-29 and
// 42-28's third picture of december/42, approved 2026-11-25), in WebKit and in Chromium: this is the one spec file
// Chromium runs (ruling 5; playwright.config.ts). On the shared P1-like character with the widest figures, on the new
// Player tab (layout.html?as=player&new=player&p1=saves20: Barrow 15 with "20 vs venom", Mire 11 with "1 vs venom"; page
// 99). Its at-times line is 14 px, so it no longer uses the exception. Purposes, in plain words:
//   1. "20 vs venom" is one line, or breaks "20 vs" / "venom", and nothing else, the number never alone on a line: at
//      1,024 px (the narrowest tile, 73 px in the right column), 1,180 px (86 px) and on a phone (three and two across,
//      99-Q2: 168 px in the second row).
//   2. The at-times line is 14 px, and with Larger text it grows with everything else (17.5 px), inside its tile.
//   3. Nothing on the page is under 14 px, and nothing runs past the screen; light and dark.
//   4. The size check still lets the at-times line through by name, never under 12 px (layoutProblems).
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { drawnLines, openNewP1 } from './atTimesLines.ts';

const SIZES = [
  // `tile`: how wide Barrow's tile may be. Five across in the right column; on a phone it is the second of two.
  { width: 1024, height: 768, across: 5, tile: [70, 76] },
  { width: 1180, height: 820, across: 5, tile: [83, 89] },
  { width: 375, height: 812, across: 3, tile: [164, 171] },
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`"20 vs venom" on one line or broken after "vs", the number never alone (${size.width} px, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'saves20', size.width, size.height, scheme);
      const barrow = page.getByRole('button', { name: 'Barrow 15, 20 against venom: where it comes from' });
      const width = (await barrow.boundingBox())!.width;
      expect(width).toBeGreaterThanOrEqual(size.tile[0]);
      expect(width).toBeLessThanOrEqual(size.tile[1]);
      const lines = await drawnLines(barrow.locator('.stat-tile__at-line'));
      expect([['20 vs venom'], ['20 vs', 'venom']]).toContainEqual(lines);
      // The other end of the die: "1 vs venom" keeps its number with "vs" too.
      const mire = await drawnLines(page.getByRole('button', { name: /^Mire 11, 1 against venom/ }).locator('.stat-tile__at-line'));
      expect([['1 vs venom'], ['1 vs', 'venom']]).toContainEqual(mire);
      // 14 px, as every small line; the figure keeps its own size.
      expect(await barrow.locator('.stat-tile__at-times').evaluate((el) => getComputedStyle(el).fontSize)).toBe('14px');
      // Rows of `across`, one height in each.
      const tiles = await page.locator('.save-tiles .stat-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      expect(tiles).toHaveLength(5);
      tiles.forEach((t, i) => {
        const first = tiles[i - (i % size.across)]!;
        expect(Math.abs(t.top - first.top)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(t.height - first.height)).toBeLessThanOrEqual(0.5);
      });
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}

test('with Larger text the at-times line is 17.5 px and stays inside its tile, nothing under 14', async ({ page }) => {
  await openNewP1(page, 'saves20', 1180, 820, 'light');
  await page.evaluate(() => document.documentElement.style.setProperty('--text-scale', '1.25'));
  const barrow = page.getByRole('button', { name: /^Barrow 15, 20 against venom/ });
  await expect.poll(() => barrow.locator('.stat-tile__at-times').evaluate((el) => getComputedStyle(el).fontSize)).toBe('17.5px');
  const lines = await drawnLines(barrow.locator('.stat-tile__at-line'));
  expect([['20 vs venom'], ['20 vs', 'venom']]).toContainEqual(lines);
  const inside = await barrow.locator('.stat-tile__at-times').evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= el.closest('.stat-tile')!.getBoundingClientRect().right);
  expect(inside).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
});

test('the size check lets the at-times line through by name, down to 12 px and no further', async ({ page }) => {
  // Purpose: the check that finds text under 14 px still finds it everywhere else, and the exception has a floor.
  await openNewP1(page, 'saves20', 1180, 820, 'light');
  await page.locator('.save-tiles .stat-tile__label').first().evaluate((el) => ((el as HTMLElement).style.fontSize = '13px'));
  await page.locator('.stat-tile__at-times').first().evaluate((el) => ((el as HTMLElement).style.fontSize = '11px'));
  const problems = await layoutProblems(page);
  expect(problems.some((p) => p.startsWith('text under 14px (13px)'))).toBe(true);
  expect(problems.some((p) => p.startsWith('at-times line under 12px (11px)'))).toBe(true);
});
