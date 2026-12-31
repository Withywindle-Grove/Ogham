// The last parts of a town's pages (docs/specs/town.md, TWN9, TWN11 and TWN14; mockups M63, M64, M126 and M128, approved
// 2026-12-27; the phone's by Claude; the player's Suggest a place is our reading of them), in a real browser on the layout
// page's invented lake town (layoutTownPage.ts, layoutTownNotices.ts), at 1180 and 375 px, light and dark. In plain words:
//   * a road's page has one filled tile under the top row, as wide as it: Start expedition for the GM, Suggest a place for a
//     player who stands there;
//   * the foot of the big map and of Places: the GM's Start expedition, quiet; a player's Suggest a place at the left of Move
//     on, both of one size;
//   * the resting and the waking tile stand over the card, on a phone first of all;
//   * the GM's notice of an ask for a service holds with long words, and its tap opens the answer;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const GM = '?as=gm&session=running&between=1&townPage=';
const PLAYER = '?as=player&townPage=';
const [START, SUGGEST] = ['Start expedition', 'Suggest a place'];

async function open(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-town-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (query.includes('as=player')) await openTab(page, 'Scene');
  await expect(page.locator('.town-page')).toBeVisible();
}
async function openMap(page: Page, query: string) {
  await open(page, query);
  await page.locator('.town-page__map .map-tile__open').click();
  await expect(page.locator('.map-picture__img[data-ready]')).toBeVisible();
}
const openPlaces = (page: Page) => page.getByRole('button', { name: 'Places', exact: true }).click();
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const area = async (page: Page, name: string) => (await page.locator(`.town-page__area[data-area="${name}"]`).boundingBox())!;
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the last parts of a town's pages (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-ways-${name}-${width}-${scheme}.png` });

      /** The one tile of a road's page: under the top row, as wide as it. */
      async function roadTile(page: Page, word: string) {
        const tile = button(page, word);
        await expect(tile).toBeVisible();
        const [at, top] = [(await tile.boundingBox())!, await area(page, 'top')];
        expect(at.y).toBeGreaterThanOrEqual(top.y + top.height - 0.5);
        expect(Math.abs(at.width - top.width)).toBeLessThanOrEqual(1);
        return tile;
      }

      // Purpose (M63): the GM's tile, and the ⋯ menu's own sheet behind it.
      test('the GM’s page of a road', async ({ page }) => {
        await open(page, `${GM}road`);
        const tile = await roadTile(page, START);
        await expect(button(page, 'Move all here')).toHaveClass(/button-secondary/);
        await shot(page, 'gm-road');
        await clean(page);
        await tile.click();
        await expect(page.getByRole('dialog', { name: START })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Who goes' })).toBeVisible();
        await shot(page, 'gm-road-sheet');
      });

      // Purpose (M64): the foot of the map is Start expedition alone, quiet; the map closes before the sheet opens.
      test('the GM’s big map', async ({ page }) => {
        await openMap(page, `${GM}town&places=many&people=spread&key=open`);
        const start = button(page, START);
        await expect(start).toHaveClass(/button-secondary/);
        await expect(page.locator('.dialog__actions button')).toHaveCount(1);
        await expect(start).toBeInViewport({ ratio: 1 });
        await shot(page, 'gm-map');
        await clean(page);
        await start.click();
        await expect(page.getByRole('dialog', { name: START })).toBeVisible();
        await expect(page.locator('.map-picture__img')).toHaveCount(0);
      });

      // Purpose (M108, M64): with no map the list has the same foot.
      test('the GM’s Places', async ({ page }) => {
        await open(page, `${GM}town&places=many&map=none`);
        await openPlaces(page);
        await expect(button(page, START)).toBeInViewport({ ratio: 1 });
        await shot(page, 'gm-places');
        await clean(page);
      });

      // Purpose (TWN14, our reading of M63): the player's tile, and M74 behind it.
      test('a player’s page of a road', async ({ page }) => {
        await open(page, `${PLAYER}road`);
        const tile = await roadTile(page, SUGGEST);
        await shot(page, 'player-road');
        await clean(page);
        await tile.click();
        await expect(page.getByRole('dialog', { name: SUGGEST }).getByRole('button', { name: 'Suggest', exact: true })).toBeVisible();
        await shot(page, 'player-road-sheet');
      });

      // Purpose (our reading of M64 and M55): Suggest a place at the left, quiet; Move on at the right, filled; of one size.
      test('a player’s big map', async ({ page }) => {
        await openMap(page, `${PLAYER}town&places=many&people=spread&key=open`);
        const [suggest, move] = [button(page, SUGGEST), button(page, 'Move on')];
        await expect(suggest).toHaveClass(/button-secondary/);
        const [a, b] = [(await suggest.boundingBox())!, (await move.boundingBox())!];
        expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1);
        expect(a.y).toBe(b.y);
        expect(b.x).toBeGreaterThan(a.x);
        // A row of the key with a circle is as high as one without (#2250).
        const height = (row: Element) => Math.round(row.getBoundingClientRect().height);
        const [withCircle, rows] = [{ has: page.locator('.town-circle') }, page.locator('.town-rows .place-row')];
        const plain = await rows.filter({ hasNot: withCircle.has }).first().evaluate(height);
        for (const row of await allOf(rows.filter(withCircle), { atLeast: 1 })) expect(await row.evaluate(height)).toBe(plain);
        await shot(page, 'player-map');
        await clean(page);
      });

      // Purpose (M126): over the card; on a phone it is the first thing of the page. The other tiles stay.
      test('a player who rests', async ({ page }) => {
        await open(page, `${PLAYER}inn&rest=resting`);
        const tile = page.getByRole('group', { name: /^You rest until dawn, day / });
        await expect(tile).toBeVisible();
        const [at, card] = [(await tile.boundingBox())!, (await page.locator('.players-page__card').first().boundingBox())!];
        expect(at.y + at.height).toBeLessThanOrEqual(card.y);
        expect(Math.abs(at.x - card.x)).toBeLessThanOrEqual(1);
        if (width === 375) expect(at.y).toBeLessThan((await area(page, 'top')).y);
        await shot(page, 'player-rests');
        await clean(page);
      });

      // Purpose (M128): what the night and the day gave, over the card.
      test('a player who wakes', async ({ page }) => {
        await open(page, `${PLAYER}inn&rest=waking`);
        await expect(page.getByRole('region', { name: 'You wake rested' })).toBeVisible();
        await shot(page, 'player-wakes');
        await clean(page);
      });

      // Purpose (TWN9): a tile for each ask; a tap opens the answer.
      test('the GM’s notices of asks for a service', async ({ page }) => {
        await open(page, `${GM}inn&asks=two`);
        const asks = page.locator('.town-page .notice-tile--gm');
        await expect(asks).toHaveCount(2);
        await shot(page, 'gm-asks');
        await clean(page);
        await page.getByRole('button', { name: /^Wren .* asks at The Drowned Bell for a map copied\.$/ }).click();
        await expect(page.getByRole('dialog', { name: 'A map copied' })).toBeVisible();
        await expect(page.getByRole('dialog', { name: 'A map copied' }).getByRole('textbox', { name: /perch/ })).toHaveValue('2');
        await shot(page, 'gm-ask-answer');
        await clean(page);
      });

      // Purpose: long words of a player's own break, and ✕ keeps its place.
      test('an ask in long words', async ({ page }) => {
        await open(page, `${GM}inn&asks=long`);
        await expect(page.locator('.town-page .notice-tile--gm')).toHaveCount(1);
        await shot(page, 'gm-ask-long');
        await clean(page);
      });
    });
  }
}
