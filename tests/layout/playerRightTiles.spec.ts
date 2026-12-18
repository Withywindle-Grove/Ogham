// The Player tab's right column as tiles, and the die glyphs (LA-T5, #901; la-11, la-12; page 79, 79-9 E and 79-11,
// approved 2026-12-09), in a real browser on the layout page (`?as=player&p1=…`, src/testing/layoutP1Character.ts).
// What it checks, in plain words, in light and dark:
//   1. On a landscape tablet (1180 px) the right column's first tile, Scores, tops level with the hit points tile: the
//      two columns' first tiles share one top line.
//   2. Scores and Saves are each one tile across the column, Movement and the load two tiles side by side under them,
//      all on the tile's tint with no edge, 12 px apart; the roll's die glyph stands before the roll's words in the
//      Scores and Saves tiles, on the label's row.
//   3. On a phone the saves stay under the vitals as a tile (ps-2a); Scores across, then Movement the whole row and the
//      load under it (lsc-5, frame 91-P at 375), follow At hand.
//   4. The states keep inside the screen at 1180 and 375 px: 999 and no light (`packless`), Down with a long name
//      (`messy&down=1`): no sideways scroll, nothing cut, every target 44 px; each saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const PHONE = { width: 375, height: 812 };
const TABLET = { width: 1180, height: 820 };

async function openPlayer(page: Page, p1: string, theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-sheet-tiles .score-row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

for (const theme of ['light', 'dark'] as const) {
  test.describe(`the Player tab's right column as tiles (${theme})`, () => {
    // Purpose 1.
    test('on a tablet the Scores tile tops level with the hit points tile', async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, '1', theme);
      const hp = await boxOf(page, '.vitals__hp');
      const scores = await boxOf(page, ".player__right .player-sheet-tiles .sheet__section[aria-label='Scores']");
      expect(Math.abs(scores.y - hp.y)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/layout-screens/la5-player-tablet-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 2.
    test('on a tablet Scores and Saves go across, Movement and the load side by side, the die glyph before each roll', async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, '1', theme);
      const grid = await boxOf(page, '.player__right .player-sheet-tiles');
      const scores = page.locator(".player__right .player-sheet-tiles .sheet__section[aria-label='Scores']");
      const saves = page.locator('.player__right .player-sheet-tiles .sheet__section:has(.save-tiles)');
      const [speed, load] = [page.locator('.player__right .sheet__pair-col').nth(0), page.locator('.player__right .sheet__pair-col').nth(1)];
      const [sc, sv, sp, ld] = [(await scores.boundingBox())!, (await saves.boundingBox())!, (await speed.boundingBox())!, (await load.boundingBox())!];
      for (const across of [sc, sv]) expect(Math.abs(across.width - grid.width)).toBeLessThanOrEqual(1);
      expect(sv.y).toBeGreaterThanOrEqual(sc.y + sc.height + 11.5);
      expect(Math.round(sv.y - (sc.y + sc.height))).toBe(12);
      expect(Math.abs(sp.y - ld.y)).toBeLessThanOrEqual(1);
      expect(sp.y).toBeGreaterThanOrEqual(sv.y + sv.height + 11.5);
      expect(Math.round(ld.x - (sp.x + sp.width))).toBe(12);
      expect(Math.abs(sp.width - ld.width)).toBeLessThanOrEqual(1);
      // The tile's look: the surface tint, no edge.
      const look = await scores.evaluate((el) => {
        const s = getComputedStyle(el);
        const probe = document.createElement('div');
        probe.style.background = 'var(--surface)';
        el.parentElement!.appendChild(probe);
        const tint = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return { bg: s.backgroundColor, tint, edge: s.borderTopWidth };
      });
      expect(look.bg).toBe(look.tint);
      expect(look.edge).toBe('0px');
      // The die glyph before the roll's words, on the label's row.
      for (const tile of [scores, saves]) {
        const label = (await tile.locator('.sheet__label').boundingBox())!;
        const glyph = (await tile.locator('.rule-heading .die-glyph').boundingBox())!;
        const words = (await tile.locator('.rule-heading .roll-row').boundingBox())!;
        expect(glyph.x).toBeGreaterThan(label.x + label.width - 0.5);
        expect(Math.abs(glyph.x - words.x)).toBeLessThanOrEqual(1);
        expect(glyph.y).toBeLessThan(label.y + label.height);
      }
      await saves.screenshot({ path: `test-results/layout-screens/la5-saves-glyph-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 3.
    test('on a phone the saves stay a tile under the vitals; Scores, Movement and the load under it follow At hand', async ({ page }) => {
      await page.setViewportSize(PHONE);
      await openPlayer(page, '1', theme);
      const vitals = await boxOf(page, '.vitals');
      const saves = await boxOf(page, '.player-sheet-tiles .sheet__section:has(.save-tiles)');
      const atHand = await boxOf(page, '.pack--at-hand, [aria-label="At hand"]');
      const scores = await boxOf(page, ".player-sheet-tiles .sheet__section[aria-label='Scores']");
      const speed = (await page.locator('.sheet__pair-col').nth(0).boundingBox())!;
      const load = (await page.locator('.sheet__pair-col').nth(1).boundingBox())!;
      expect(saves.y).toBeGreaterThanOrEqual(vitals.y + vitals.height - 0.5);
      expect(scores.y).toBeGreaterThan(atHand.y);
      // From lsc-5 (91-P at 375): Movement the whole row, the load under it.
      expect(load.y).toBeGreaterThanOrEqual(speed.y + speed.height - 0.5);
      expect(Math.abs(load.width - speed.width)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/layout-screens/la5-player-phone-${theme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose 4.
    for (const [state, p1] of [['no-light-999', 'packless'], ['down-long-name', 'messy&down=1']] as const) {
      for (const [size, viewport] of [['tablet', TABLET], ['phone', PHONE]] as const) {
        test(`${state} keeps the right column's tiles inside the screen (${size})`, async ({ page }) => {
          await page.setViewportSize(viewport);
          await openPlayer(page, p1, theme);
          await page.screenshot({ path: `test-results/layout-screens/la5-${state}-${size}-${theme}.png`, fullPage: size === 'phone' });
          expect(await layoutProblems(page)).toEqual([]);
        });
      }
    }
  });
}
