// The Armour class tile with its at-times line, and the Save tiles without one (pp-24, pp-31; ticket #632; frames 64-A1
// to A4 of december/64, approved 2026-12-05; #2568: Francis, 2026-12-30, took the line off the Save tiles), in a real
// browser on the shared P1-like character's new Player tab (layout.html?as=player&new=player&p1=saves, savesmessy;
// src/testing/layoutSaveBonuses.ts; page 99: 99-P1, and 99-Q2 for the phone).
// Purposes, in plain words:
//   1. 64-A1 to A4: the Armour class tile shows its figure, its built caption ("Nimbleness +1"), then last its at-times
//      line, "14 in the dark", the number in ink; it is heard "Armour class 13, 14 in the dark". The Fever tile shows 13
//      and Wisps shows 12, counted, and neither has a line.
//   2. The messy data: whatever situations reach a save, its tile holds the name and the number, and the saves stand
//      five across, on a phone three and two (99-Q2); two Armour class lines, the long one wrapping inside its tile, the
//      number never alone on a line.
//   3. Tiles in a row keep one height; the line's number and words are 4.5 to 1 or better on the tile.
//   4. At 1,180 × 820 and 375 (and 1,440 for the PC frame 64-A4), light and dark: nothing runs past the screen, no target
//      under 44 px, nothing under 14 px but the at-times line (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C (pp-31: the Armour class tile is approved from them).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { drawnLines, lineContrast, openNewP1 } from './atTimesLines.ts';
import { P1_LONG_AC_WHEN } from '../../src/testing/layoutSaveBonuses.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
  { name: 'pc', width: 1440, height: 900 },
] as const;

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

/** A line's drawn parts as one string: a break after a hyphen joins without a space. */
const joined = (drawn: string[]) => drawn.join(' ').replace(/- /g, '-');

/** Each at-times line of a tile, as drawn: the number is never alone on its line, and no line runs past the tile. */
async function linesOf(tile: Locator): Promise<string[][]> {
  const lines = tile.locator('.stat-tile__at-line');
  const out: string[][] = [];
  const box = (await tile.boundingBox())!;
  for (let i = 0; i < (await lines.count()); i++) {
    const drawn = await drawnLines(lines.nth(i));
    expect(drawn[0], `the number is not alone: ${drawn.join(' / ')}`).toMatch(/^\S+ \S/);
    const right = await lines.nth(i).evaluate((el) => el.getBoundingClientRect().right);
    expect(right).toBeLessThanOrEqual(box.x + box.width + 0.5);
    out.push(drawn);
  }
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

/** Tiles in one row keep one height (a phone may hold the saves as three and two). */
async function rowsOneHeight(page: Page) {
  const tiles = await page.locator('.save-tiles .stat-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  for (const t of tiles) for (const u of tiles) if (Math.abs(t.top - u.top) <= 0.5) expect(Math.abs(t.height - u.height)).toBeLessThanOrEqual(0.5);
  // The Armour class and Attack tiles (la-5): stacked beside the hit points on a tablet, side by side on a phone, where
  // the two in one row keep one height.
  const ac = await page.locator('.vitals__tiles > .tile:not(.vitals__hp)').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  for (const t of ac) for (const u of ac) if (Math.abs(t.top - u.top) <= 0.5) expect(Math.abs(t.height - u.height)).toBeLessThanOrEqual(0.5);
}

/** The two pictures for sitting C: the Armour class and Attack tiles, and the Saves section, each on its own. */
async function tilesPictures(page: Page, name: string) {
  await page.locator('.vitals__tiles').screenshot({ path: shot(`${name}-armour-class`) });
  // Scrolled to the top first, so a phone's tab bar never stands over the tiles.
  const saves = page.getByRole('region', { name: 'Saves' });
  await saves.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await saves.screenshot({ path: shot(`${name}-saves`) });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`64-A1 to A4: the Armour class tile's line under its caption, Fever and Wisps with a number alone (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'saves', size.width, size.height, scheme);
      const ac = page.getByRole('button', { name: "Armour class 13, 14 in the dark: how it's worked out" });
      await expect(ac.locator('.stat-tile__value')).toHaveText('13');
      await expect(ac.locator('.stat-tile__caption')).toHaveText('Nimbleness +1');
      // The line stands under the caption, last.
      expect(await ac.evaluate((el) => el.lastElementChild!.className)).toBe('stat-tile__at-times');
      const caption = (await ac.locator('.stat-tile__caption').boundingBox())!;
      const line = (await ac.locator('.stat-tile__at-times').boundingBox())!;
      expect(line.y).toBeGreaterThanOrEqual(caption.y + caption.height - 0.5);
      expect(await linesOf(ac)).toEqual([['14 in the dark']]);
      await expect(page.getByRole('button', { name: 'Fever 13: where it comes from' })).toHaveText('Fever13');
      await expect(page.getByRole('button', { name: 'Wisps 12: where it comes from' })).toHaveText('Wisps12');
      // The number in ink and the words muted, each 4.5 to 1 or better on the tile.
      const c = await lineContrast(ac);
      expect(c.number).toBeGreaterThanOrEqual(4.5);
      expect(c.words).toBeGreaterThanOrEqual(4.5);
      expect(c.number).toBeGreaterThan(c.words);
      await rowsOneHeight(page);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await tilesPictures(page, `64-A-at-times-line-${size.name}-${scheme}`);
    });

    test(`the messy data: no line on any Save tile, two Armour class lines, the long one wrapping (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'savesmessy', size.width, size.height, scheme);
      await savesAcross(page, size.name === 'phone' ? 3 : 5);
      // Drowning's +2 always holds, so it is counted; every other bonus holds at times.
      for (const name of ['Mire 11', 'Drowning 10', 'Fever 13', 'Wisps 14', 'Barrow 15']) await expect(page.getByRole('button', { name: `${name}: where it comes from` })).toBeVisible();
      await expect(page.locator('.save-tiles .stat-tile__at-times')).toHaveCount(0);
      // Two Armour class lines, a `when` each, the long one wrapping inside its tile.
      const ac = page.getByRole('button', { name: `Armour class 13, 14 in the dark, 15 ${P1_LONG_AC_WHEN}: how it's worked out` });
      const acLines = await linesOf(ac);
      expect(acLines.map(joined)).toEqual(['14 in the dark', `15 ${P1_LONG_AC_WHEN}`]);
      await rowsOneHeight(page);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await tilesPictures(page, `64-B1b-at-times-messy-${size.name}-${scheme}`);
    });
  }
}
