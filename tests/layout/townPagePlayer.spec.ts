// A player's page of a town (#2248; docs/specs/town.md, TWN3; mockups M56, M57, M84, M107, M110, M112, M115, M117 and M120,
// approved 2026-12-27; the phone's by Claude), in a real browser on the layout page's invented lake town
// (layoutTownPage.ts), at 1180, 820 and 375 px, light and dark. What it checks, in plain words:
//   * wide, the card at the left, and at the right the map, Shops and Services, and the full tiles, one under another;
//     narrower, the map, the action tiles, the card, the full tiles;
//   * the full tiles have one look and no icon; nine of them, one with a long name, hold, and none scrolls inside;
//   * a place in the town has its own words and no Shops or Services; a town with nothing open has its name alone;
//   * with nothing to buy and no map the grey tiles say so in a pop-up; offline a mark stands over the card;
//   * while the place is read, and when it can't be, the page says so;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { TOWN_PINS } from '../../src/testing/layoutTownMap.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openTown(page: Page, extra = 'town', as = 'player', picture = 'src/gallery/invented-harbour-map.svg') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: picture, contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=${as}&townPage=${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, as === 'player' ? 'Scene' : 'Players');
  if (as === 'gm') await page.getByRole('button', { name: /^Open Wren of the Lantern Wardens’ scene$/ }).click();
  await expect(page.locator('.town-page--player')).toBeVisible();
}
const box = async (page: Page, area: string) => (await page.locator(`.town-page__area[data-area="${area}"]`).boundingBox())!;
const words = (page: Page) => page.locator('.town-page .raised-tile__word');
const titles = (page: Page) => page.locator('.book-tile__title');

