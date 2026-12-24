// The players' Scene in the GM's frame (scene-build SB14, "The same frame"; #1683; page 97, 97-P1, 97-P3, approved
// 2026-12-21; the phone's 97-Q1, 97-Q2 by Claude), in a real browser on the layout page's invented harbour, at 1180, 1024,
// 820, 1440 and 375 px, light and dark. What it checks, in plain words:
//   * wide, the card at the left and at the right, one under another, the top row, the map, the marching order and the
//     bottom row; upright, the top row with the map as its fourth tile, the card, the marching order, the bottom row; on
//     a phone the two rows of tiles, the marching order, the card, the map;
//   * a tile with nothing behind it is not drawn (Quest; Weather with no weather);
//   * the ⋯, left of the "!", holds "Edit marching order" only, and opens the list; other tabs have no such ⋯;
//   * the page's own old look is gone: no tinted box round it, no row of facts in the band, not even while it loads;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openCampaign(page: Page, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
}

async function openScene(page: Page, extra: string) {
  await openCampaign(page, extra);
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

const area = (page: Page, name: 'top' | 'bottom' | 'marching' | 'card' | 'map') => page.locator(`.players-page__area[data-area="${name}"]`);
const boxOf = async (page: Page, name: Parameters<typeof area>[1]) => (await area(page, name).boundingBox())!;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/players-scene-${name}.png`, fullPage: true });

/** The areas that show, from the top of the page down, in one column. */
async function fromTheTop(page: Page, names: Parameters<typeof area>[1][]) {
  const boxes = await Promise.all(names.map(async (name) => ({ name, box: await boxOf(page, name) })));
  for (const [i, { box }] of boxes.entries()) if (i > 0) expect(box.y).toBeGreaterThanOrEqual(boxes[i - 1]!.box.y + boxes[i - 1]!.box.height);
  return boxes.map((b) => b.box);
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Scene (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const wide = width >= 1024;
      const phone = width < 600;

      // Purpose (SB14; 97-P1, 97-Q1): the areas stand as their frame draws them, each tile that has something behind it
      // is there, and no other.
      test('a place with its map', async ({ page }) => {
        await openScene(page, '&placePage=spots&map=shown');
        if (wide) {
          const right = await fromTheTop(page, ['top', 'map', 'marching', 'bottom']);
          const card = await boxOf(page, 'card');
          expect(Math.abs(card.y - right[0]!.y)).toBeLessThanOrEqual(1);
          for (const box of right) expect(box.x).toBeGreaterThan(card.x + card.width);
          // 7 to 5.
          expect(card.width / right[0]!.width).toBeCloseTo(7 / 5, 1);
        } else if (phone) await fromTheTop(page, ['top', 'bottom', 'marching', 'card', 'map']);
        else {
          // 97-U1: the map stands beside the top row, its fourth tile, as high as the others.
          await fromTheTop(page, ['top', 'card', 'marching', 'bottom']);
          const [map, light] = [(await area(page, 'map').locator('.map-tile').boundingBox())!, (await area(page, 'top').getByRole('button', { name: /^Light/ }).boundingBox())!];
          expect(Math.abs(map.y - light.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(map.height - light.height)).toBeLessThanOrEqual(1);
          expect(map.x).toBeGreaterThan(light.x + light.width);
        }
        await expect(area(page, 'top').locator('.raised-tile__word')).toHaveText(['No caller', 'Light']);
        await expect(area(page, 'bottom').locator('.raised-tile__word')).toHaveText(['Quest', 'Adventure', 'Move on']);
        // Three of one size on one line (97-P1, 97-Q1).
        const row = await Promise.all((await allOf(area(page, 'bottom').locator('.raised-tile'), { atLeast: 3 })).map(async (tile) => (await tile.boundingBox())!));
        for (const tile of row) {
          expect(Math.abs(tile.y - row[0]!.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(tile.width - row[0]!.width)).toBeLessThanOrEqual(1);
        }
        await expect(area(page, 'card').getByRole('heading', { name: 'The Drowned Harbour' })).toBeVisible();
        // The old look: no tinted box, no row of facts in the band.
        await expect(page.locator('.time-strip')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(page.locator('.scene-facts')).toHaveCount(0);
        await shot(page, `${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (SB14; 97-P3): the page's ⋯ stands left of the "!" and holds "Edit marching order" only, which opens the
      // list; another tab has no such ⋯.
      test('the ⋯ menu', async ({ page }) => {
        await openScene(page, '&placePage=spots&map=shown');
        // The Scene's ⋯ menu, not the Scene tab.
        // eslint-disable-next-line tome/layout-open-tab
        const more = page.getByRole('button', { name: 'Scene options' });
        const urgent = page.locator('.top-row').getByRole('button', { name: /urgent/i });
        expect((await more.boundingBox())!.x).toBeLessThan((await urgent.boundingBox())!.x);
        await more.click();
        const panel = page.locator('.top-row__scene-menu .more-menu__panel');
        await expect(panel.getByRole('button')).toHaveText(['Edit marching order']);
        await page.screenshot({ path: `test-results/layout-screens/players-scene-menu-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await panel.getByRole('button', { name: 'Edit marching order' }).click();
        await expect(page.getByRole('dialog', { name: 'Marching order' })).toBeVisible();
        await page.keyboard.press('Escape');
        await openTab(page, 'Pack');
        await expect(more).toHaveCount(0);
      });

      // Purpose (#1688; #1663's ruling): before anything of the place is shown the card has its name, on arrival, and none
      // of the book's words of it; no empty box stands beside it, and the tiles are there.
      test('before anything is shown', async ({ page }) => {
        await openScene(page, '&placePage=spot');
        await expect(area(page, 'card').getByRole('heading', { name: '1. The jetty' })).toBeVisible();
        await expect(area(page, 'map')).toBeHidden();
        await expect(area(page, 'card').locator('.book-rows')).toHaveCount(0);
        await expect(page.locator('.players-page')).not.toContainText(/Black piles|mooring ring|weed/i);
        await expect(area(page, 'bottom').getByRole('button', { name: 'Move on' })).toBeVisible();
        await shot(page, `before-shown-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (messy data): a place named at length wraps inside the card, in a split party whose line says who is
      // elsewhere.
      test('a long name, in a split party', async ({ page }) => {
        await openScene(page, '&placePage=spots&name=long&split=1');
        const name = area(page, 'card').locator('.players-place__name');
        await expect(name).toContainText('The Long Stair of the Drowned Customs House');
        const [nameBox, card] = [(await name.boundingBox())!, await boxOf(page, 'card')];
        expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(card.x + card.width + 1);
        await expect(area(page, 'marching')).toContainText('elsewhere');
        await shot(page, `long-split-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose (#1683, "While the page loads, no old row shows for a moment"): from the tap on Scene to the page's draw, no
// frame the browser paints holds the band's old row of facts or the old card of the caller.
for (const width of [1180, 375] as const) {
  test.describe(`the players' Scene as it loads (${width} px)`, () => {
    test.use({ viewport: { width, height: 820 } });
    test('no old row shows for a moment', async ({ page }) => {
      await openCampaign(page, '&placePage=spots&map=shown');
      await page.evaluate(() => {
        const seen: string[] = [];
        (window as unknown as { seen: string[] }).seen = seen;
        const look = () => {
          for (const old of ['.scene-facts', '.caller__banner', '.players-move-on']) if (document.querySelector(old)) seen.push(old);
          requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
      await openTab(page, 'Scene');
      await expect(area(page, 'card').getByRole('heading', { name: 'The Drowned Harbour' })).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
    });
  });
}

// Purpose (sl-2; page 81, 81-1 R): while the rest is due, the time tile under the card reads "Rest due now" after the
// warning sign, with the Rest button on its last line, nothing past the tile's edge.
for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Rest on the players' time tile (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
      test('while the rest is due', async ({ page }) => {
        await page.goto('/layout.html?as=player&restDue=1');
        await page.getByRole('button', { name: /The Weary Causeway/ }).click();
        await openTab(page, 'Scene');
        const tile = page.locator('.players-facts__time');
        await expect(tile).toContainText('Rest due now');
        const rest = tile.getByRole('button', { name: 'Rest', exact: true });
        await expect(rest.locator('svg')).toBeVisible();
        const [restBox, tileBox] = [(await rest.boundingBox())!, (await tile.boundingBox())!];
        expect(restBox.height).toBeGreaterThanOrEqual(44);
        expect(restBox.x + restBox.width).toBeLessThanOrEqual(tileBox.x + tileBox.width + 0.5);
        // Rest is on the time tile only: none by the marching order.
        await expect(area(page, 'marching').getByRole('button', { name: 'Rest', exact: true })).toHaveCount(0);
        await shot(page, `rest-due-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose (K1, K2): a town keeps its built cards, "Places you know" in the place's card and "In town" under it.
for (const width of [1180, 375] as const) {
  test.describe(`the players' town (${width} px)`, () => {
    test.use({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    test('a town', async ({ page }) => {
      await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
      await page.goto('/layout.html?as=player&playersTown=12');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Scene');
      await expect(area(page, 'card').locator('.players-place__tile').getByRole('group', { name: 'Places you know' })).toBeVisible();
      await expect(area(page, 'card').getByRole('heading', { name: 'In town' })).toBeVisible();
      await shot(page, `town-${width}`);
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
