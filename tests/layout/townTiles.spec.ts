// "In town" as three tiles (town-rest piece K2, #279; spec docs/specs/town-rest.md "Piece K", seam 4; page 54, frame
// 54-7, approved 2026-11-29, one tile a row at 375 px, l5b-5a), in a real browser on the layout page's invented
// Reedmouth (`?as=player&playersTown=N`: from 2 on the setting's stall is shown, so Ask for is there; 1 shows no shop).
// What it checks, in plain words:
//   * "In town" is a card under the town's card, its tiles in order: Ask for, Sell, Things to do, each with its mark;
//     no "Where you stay" and no stay line;
//   * one tile a row at 375 px, two across on a tablet (1,024 px); every tile at least 44 px high, 8 px apart;
//   * with no shop shown, no Ask for tile;
//   * light and dark, and Larger text at 375 px: nothing scrolls sideways, no small target, one accent at most, and axe
//     finds no serious problem.
// It saves pictures in test-results/layout-screens/town-tiles-*.png (the card alone, and the whole page), to set beside
// frame 54-7; not compared pixel by pixel.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra: string) {
  await page.goto(`/layout.html?as=player${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Scene');
  const tiles = page.getByRole('region', { name: /^In Reedmouth/ });
  await expect(tiles).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
  return tiles;
}

/** The "In town" card: the players' page card that holds the tiles. */
const cardOf = (page: Page, tiles: Locator) => page.locator('.players-page__card').filter({ has: tiles });

/** Each tile's box, in order. */
async function boxes(tiles: Locator) {
  return tiles.locator('.town-tile').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { name: el.querySelector('.town-tile__words > :first-child')?.textContent ?? '', x: Math.round(r.left), y: Math.round(r.top), width: r.width, height: r.height, bottom: r.bottom, right: r.right };
  }));
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`"In town" as tiles (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (54-7 A and E; l5b-5a): three tiles under "In town", one a row at 375 px and two across on a tablet,
      // each at least 44 px high and 8 px from the next; no Where you stay; the page lays out and reads cleanly.
      test('three tiles, one a row on a phone and two across on a tablet', async ({ page }) => {
        const tiles = await openTown(page, '&playersTown=3');
        const card = cardOf(page, tiles);
        await expect(card.getByRole('heading', { name: 'In town' })).toBeVisible();
        const all = await boxes(tiles);
        expect(all.map((t) => t.name)).toEqual(['Ask for', 'Sell', 'Things to do']);
        await expect(tiles.locator('.town-tile svg.icon')).toHaveCount(3);
        await expect(tiles.getByText('Buy something')).toBeVisible();
        await expect(tiles.getByText('An item, to a buyer')).toBeVisible();
        await expect(page.getByRole('button', { name: /Where you stay/ })).toHaveCount(0);
        await expect(page.getByText(/stays at|nowhere to stay/)).toHaveCount(0);
        for (const t of all) expect(t.height, t.name).toBeGreaterThanOrEqual(44);
        const [ask, sell, todo] = all as [(typeof all)[0], (typeof all)[0], (typeof all)[0]];
        if (size.name === 'phone') {
          // One a row: each tile on its own line, the same left edge, 8 px between.
          expect(new Set(all.map((t) => t.x)).size).toBe(1);
          // The 8 px gap within half a pixel: the card can sit on a fractional y (the scene loop's Move on above it), and
          // the browser then rounds the tiles' edges apart by a fraction of a pixel (PR 1056).
          expect(sell.y - ask.bottom).toBeGreaterThanOrEqual(7.5);
          expect(todo.y - sell.bottom).toBeGreaterThanOrEqual(7.5);
        } else {
          // Two across: Ask for and Sell side by side, 8 px apart; Things to do under Ask for (half a pixel, as above).
          expect(ask.y).toBe(sell.y);
          expect(sell.x - ask.right).toBeGreaterThanOrEqual(7.5);
          expect(todo.x).toBe(ask.x);
          expect(todo.y - ask.bottom).toBeGreaterThanOrEqual(7.5);
        }
        // Each name stays on one line at these widths (finding 8): its height is a line's.
        for (const name of await allOf(tiles.locator('.town-tile__words > :first-child'), { atLeast: 1 })) {
          const lines = await name.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
          expect(lines).toBe(1);
        }
        expect(await page.locator('.button-primary:visible').count()).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await card.screenshot({ path: `test-results/layout-screens/town-tiles-${size.name}-${scheme}.png` });
        await page.screenshot({ path: `test-results/layout-screens/town-tiles-page-${size.name}-${scheme}.png`, fullPage: true });
      });

      // Purpose (54-7 C): with no shop shown, no Ask for tile; Sell and Things to do alone, laid out cleanly.
      test('no Ask for with no shop shown', async ({ page }) => {
        const tiles = await openTown(page, '&playersTown=1');
        expect((await boxes(tiles)).map((t) => t.name)).toEqual(['Sell', 'Things to do']);
        expect(await layoutProblems(page)).toEqual([]);
        await cardOf(page, tiles).screenshot({ path: `test-results/layout-screens/town-tiles-no-shop-${size.name}-${scheme}.png` });
      });
    });
  }
}

test.describe('"In town" as tiles, Larger text at 375 px', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  // Purpose (seam 4): with Larger text the tiles still fit at 375 px, one a row, every tile at least 44 px high.
  test('fits with Larger text', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    const tiles = await openTown(page, '&playersTown=3');
    const all = await boxes(tiles);
    expect(all).toHaveLength(3);
    expect(new Set(all.map((t) => t.x)).size).toBe(1);
    for (const t of all) expect(t.height, t.name).toBeGreaterThanOrEqual(44);
    expect(await layoutProblems(page)).toEqual([]);
    await cardOf(page, tiles).screenshot({ path: 'test-results/layout-screens/town-tiles-larger-phone.png' });
  });
});