async function clean(page: Page) {
  expect(await words(page).evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
  expect(await page.locator('.book-tile, .book-tile__words').evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== 'visible').length)).toBe(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 820, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a player's page of a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme });
      const wide = width >= 1024;
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-player-${name}-${width}-${scheme}.png`, fullPage: true });

      // Purpose (M57, M84): each area stands where its picture draws it; the tiles have one look, with no icon (L1).
      test('the town', async ({ page }) => {
        await openTown(page);
        await expect(page.locator('.town-page__map .map-tile img')).toBeVisible();
        await expect(words(page)).toHaveText(['Shops', 'Services']);
        await expect(titles(page)).toHaveText(['Anselm Pike', 'The Tallow Hands', 'Drawn bridges']);
        await expect(page.locator('.book-tile__icon')).toHaveCount(0);
        await expect(page.locator('.book-tile__fold[aria-expanded="true"]')).toHaveCount(0);
        const [top, actions, card, tiles] = [await box(page, 'top'), await box(page, 'actions'), await box(page, 'card'), await box(page, 'tiles')];
        const order = wide ? [top, actions, tiles] : [top, actions, card, tiles];
        for (const [i, area] of order.entries()) if (i > 0) expect(area.y).toBeGreaterThanOrEqual(order[i - 1]!.y + order[i - 1]!.height - 0.5);
        if (wide) expect(top.x).toBeGreaterThan(card.x + card.width);
        await shot(page, 'town');
        await clean(page);
        await page.getByRole('button', { name: 'Drawn bridges' }).click();
        await expect(page.getByText('After the second bell a crossing costs 1 herring or a song.')).toBeVisible();
        await shot(page, 'tile-open');
        await clean(page);
      });

      // Purpose (TWN14, #2751): one who stays while the party is away keeps the town's map in its place, and it opens with
      // the town's places on it.
      test('the town of one who stays', async ({ page }) => {
        await openTown(page, 'town&trip=stays&places=many&key=open', 'player', 'src/gallery/invented-town-map.svg');
        const map = page.locator('.town-page__map .map-tile');
        await expect(map.locator('img')).toBeVisible();
        await expect(words(page)).toHaveText(['Shops', 'Services']);
        await shot(page, 'stays');
        await clean(page);
        await page.locator('.town-page__map').getByRole('button').first().click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Move on' })).toBeVisible();
        // A tap on a number of the map picks that place in the key: the spots came too.
        const picture = page.locator('.map-picture__img[data-ready]');
        await expect(picture).toBeVisible();
        const [at, pin] = [(await picture.boundingBox())!, TOWN_PINS.find((p) => p.locationId === 'lake-place-1')!];
        await page.mouse.click(at.x + (pin.x / 100) * at.width, at.y + (pin.y / 100) * at.height);
        await expect(page.locator('.place-row--picked')).toContainText('Lantern Square');
        await expect(page.locator('.town-ring')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/town-player-stays-map-${width}-${scheme}.png` });
        await clean(page);
      });

      // Purpose (#2249): nine tiles hold, one with a name of three lines, all open too.
      test('nine full tiles', async ({ page }) => {
        await openTown(page, 'town&tiles=many&name=long');
        await expect(titles(page)).toHaveCount(9);
        for (const fold of await allOf(page.locator('.book-tile__fold[aria-expanded]'), { atLeast: 9 })) await fold.click();
        await expect(page.locator('.book-tile__fold[aria-expanded="false"]')).toHaveCount(0);
        await page.evaluate(() => window.scrollTo(0, 0));
        await shot(page, 'nine-tiles');
        await clean(page);
      });

      // Purpose (M56): an inn and a trade's place: their own words, a tile for each thing they offer (#2256); the town's map stays.
      test('an inn, and a trade’s place', async ({ page }) => {
        await openTown(page, 'inn');
        await expect(page.getByRole('heading', { name: '3. The Drowned Bell' })).toBeVisible();
        await expect(page.locator('.town-page__map .map-tile img')).toBeVisible();
        await expect(words(page)).toHaveText(['Services', 'Lodgings and food']);
        await expect(titles(page)).toHaveText(['Widow Tamsel']);
        await expect(page.locator('.book-tile__arrow')).toHaveCount(0);
        await shot(page, 'inn');
        await clean(page);
        await openTown(page, 'trade');
        await expect(words(page)).toHaveText(['Shop']);
        await expect(titles(page)).toHaveText(['Hob Garrick', 'A promise in iron']);
        await shot(page, 'trade');
        await clean(page);
      });

      // Purpose (TWN2, r27; M56's line over the name): the town's name leads from the inn to the town's own page and its two
      // lists; Back gives the inn again.
      test('back to the town from an inn', async ({ page }) => {
        await openTown(page, 'inn');
        await page.getByRole('navigation', { name: 'Where it sits' }).getByRole('button', { name: 'Sallowmere' }).click();
        await expect(page.getByRole('heading', { name: 'Sallowmere' })).toBeVisible();
        await expect(words(page)).toHaveText(['Shops', 'Services']);
        await shot(page, 'town-from-inn');
        await clean(page);
        await page.getByRole('button', { name: 'Back to the Scene' }).click();
        await expect(page.getByRole('heading', { name: '3. The Drowned Bell' })).toBeVisible();
      });

      // Purpose (L1, L5, M110, M112): the name alone; grey tiles that say what the player knows, never what there is.
      test('nothing open', async ({ page }) => {
        await openTown(page, 'town&open=none');
        await expect(words(page)).toHaveText(['Map', 'Shops', 'Services']);
        await expect(page.locator('.players-place')).toHaveText('Sallowmere');
        await expect(titles(page)).toHaveCount(0);
        await shot(page, 'nothing');
        await clean(page);
        // Forced: Playwright takes `aria-disabled` for a button that can't be tapped; a person's tap lands.
        await page.getByRole('button', { name: 'Services', exact: true }).click({ force: true });
        await expect(page.getByText('You know of no services here.')).toBeVisible();
        await shot(page, 'grey-tap');
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (M107, twn-16, twn-18): no map gives Places where a place is known; no shop and no service is known.
      test('no map; no shops and no services', async ({ page }) => {
        await openTown(page, 'town&map=none');
        await expect(words(page)).toHaveText(['Places', 'Shops', 'Services']);
        await shot(page, 'no-map');
        await clean(page);
        await openTown(page, 'town&offers=none');
        await expect(words(page)).toHaveText(['Shops', 'Services']);
        await expect(page.locator('.town-page .raised-tile--unavailable')).toHaveCount(2);
        await shot(page, 'no-offers');
        await clean(page);
      });

      // Purpose (M115, M117, M120): grey blocks while the place is read; the band where it can't be; the mark offline.
      test('loading, not read, and offline', async ({ page, context }) => {
        await openTown(page, 'town&read=wait');
        await expect(page.getByLabel('Loading where you are')).toBeAttached();
        await expect(page.locator('.town-page__waiting > *')).toHaveCount(3);
        await shot(page, 'loading');
        await clean(page);
        await openTown(page, 'town&trip=1&viewScene=1&read=fail', 'gm');
        await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t read this place.' })).toBeVisible();
        await shot(page, 'not-read');
        await clean(page);
        await openTown(page);
        await expect(page.locator('.town-page__map .map-tile img')).toBeVisible();
        await context.setOffline(true);
        await expect(page.locator('.offline-mark')).toHaveText('Offline');
        await expect(page.getByText('Net menders, bargemen and glass blowers', { exact: false })).toBeVisible();
        await shot(page, 'offline');
        await clean(page);
      });
    });
  }
}
