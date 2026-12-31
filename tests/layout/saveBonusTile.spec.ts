// The Save tiles with a bonus that holds in one situation (#2568; Francis, 2026-12-30: the situation is "in the detail
// view of the save but not displayed 5 times one after the other"), and the guards for the at-times line, which is the
// Armour class tile's alone since then (pp-24). In WebKit and in Chromium (playwright.config.ts), on the shared P1-like
// character's new Player tab (layout.html?as=player&new=player&p1=savesall, saves; page 99). Purposes, in plain words:
//   1. A bonus on every save in one situation shows on no tile: five tiles with a name and a number, one height per
//      row, at 1,024 px, at 1,180 px and on a phone (three and two across, 99-Q2). Each tile's pop-up says it.
//   2. The Armour class tile's at-times line is 14 px, and with Larger text it grows with everything else (17.5 px),
//      inside its tile.
//   3. Nothing on the page is under 14 px, and nothing runs past the screen; light and dark.
//   4. The size check finds text under 14 px everywhere, the at-times line too (layoutProblems; no exception, #2574).
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openNewP1 } from './atTimesLines.ts';

const SIZES = [
  { name: 'tablet-1024', width: 1024, height: 768, across: 5 },
  { name: 'tablet', width: 1180, height: 820, across: 5 },
  { name: 'phone', width: 375, height: 812, across: 3 },
] as const;

/** Brannoch's five saves, and the number of each against bog spores or venom (+2, so 2 lower). */
const SAVES = [
  ['Mire', 11, 9],
  ['Drowning', 12, 10],
  ['Fever', 13, 11],
  ['Wisps', 14, 12],
  ['Barrow', 15, 13],
] as const;

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`a bonus on every save in one situation is on no tile, and in each pop-up (${size.width} px, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'savesall', size.width, size.height, scheme);
      const row = page.locator('.save-tiles');
      await expect(row.locator('.stat-tile')).toHaveCount(5);
      await expect(row.locator('.stat-tile__at-times')).toHaveCount(0);
      await expect(row).not.toContainText('venom');
      // Rows of `across`, one height in each.
      const tiles = await row.locator('.stat-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      expect(tiles).toHaveLength(5);
      tiles.forEach((t, i) => {
        const first = tiles[i - (i % size.across)]!;
        expect(Math.abs(t.top - first.top)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(t.height - first.height)).toBeLessThanOrEqual(0.5);
      });
      expect(await layoutProblems(page)).toEqual([]);
      const saves = page.getByRole('region', { name: 'Saves' });
      await saves.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await saves.screenshot({ path: `test-results/layout-screens/2568-saves-${size.name}-${scheme}.png` });
      for (const [name, number, then] of SAVES) {
        await page.getByRole('button', { name: `${name} ${number}: where it comes from` }).click();
        const sheet = page.getByRole('dialog', { name });
        await expect(sheet.locator('.roll-row')).toHaveText([`Roll d20: ${number} or higher succeeds.`, `Vs bog spores or venom: ${then} or higher succeeds.`]);
        await expect(sheet.locator('.breakdown-sheet__row--at-times')).toContainText('Vs bog spores or venom: +2 from Bog folk');
        if (name === 'Mire') {
          expect(await layoutProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/2568-pop-up-${size.name}-${scheme}.png` });
        }
        await sheet.getByRole('button', { name: 'Close', exact: true }).click();
      }
    });
  }
}

test('the Armour class tile’s at-times line is 14 px, and 17.5 px with Larger text, inside its tile, nothing under 14', async ({ page }) => {
  await openNewP1(page, 'saves', 1180, 820, 'light');
  const line = page.getByRole('button', { name: /^Armour class 13, 14 in the dark/ }).locator('.stat-tile__at-times');
  await expect(line).toHaveCSS('font-size', '14px');
  await page.evaluate(() => document.documentElement.style.setProperty('--text-scale', '1.25'));
  await expect(line).toHaveCSS('font-size', '17.5px');
  const inside = await line.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= el.closest('.stat-tile')!.getBoundingClientRect().right);
  expect(inside).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
});

test('the size check finds text under 14 px on a tile’s name and on the at-times line alike', async ({ page }) => {
  // Purpose: the check that finds text under 14 px finds it everywhere; the at-times line has no exception (#2574).
  await openNewP1(page, 'saves', 1180, 820, 'light');
  await page.locator('.save-tiles .stat-tile__label').first().evaluate((el) => ((el as HTMLElement).style.fontSize = '13px'));
  await page.locator('.stat-tile__at-times').first().evaluate((el) => ((el as HTMLElement).style.fontSize = '12px'));
  const problems = await layoutProblems(page);
  expect(problems.some((p) => p.startsWith('text under 14px (13px)'))).toBe(true);
  expect(problems.some((p) => p.startsWith('text under 14px (12px)'))).toBe(true);
});
