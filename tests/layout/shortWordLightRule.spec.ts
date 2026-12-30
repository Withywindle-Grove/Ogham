// A save's short word (pp-15, ticket #628; frames 64-B1 and B3 of december/64, approved 2026-12-05), in a real browser on the
// new Player tab (page 99: 99-P1, and 99-Q2 for the phone).
// The light's rule on a player's Scene (64-B2, B4) left it with #1692: the Light tile acts at once (scene-build SB17).
// Purposes, in plain words:
//   1. 64-B1 and B3: with the pack's `short`, Fever's line reads "10 vs rot" on one line and Barrow's "13 vs smoke" (on
//      one line, or at 375 the ruled break "13 vs" / "smoke", nothing else); each tile is heard with the whole words
//      ("Fever 13, 10 against marsh-rot fever"); the saves stand five across, on a phone three and two
//      (99-Q2), the tiles of a row one height.
//   2. At 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing under 14 px
//      but the at-times line (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { drawnLines, openNewP1 } from './atTimesLines.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

/** Each at-times line of a tile as drawn, top to bottom. */
async function linesOf(tile: Locator): Promise<string[][]> {
  const lines = tile.locator('.stat-tile__at-line');
  const out: string[][] = [];
  for (let i = 0; i < (await lines.count()); i++) out.push(await drawnLines(lines.nth(i)));
  return out;
}

/** The tiles of Saves, five: in rows of `across`, each row with one top and one height. */
async function savesAcross(page: Page, across: number) {
  const tiles = await page.locator('.save-tiles .stat-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(tiles).toHaveLength(5);
  tiles.forEach((t, i) => {
    const first = tiles[i - (i % across)]!;
    expect(Math.abs(t.top - first.top)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(t.height - first.height)).toBeLessThanOrEqual(0.5);
  });
  // A second row stands under the first.
  if (across < 5) expect(tiles[across]!.top).toBeGreaterThanOrEqual(tiles[0]!.bottom);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`64-B1, B3: the pack's short words on the Save tiles, heard whole (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'savesshort', size.width, size.height, scheme);
      await savesAcross(page, size.name === 'phone' ? 3 : 5);
      const fever = page.getByRole('button', { name: 'Fever 13, 10 against marsh-rot fever: where it comes from' });
      expect(await linesOf(fever)).toEqual([['10 vs rot']]);
      const barrow = page.getByRole('button', { name: 'Barrow 15, 13 against choking marsh smoke: where it comes from' });
      const smoke = await linesOf(barrow);
      // One line, or (at 375) the ruled break after "vs": nothing else.
      expect([JSON.stringify([['13 vs smoke']]), JSON.stringify([['13 vs', 'smoke']])]).toContain(JSON.stringify(smoke));
      if (size.name === 'tablet') expect(smoke).toEqual([['13 vs smoke']]);
      // The short word is only what the eye reads: no tile shows the whole words.
      await expect(page.locator('.save-tiles')).not.toContainText('marsh-rot fever');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      const saves = page.getByRole('region', { name: 'Saves' });
      await saves.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await saves.screenshot({ path: shot(`${size.name === 'tablet' ? '64-B1-save-short-word-tablet' : '64-B3-save-short-word-375'}-${scheme}`) });
    });
  }
}
