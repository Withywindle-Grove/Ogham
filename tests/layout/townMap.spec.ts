// The big map of a town, its key, Places and "Move all here" (#2250; docs/specs/town.md, TWN5; mockups M54, M55, M106 to
// M108, M111, M119 and M139, approved 2026-12-27 and 2026-12-28; the phone's by Claude), in a real browser on the layout
// page's invented lake town (layoutTownPage.ts, layoutTownMap.ts), at 1180 and 375 px, light and dark. In plain words:
//   * a tap on a number of the picture picks its place for a player, and opens its page for the GM; the key's row is marked
//     and a ring stands round the number;
//   * a tap on the player's own circle picks that character, and picks no place;
//   * with the key shut the picture stands alone, and a number they cannot name says "You don't know this place yet.";
//   * with a picture that failed the key and Move on stand;
//   * 21 places and nine circles at one place hold: no two circles overlap, each is whole on the picture and 44 px;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { TOWN_PINS } from '../../src/testing/layoutTownMap.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const GM = '?as=gm&session=running&townPage=town&between=1&places=many&people=spread';
const PLAYER = '?as=player&townPage=town&places=many&people=spread&own=two';

async function open(page: Page, query: string, picture: 'comes' | 'fails' = 'comes') {
  await page.route('https://files.example/**', (route) => (picture === 'comes' ? route.fulfill({ path: 'src/gallery/invented-town-map.svg', contentType: 'image/svg+xml' }) : route.fulfill({ status: 404, body: '' })));
  await page.goto(`/layout.html${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (query.includes('as=player')) await openTab(page, 'Scene');
  await expect(page.locator('.town-page')).toBeVisible();
}
/** Opens the big map, its picture there. */
async function openMap(page: Page, query: string) {
  await open(page, query);
  await page.locator('.town-page__map .map-tile__open').click();
  await expect(page.locator('.map-picture__img[data-ready]')).toBeVisible();
}
const openPlaces = (page: Page) => page.getByRole('button', { name: 'Places', exact: true }).click();
const rows = (page: Page) => page.locator('.town-rows .place-row');
/** Where the number of a place stands on the screen, as a share of the picture. */
async function spot(page: Page, id: string) {
  const pin = TOWN_PINS.find((p) => p.locationId === id)!;
  const box = (await page.locator('.map-picture__img').boundingBox())!;
  return { x: box.x + (pin.x / 100) * box.width, y: box.y + (pin.y / 100) * box.height };
}
const tapSpot = async (page: Page, id: string) => {
  const at = await spot(page, id);
  await page.mouse.click(at.x, at.y);
};
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the big map of a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-map-${name}-${width}-${scheme}.png` });

      // Purpose (M54, twn-57): the GM's map with its two eyes and no Move on; a tap on a number opens that place's page.
      test('the GM’s map', async ({ page }) => {
        await openMap(page, `${GM}&key=open`);
        await expect(rows(page)).toHaveCount(21);
        await expect(page.getByRole('switch', { name: 'The names in the key shown to the players' })).toHaveAttribute('aria-checked', 'true');
        await expect(page.getByRole('switch', { name: 'The map shown to the players' })).toHaveAttribute('aria-checked', 'false');
        await expect(page.locator('.dialog').getByRole('button', { name: 'Move on' })).toHaveCount(0);
        await expect(page.locator('.town-circle--on-map').first()).toBeVisible();
        await shot(page, 'gm');
        await clean(page);
        // Not number 1: on the phone the map's eye stands over it, and its row in the key is the way there.
        await tapSpot(page, 'lake-place-2');
        await expect(page.getByRole('heading', { name: '2. The Salt Steps' })).toBeVisible();
        await expect(page.locator('.dialog')).toHaveCount(0);
      });

      // Purpose (M55): a tap on a number picks the place: its row is marked, a ring stands round it; a tap on an own
      // circle picks the character; Move on takes that one there.
      test('a player’s map', async ({ page }) => {
        await openMap(page, `${PLAYER}&key=open`);
        await tapSpot(page, 'lake-place-1');
        await expect(page.locator('.place-row--picked')).toContainText('Lantern Square');
        const [ring, at] = [(await page.locator('.town-ring').boundingBox())!, await spot(page, 'lake-place-1')];
        expect(Math.abs(ring.x + ring.width / 2 - at.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(ring.y + ring.height / 2 - at.y)).toBeLessThanOrEqual(1);
        const own = page.locator('.map-picture').getByRole('button', { name: 'Ash of the Reeds' });
        await own.click();
        await expect(own).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('.place-row--picked')).toContainText('Lantern Square');
        await shot(page, 'player');
        await clean(page);
        await page.getByRole('button', { name: 'Move on' }).click();
        await expect(page.locator('.dialog')).toHaveCount(0);
        await page.locator('.town-page__map .map-tile__open').click();
        await expect(rows(page).first().getByRole('button', { name: 'Ash of the Reeds' })).toBeVisible();
        await expect(rows(page).first().locator('.town-circle')).toHaveCount(1);
      });

      // Purpose (M55): Move on with nothing picked says what to do first, in the book's face as the rest of the page.
      test('Move on with no place picked', async ({ page }) => {
        await openMap(page, `${PLAYER}&key=open`);
        await page.getByRole('button', { name: 'Move on' }).click();
        await expect(page.getByText('Pick a place first.')).toBeVisible();
        await expect(page.getByText('Pick a place first.')).toHaveCSS('font-family', /Bitter/);
        await shot(page, 'pick-first');
        await clean(page);
      });

      // Purpose (M111, L3): with the key shut the picture stands alone; a place not named says so, a named one is picked.
      test('the map without its key', async ({ page }) => {
        await openMap(page, PLAYER);
        await expect(rows(page)).toHaveCount(0);
        await tapSpot(page, 'lake-inn');
        await expect(page.locator('.town-ring')).toBeVisible();
        await shot(page, 'no-key');
        await clean(page);
        await tapSpot(page, 'lake-place-1');
        await expect(page.getByText('You don’t know this place yet.')).toBeVisible();
        await shot(page, 'not-known');
        await clean(page);
      });

      // Purpose (M119): the picture failed: the key and Move on stand beside the words and Try again.
      test('a picture that failed', async ({ page }) => {
        await open(page, `${PLAYER}&key=open`, 'fails');
        await page.getByRole('button', { name: /The map’s picture couldn’t load/ }).click();
        await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
        await page.locator('.town-rows').getByRole('button', { name: /Lantern Square/ }).click();
        await expect(page.locator('.place-row--picked')).toHaveCount(1);
        await shot(page, 'failed');
        await clean(page);
      });

      // Purpose (the ticket's crowd): 21 places, nine circles at one: whole on the picture, 44 px, no two over each other.
      test('nine circles at one place', async ({ page }) => {
        await openMap(page, '?as=player&townPage=town&places=many&people=crowd&key=open');
        const circles = page.locator('.town-circle--on-map');
        await expect(circles).toHaveCount(9);
        const frame = (await page.locator('.map-picture').boundingBox())!;
        const boxes = await circles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }));
        for (const [i, a] of boxes.entries()) {
          expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(44);
          expect(a.x).toBeGreaterThanOrEqual(frame.x - 1);
          expect(a.y).toBeGreaterThanOrEqual(frame.y - 1);
          expect(a.x + a.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
          expect(a.y + a.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
          for (const b of boxes.slice(i + 1)) expect(Math.abs(a.x - b.x) >= 43.5 || Math.abs(a.y - b.y) >= 43.5).toBe(true);
        }
        const name = rows(page).filter({ hasText: 'The Drowned Bell' }).locator('.place-row__name');
        expect(await name.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(80);
        await shot(page, 'crowd');
        await clean(page);
      });

      // Purpose (M106, M107): with no map a player's list, each place by its number, with Move on.
      test('a player’s Places', async ({ page }) => {
        await open(page, `${PLAYER}&key=open&map=none`);
        await openPlaces(page);
        await expect(rows(page)).toHaveCount(21);
        await page.locator('.town-rows').getByRole('button', { name: /The Salt Steps/ }).click();
        await expect(page.locator('.place-row--picked')).toContainText('The Salt Steps');
        await shot(page, 'places-player');
        await clean(page);
      });

      // Purpose (#2843): while the names are read again the list shows the loading lines, and no row.
      test('a player’s Places while the names are read again', async ({ page }) => {
        await open(page, `${PLAYER}&map=none&read=again`);
        await openPlaces(page);
        await expect(rows(page).first()).toBeVisible();
        // The network coming back is always a new read (src/core/comingBack.ts).
        await page.evaluate(() => ['offline', 'online'].forEach((event) => window.dispatchEvent(new Event(event))));
        await expect(page.getByRole('status', { name: 'Reading the places here' })).toBeVisible();
        await expect(rows(page)).toHaveCount(0);
        await shot(page, 'places-player-loading');
        await clean(page);
      });

      // Purpose (#2842; Francis, 2 Jan 2027, the picture): the map's eye open and nothing shown: one line over the foot.
      test('the GM’s map that players do not have yet', async ({ page }) => {
        await openMap(page, `${GM}&open=none`);
        const words = page.getByText('Players get this map once you show them a paragraph of the town.');
        await expect(words).toHaveCount(0);
        await page.getByRole('switch', { name: 'The map shown to the players' }).click();
        await expect(words).toBeVisible();
        await shot(page, 'map-not-held');
        await clean(page);
      });

      // Purpose (#2842): on an expedition the foot has no Start expedition, so the line stands there alone.
      test('the GM’s map that players do not have yet, on an expedition', async ({ page }) => {
        await openMap(page, '?as=gm&session=running&townPage=town&places=many&open=none');
        await page.getByRole('switch', { name: 'The map shown to the players' }).click();
        await expect(page.getByText('Players get this map once you show them a paragraph of the town.')).toBeVisible();
        await shot(page, 'map-not-held-expedition');
        await clean(page);
      });

      // Purpose (M108): the GM's list has an eye on each row, and no Move on.
      test('the GM’s Places', async ({ page }) => {
        await open(page, `${GM}&map=none`);
        await openPlaces(page);
        const eye = page.getByRole('switch', { name: 'Show players: The Salt Steps' });
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await expect(page.locator('.town-rows .eye-toggle')).toHaveCount(21);
        await shot(page, 'places-gm');
        await clean(page);
      });

      // Purpose (#2098): on an expedition the first name opens the town to the party, and a line with Undo says so.
      test('the first eye in the GM’s Places', async ({ page }) => {
        await open(page, '?as=gm&session=running&townPage=town&places=many&map=none');
        await openPlaces(page);
        await page.getByRole('switch', { name: 'Show players: The Salt Steps' }).click();
        await expect(page.getByText('Shown: Sallowmere and The Salt Steps')).toBeVisible();
        await shot(page, 'eye-opens-town');
        await clean(page);
      });

      // Purpose: an eye that the database refuses says why, and stays shut.
      test('an eye in the GM’s Places that is refused', async ({ page }) => {
        await open(page, '?as=gm&session=running&townPage=town&places=many&map=none&refuse=1');
        await openPlaces(page);
        const eye = page.getByRole('switch', { name: 'Show players: The Salt Steps' });
        await eye.click();
        await expect(page.getByText('That row isn’t in this place any more.')).toBeVisible();
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        await shot(page, 'eye-refused');
        await clean(page);
      });

      // Purpose (M139, twn-65): on a place's page a circle for each who is elsewhere, and the button's words follow the pick.
      test('"Move all here"', async ({ page }) => {
        await open(page, `${GM}&map=none`);
        await openPlaces(page);
        await rows(page).getByRole('button', { name: /Lantern Square/ }).click();
        await expect(page.getByRole('button', { name: 'Move all here' })).toBeVisible();
        await shot(page, 'move-all');
        await clean(page);
        await page.locator('.town-here .town-circle').first().click();
        await expect(page.getByRole('button', { name: 'Move 1 here' })).toBeVisible();
        await shot(page, 'move-picked');
        await clean(page);
      });
    });
  }
}
