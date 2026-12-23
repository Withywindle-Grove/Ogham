// A save's short word (pp-15, ticket #628; frames 64-B1 and B3 of december/64, approved 2026-12-05), in a real browser.
// The light's rule on a player's Scene (64-B2, B4) left it with #1692: the Light tile acts at once (scene-build SB17).
// Purposes, in plain words:
//   1. 64-B1 and B3: with the pack's `short`, Fever's line reads "10 vs rot" on one line and Barrow's "13 vs smoke" (on
//      one line, or at 375 the ruled break "13 vs" / "smoke", nothing else); each tile is heard with the whole words
//      ("Fever 13, 10 against marsh-rot fever"); the row stays five across, the tiles one height.
//   2. At 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing under 14 px
//      but the at-times line (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { drawnLines, openP1 } from './atTimesLines.ts';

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

/** The tiles of the Saves row: five across, one top and one height. */
async function fiveAcross(page: Page) {
  const tiles = await page.locator('.save-tiles .stat-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(tiles).toHaveLength(5);
  for (const t of tiles) {
    expect(Math.abs(t.top - tiles[0]!.top)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(t.height - tiles[0]!.height)).toBeLessThanOrEqual(0.5);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`64-B1, B3: the pack's short words on the Save tiles, heard whole (${size.name}, ${scheme})`, async ({ page }) => {
      await openP1(page, 'savesshort', size.width, size.height, scheme);
      await fiveAcross(page);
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
