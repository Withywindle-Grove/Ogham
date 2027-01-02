// The lists of shops and services in a town, and the tile of a place that sells something (#2256; docs/specs/town.md, TWN3
// and TWN7; mockups M85, M86, M87, M116 and M118, approved 2026-12-27; the phone's by Claude), in a real browser on the
// layout page's invented lake town (layoutTownPage.ts, layoutTownTrade.ts), at 1180 and 375 px, light and dark. In plain words:
//   * a named row has its number, its name and Move on; a common one its icon, its name and an arrow, and the whole row is
//     the tap, the arrow too; the GM's eyes stand in one row with them and are taps of their own;
//   * Move on has one width in a list, the name keeps its room, and on a phone who is there stands under the name;
//   * one row, 32 rows with long names, the list that waits and the list that could not be read;
//   * offline the list stands, and Move on says why nothing happens;
//   * a place that sells something has a tile across the row, which opens its pop-up;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const GM = '?as=gm&session=running&townPage=town&between=1&trade=some';
const PLAYER = '?as=player&townPage=town&trade=some';

async function open(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-town-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (query.includes('as=player')) await openTab(page, 'Scene');
  await expect(page.locator('.town-page [data-area="actions"] button').first()).toBeVisible();
}
const tile = (page: Page, name: string) => page.locator('.town-page [data-area="actions"]').getByRole('button', { name, exact: true });
const list = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const rows = (page: Page) => page.locator('.town-list .place-row');
async function openList(page: Page, query: string, name: 'Shops' | 'Services', count: number) {
  await open(page, query);
  await tile(page, name).click();
  await expect(rows(page)).toHaveCount(count);
}
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}
/** The Move on buttons of the list: how many widths they have, and how many left edges. */
const moves = (page: Page) => page.locator('.town-list__move').evaluateAll((all) => [(b: DOMRect) => b.width, (b: DOMRect) => b.left].map((of) => new Set(all.map((el) => Math.round(of(el.getBoundingClientRect())))).size));

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`shops and services of a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-trade-${name}-${width}-${scheme}.png` });

      // Purpose (M85): the named shop, then the common ones; a tap on the arrow of a common row opens it, as its name does.
      test('a player’s shops', async ({ page }) => {
        await openList(page, PLAYER, 'Shops', 3);
        await expect(rows(page).first()).toContainText('Hob Garrick’s Forge');
        await expect(rows(page).first().getByRole('button')).toHaveText('Move on');
        await shot(page, 'player-shops');
        await clean(page);
        const row = (await rows(page).last().boundingBox())!;
        await page.mouse.click(row.x + row.width - 12, row.y + row.height / 2);
        await expect(list(page, 'Stores')).toBeVisible();
        await expect(list(page, 'Shops')).toHaveCount(0);
      });

      // Purpose (M86): the inn stands among the services, with the setting's money changer.
      test('a player’s services', async ({ page }) => {
        await openList(page, PLAYER, 'Services', 3);
        await shot(page, 'player-services');
        await clean(page);
        await rows(page).filter({ hasText: 'Money changer' }).getByRole('button').click();
        await expect(list(page, 'Money changer')).toBeVisible();
      });

      // Purpose (twn-11): with two characters the reader's circles are taps in the row, and on a phone they stand under the name.
      test('who is there', async ({ page }) => {
        await openList(page, `${PLAYER}&people=others&own=two`, 'Services', 3);
        const inn = rows(page).filter({ hasText: 'The Drowned Bell' });
        const [name, circles] = [(await inn.locator('.place-row__name').boundingBox())!, (await inn.locator('.town-circles').boundingBox())!];
        if (width === 375) expect(circles.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
        else expect(circles.x).toBeGreaterThanOrEqual(name.x + name.width - 1);
        await shot(page, 'who');
        await clean(page);
      });

      // Purpose (M87): the GM's eye on each row, a tap of its own beside the row's; a common one starts open.
      test('the GM’s shops', async ({ page }) => {
        await openList(page, `${GM}&people=spread`, 'Shops', 3);
        const eye = list(page, 'Shops').getByRole('switch', { name: 'Show players: Hob Garrick’s Forge' });
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await expect(list(page, 'Shops')).toBeVisible();
        await shot(page, 'gm-shops');
        await clean(page);
        await rows(page).filter({ hasText: 'Stores' }).getByRole('button', { name: 'Stores' }).click();
        await expect(list(page, 'Stores')).toBeVisible();
      });

      // Purpose (TWN3, TWN11): the inn's page has two tiles side by side, and Lodgings and food opens the inn's pop-up.
      for (const [who, query] of [['player', PLAYER], ['gm', GM]] as const) {
        test(`the tiles of an inn, for the ${who === 'gm' ? 'GM' : 'player'}`, async ({ page }) => {
          await open(page, query.replace('townPage=town', 'townPage=inn'));
          const tiles = page.locator('.town-page [data-area="actions"] button');
          await expect(tiles).toHaveText(['Services', 'Lodgings and food']);
          const [left, right] = [(await tiles.first().boundingBox())!, (await tiles.last().boundingBox())!];
          expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1);
          expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
          await shot(page, `${who}-inn`);
          await clean(page);
          await tile(page, 'Lodgings and food').click();
          await expect(list(page, 'Lodgings and food')).toBeVisible();
          await shot(page, `${who}-inn-open`);
        });
      }

      test('the GM’s services', async ({ page }) => {
        await openList(page, GM, 'Services', 3);
        const eye = list(page, 'Services').getByRole('switch', { name: 'Show players: Lens reader' });
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        await expect(list(page, 'Services')).toBeVisible();
        await shot(page, 'gm-services');
        await clean(page);
        await rows(page).filter({ hasText: 'Lens reader' }).getByRole('button', { name: 'Lens reader' }).click();
        await expect(list(page, 'Lens reader')).toBeVisible();
      });

      // Purpose: the crowd: every row whole, the names with room, Move on in one line down the list.
      test('many rows with long names', async ({ page }) => {
        await openList(page, `${PLAYER.replace('some', 'many')}&places=many&people=others&own=two`, 'Shops', 30);
        expect(await moves(page)).toEqual([1, 1]);
        const least = await page.locator('.town-list .place-row__name').evaluateAll((all) => Math.min(...all.map((el) => el.getBoundingClientRect().width)));
        expect(least).toBeGreaterThanOrEqual(110);
        await shot(page, 'many');
        await clean(page);
        await rows(page).last().scrollIntoViewIfNeeded();
        await shot(page, 'many-end');
      });

      test('the GM’s many rows with long names', async ({ page }) => {
        await openList(page, `${GM.replace('some', 'many')}&places=many&people=crowd`, 'Services', 21);
        await expect(page.locator('.town-list .eye-toggle')).toHaveCount(21);
        expect(await moves(page)).toEqual([1, 1]);
        // Beside the eye the narrowest name still holds its longest word: "Bargemen's" is about 92 px.
        const least = await page.locator('.town-list .place-row__name').evaluateAll((all) => Math.min(...all.map((el) => el.getBoundingClientRect().width)));
        expect(least).toBeGreaterThanOrEqual(94);
        await shot(page, 'gm-many');
        await clean(page);
      });

      test('one row', async ({ page }) => {
        await openList(page, `${PLAYER.replace('some', 'one')}&offers=none`, 'Shops', 1);
        await shot(page, 'one');
        await clean(page);
      });

      // Purpose (M118, M116): the names got no answer; Try again reads them, and grey bars stand until they come.
      test('a list that could not be read, then waits', async ({ page }) => {
        await open(page, `${PLAYER}&trip=1&read=names`);
        await tile(page, 'Shops').click();
        await expect(list(page, 'Shops').getByText('Couldn’t read the shops. Check your connection and try again.')).toBeVisible();
        await shot(page, 'unread');
        await clean(page);
        await page.evaluate(() => Object.assign(window, { __namesWait: true }));
        await list(page, 'Shops').getByRole('button', { name: 'Try again' }).click();
        await expect(list(page, 'Shops').getByRole('status', { name: 'Reading the shops' })).toBeVisible();
        await shot(page, 'waits');
        await clean(page);
      });

      // Purpose: offline the names that the device has still stand; Move on says why nobody goes, and changes nothing.
      test('offline', async ({ page, context }) => {
        await openList(page, PLAYER, 'Shops', 3);
        await context.setOffline(true);
        await rows(page).first().getByRole('button').click();
        await expect(page.getByText('You’re offline. Move on when you’re back.')).toBeVisible();
        await expect(rows(page)).toHaveCount(3);
        await shot(page, 'offline');
        await clean(page);
      });

      // Purpose: when everybody stands at the place, Move on says so.
      test('the GM’s Move on to where they are', async ({ page }) => {
        await openList(page, `${GM}&people=crowd`, 'Services', 3);
        await list(page, 'Services').getByRole('button', { name: /^Move on/ }).click();
        await expect(page.getByText('They are there already.')).toBeVisible();
        await shot(page, 'gm-already');
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (twn-19): the GM's Move on takes everybody and opens the place.
      test('the GM’s Move on', async ({ page }) => {
        await openList(page, GM, 'Shops', 3);
        await list(page, 'Shops').getByRole('button', { name: /^Move on/ }).click();
        await expect(page.getByText('Sparks fall into the lake through a hole in the floor.')).toBeVisible();
        await expect(list(page, 'Shops')).toHaveCount(0);
        await shot(page, 'gm-went');
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: with no character in the town Move on says so, and the list stands.
      test('the GM’s Move on with nobody to move', async ({ page }) => {
        await openList(page, `${GM}&people=none`, 'Shops', 3);
        await list(page, 'Shops').getByRole('button', { name: /^Move on/ }).click();
        await expect(page.getByText('No character is in this town.')).toBeVisible();
        await shot(page, 'gm-nobody');
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: on an expedition the GM's Move on takes the party as one; offline it says why nobody goes.
      test('the GM’s Move on on an expedition', async ({ page, context }) => {
        await openList(page, GM.replace('&between=1', ''), 'Shops', 3);
        const move = list(page, 'Shops').getByRole('button', { name: /^Move on/ });
        await context.setOffline(true);
        await move.click();
        await expect(page.getByText('You’re offline. Move on when you’re back.')).toBeVisible();
        await shot(page, 'gm-offline');
        expect(await layoutProblems(page)).toEqual([]);
        await context.setOffline(false);
        await page.keyboard.press('Escape');
        await move.click();
        await expect(page.getByText('Sparks fall into the lake through a hole in the floor.')).toBeVisible();
      });

      // Purpose: on an expedition a player's Move on says that the party moves together.
      test('a player’s Move on on an expedition', async ({ page }) => {
        await open(page, `${PLAYER}&trip=1`);
        await tile(page, 'Services').click();
        await list(page, 'Services').getByRole('button', { name: /^Move on/ }).first().click();
        await expect(page.getByText('The party moves together on an expedition.')).toBeVisible();
        await shot(page, 'together');
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (TWN3): the smithy's page has one tile across the row, and no Shops or Services; it opens the shop.
      test('the tile of a place that sells something', async ({ page }) => {
        await open(page, PLAYER.replace('townPage=town', 'townPage=trade'));
        await expect(page.locator('.town-page [data-area="actions"] button')).toHaveCount(1);
        await shot(page, 'place');
        await clean(page);
        await tile(page, 'Shop').click();
        await expect(list(page, '5. Hob Garrick’s Forge')).toBeVisible();
        await shot(page, 'place-shop');
        await clean(page);
      });
    });
  }
}
