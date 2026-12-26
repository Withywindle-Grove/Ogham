// The GM's note on what a player added (PLT10, #1843; page 99, 99-G3 and, on a phone, 99-H1, approved 2026-12-22), in a
// real browser on the layout page's invented harbour (?added=…), on the GM's Scene. What it checks, in plain words:
//   * the tile stands above the place's card, first on a phone: the coins, the line, Undo, ✕. On a tablet and a PC they
//     are one row in that order; on a phone Undo stands under the words, at the right;
//   * a long name, 999 coins, many things and two notes at once stay inside their tiles; so does larger text;
//   * Undo's toast says what came back and what was spent; the player's open screen has a toast of its own;
//   * moved skill points read in the same form;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its pictures.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;
const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
const FRAME = 'Wren of the Lantern Wardens added 30 herons and a rope.';

async function open(page: Page, extra: string, as: 'gm' | 'player' = 'gm') {
  await page.goto(`/layout.html?as=${as}&placePage=spot&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  // The first open on a cold dev server builds the Scene's files, which can take more than the usual 5 s.
  if (as === 'gm') await expect(page.locator('.place-page__name')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}
const tiles = (page: Page) => page.locator('.players-notices .notice-tile--gm');
const clean = async (page: Page) => {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
};

/** The words, Undo and ✕ inside the tile: on one row in that order, or on a phone Undo under the words at the right. */
async function drawnAs(tile: Locator, phone: boolean) {
  const [edge, words, undo, away] = await Promise.all([tile, tile.locator('.notice-tile__title'), tile.getByRole('button', { name: /^Undo: / }), tile.getByRole('button', { name: /^Close: / })].map(box));
  for (const b of [words!, undo!, away!]) {
    expect(b.width).toBeGreaterThan(20);
    expect(b.x).toBeGreaterThanOrEqual(edge!.x);
    expect(b.x + b.width).toBeLessThanOrEqual(edge!.x + edge!.width + 0.5);
    expect(b.y + b.height).toBeLessThanOrEqual(edge!.y + edge!.height + 0.5);
  }
  // The words keep a gap to the tile's top edge, also at three lines and more.
  expect(words!.y - edge!.y).toBeGreaterThanOrEqual(8);
  expect(undo!.height).toBeGreaterThanOrEqual(43.5);
  expect(words!.x + words!.width).toBeLessThanOrEqual(away!.x + 0.5);
  if (phone) {
    expect(undo!.y).toBeGreaterThanOrEqual(words!.y + words!.height);
    expect(Math.abs(undo!.x + undo!.width - away!.x - away!.width)).toBeLessThanOrEqual(12);
  } else {
    expect(undo!.x).toBeGreaterThanOrEqual(words!.x + words!.width - 0.5);
    expect(undo!.x + undo!.width).toBeLessThanOrEqual(away!.x);
    expect(Math.abs(middle(undo!) - middle(words!))).toBeLessThanOrEqual(3);
  }
}

for (const width of [1440, 1180, 1024, 820, 375] as const) {
  const phone = width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's note on what a player added (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: phone ? 812 : width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1843-${name}-${width}-${scheme}.png` });

      // Purpose (99-G3, 99-H1): the note as drawn, above the card, first on a phone.
      test('the note', async ({ page }) => {
        await open(page, '&coin=1&added=1');
        await expect(tiles(page)).toHaveCount(1);
        await expect(tiles(page)).toHaveAccessibleName(FRAME);
        await drawnAs(tiles(page), phone);
        expect((await box(tiles(page))).y).toBeLessThan((await box(page.locator('.place-page__name'))).y);
        if (phone) expect((await box(tiles(page))).y).toBeLessThan((await box(page.locator('.scene-page__area[data-area="top"]'))).y);
        await shot(page, phone ? '99-H1-note' : '99-G3-note');
        await clean(page);
      });

      // Purpose: messy data: 999, long names of coins, things and characters, and two notes at once.
      test('long names, 999, and two notes', async ({ page }) => {
        await open(page, '&coin=messy&added=long');
        await expect(tiles(page)).toHaveCount(2);
        await expect(tiles(page).first()).toContainText('999 heron marks');
        await drawnAs(tiles(page).first(), phone);
        await drawnAs(tiles(page).last(), phone);
        await shot(page, 'long');
        await clean(page);
      });
    });
  }
}

for (const width of [1180, 375] as const) {
  const phone = width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the note's other states (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: phone ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1843-${name}-${width}-${scheme}.png` });

      // Purpose (spec, PLT10): the Undo's answer in the spec's words, with the tile gone.
      test('Undo says what came back and what was spent', async ({ page }) => {
        await open(page, '&coin=1&added=spent');
        await tiles(page).getByRole('button', { name: /^Undo: / }).click();
        await expect(page.locator('.toast')).toContainText('20 of 30 herons and a rope came back. Wren of the Lantern Wardens spent 10.');
        await expect(tiles(page)).toHaveCount(0);
        await shot(page, 'undone');
        await clean(page);
      });

      // Purpose: twenty quick adds are one name and a count, and a long list ends in a count.
      test('many things', async ({ page }) => {
        await open(page, '&coin=1&added=many');
        await expect(tiles(page)).toHaveAccessibleName('Wren of the Lantern Wardens added 30 herons, reed arrow ×20, a horn lantern, a net, iron spikes and 4 more things.');
        await drawnAs(tiles(page), phone);
        await shot(page, 'many');
        await clean(page);
      });

      // Purpose (PLT11): moved points in the same form.
      test('moved skill points', async ({ page }) => {
        await open(page, '&added=points');
        await expect(tiles(page)).toHaveAccessibleName('Wren of the Lantern Wardens moved skill points: Soft boots −1, Wick lore +1.');
        await drawnAs(tiles(page), phone);
        await shot(page, 'points');
        await clean(page);
      });

      // Purpose: the words grow, and Undo and ✕ stay whole beside them.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await open(page, '&coin=1&added=1');
        await drawnAs(tiles(page), phone);
        await shot(page, 'larger');
        await clean(page);
      });

      // Purpose: the player's word of it, on their open screen, with nothing to tap.
      test('the player’s toast', async ({ page }) => {
        await open(page, '&coin=1&added=spent', 'player');
        await expect(page.locator('section.marching, .player').first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => (window as unknown as { __gmTakesBack: () => Promise<void> }).__gmTakesBack());
        const toast = page.locator('.toast');
        await expect(toast).toContainText('Your GM took back 20 herons (of 30) and Rope from Wren of the Lantern Wardens.');
        await expect(toast.getByRole('button')).toHaveCount(0);
        await shot(page, 'player-toast');
        await clean(page);
      });
    });
  }
}
