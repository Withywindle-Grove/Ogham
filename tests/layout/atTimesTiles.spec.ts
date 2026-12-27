// The Save tiles and the Armour class tile with their at-times lines (pp-24, pp-31; ticket #632; frames 64-A1 to A4
// and 64-B1b of december/64, approved 2026-12-05, and 42-29 of december/42, approved 2026-11-25), in a real browser on
// the shared P1-like character's new Player tab (layout.html?as=player&new=player&p1=saves, savesmessy;
// src/testing/layoutSaveBonuses.ts; page 99: 99-P1, and 99-Q2 for the phone).
// Purposes, in plain words:
//   1. 64-A1 to A4: the Armour class tile shows its figure, its built caption ("Nimbleness +1"), then last its at-times
//      line, "14 in the dark", the number in ink as on a Save tile; it is heard "Armour class 13, 14 in the dark". The
//      Fever tile shows 13 counted and "11 vs venom" on one line; Wisps shows 12 counted and no line.
//   2. 64-B1b and the messy data: two conditions on Mire are two lines; two sources with one condition on Fever are one
//      line; a long condition wraps at its spaces, every line inside its tile; a word too wide for the tile breaks
//      inside itself and the saves stay five across (ruling 7), on a phone three and two (99-Q2); two Armour class
//      lines; the number never alone on a line.
//   3. Tiles in a row keep one height; the line's number and words are 4.5 to 1 or better on the tile.
//   4. At 1,180 × 820 and 375 (and 1,440 for the PC frame 64-A4), light and dark: nothing runs past the screen, no target
//      under 44 px, nothing under 14 px but the at-times line (layoutProblems), and no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C (pp-31: the Armour class tile is approved from them).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { drawnLines, lineContrast, openNewP1 } from './atTimesLines.ts';
import { P1_LONG_AC_WHEN, P1_LONG_CONDITION, P1_UNBREAKABLE_CONDITION } from '../../src/testing/layoutSaveBonuses.ts';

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
    test(`64-A1 to A4: the Armour class tile's line under its caption, Fever's line, counted Wisps (${size.name}, ${scheme})`, async ({ page }) => {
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
      const fever = page.getByRole('button', { name: 'Fever 13, 11 against venom: where it comes from' });
      await expect(fever.locator('.stat-tile__value')).toHaveText('13');
      expect(await linesOf(fever)).toEqual([['11 vs venom']]);
      const wisps = page.getByRole('button', { name: 'Wisps 12: where it comes from' });
      await expect(wisps.locator('.stat-tile__at-times')).toHaveCount(0);
      // The number in ink and the words muted, each 4.5 to 1 or better on its tile.
      for (const tile of [ac, fever]) {
        const c = await lineContrast(tile);
        expect(c.number).toBeGreaterThanOrEqual(4.5);
        expect(c.words).toBeGreaterThanOrEqual(4.5);
        expect(c.number).toBeGreaterThan(c.words);
      }
      await rowsOneHeight(page);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await tilesPictures(page, `64-A-at-times-line-${size.name}-${scheme}`);
    });

    test(`64-B1b and the messy data: two lines, one line for two sources, a long wrap, a word broken, two AC lines (${size.name}, ${scheme})`, async ({ page }) => {
      await openNewP1(page, 'savesmessy', size.width, size.height, scheme);
      await savesAcross(page, size.name === 'phone' ? 3 : 5);
      const mire = page.getByRole('button', { name: 'Mire 11, 9 against venom, 7 against marsh-rot: where it comes from' });
      expect((await linesOf(mire)).map(joined)).toEqual(['9 vs venom', '7 vs marsh-rot']);
      // Drowning: +2 always, counted.
      await expect(page.getByRole('button', { name: 'Drowning 10: where it comes from' })).toBeVisible();
      // Two sources on venom, the kindred's +2 and the class's +1: one line, both counted in.
      const fever = page.getByRole('button', { name: 'Fever 13, 10 against venom: where it comes from' });
      expect((await linesOf(fever)).map(joined)).toEqual(['10 vs venom']);
      // A long condition wraps at its spaces; its words are all there.
      const wisps = page.getByRole('button', { name: `Wisps 14, 12 against ${P1_LONG_CONDITION}: where it comes from` });
      const wrapped = await linesOf(wisps);
      expect(joined(wrapped[0]!)).toBe(`12 vs ${P1_LONG_CONDITION}`);
      // A word too wide for any tile breaks inside itself (ruling 7): nothing cut, the rows as they were.
      const barrow = page.getByRole('button', { name: `Barrow 15, 12 against ${P1_UNBREAKABLE_CONDITION}: where it comes from` });
      const broken = await linesOf(barrow);
      expect(broken[0]!.length).toBeGreaterThan(1);
      expect(broken[0]!.join('')).toBe(`12 vs${P1_UNBREAKABLE_CONDITION}`);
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
