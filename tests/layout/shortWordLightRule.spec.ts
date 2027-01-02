// A save's short word (pp-15, ticket #628), in a real browser on the new Player tab (page 99: 99-P1, and 99-Q2 for the
// phone). Since #2568 (Francis, 2026-12-30) no Save tile has a line for a situation, so the short word shows nowhere.
// The light's rule on a player's Scene (64-B2, B4) left it with #1692: the Light tile acts at once (scene-build SB17).
// Purposes, in plain words:
//   1. With the pack's `short`, Fever's and Barrow's tiles show their number alone, and their pop-ups say the whole
//      words ("marsh-rot fever"), never the short one; the saves stand five across, on a phone three and two (99-Q2).
//   2. At 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing under 14 px
//      (layoutProblems), and no serious accessibility problem.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openNewP1 } from './atTimesLines.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`a pack's short word is on no Save tile, and the pop-up says the whole words (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'savesshort', size.width, size.height, scheme);
      const tiles = page.locator('.save-tiles .stat-tile');
      const tops = await tiles.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
      expect(tops.map((y) => y === tops[0])).toEqual(size.name === 'phone' ? [true, true, true, false, false] : [true, true, true, true, true]);
      await expect(page.locator('.save-tiles .stat-tile__at-times')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      for (const [tile, name, words, short] of [
        ['Fever 13: where it comes from', 'Fever', ['Vs marsh-rot fever', '10 or higher'], /vs rot\b/i],
        ['Barrow 15: where it comes from', 'Barrow', ['Vs choking marsh smoke', '13 or higher'], /vs smoke\b/i],
      ] as const) {
        await page.getByRole('button', { name: tile }).click();
        const sheet = page.getByRole('dialog', { name });
        // Since #2600 the situation stands under "Only at times", in one row with its number, not in a roll line.
        const row = sheet.locator('.at-times__row');
        await expect(row).toHaveCount(1);
        await expect(row.locator('.at-times__words')).toContainText(words[0]);
        await expect(row.locator('.at-times__then')).toHaveText(words[1]);
        await expect(sheet).not.toContainText(short);
        await sheet.getByRole('button', { name: 'Close', exact: true }).click();
      }
    });
  }
}
