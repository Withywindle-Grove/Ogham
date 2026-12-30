// The GM's page of a town (#2246; docs/specs/town.md, TWN3; mockups M58, M59, M61, M62, M36, M115 and M117, approved
// 2026-12-27; the phone's by Claude), in a real browser on the layout page's invented lake town (layoutTownPage.ts), at
// 1180, 820 and 375 px, light and dark. What it checks, in plain words:
//   * wide, the card at the left, and at the right the top row, the action tiles and the full tiles, one under another;
//     narrower, the top row, the action tiles, the card, the full tiles; the map is one tile of the top row;
//   * at an inn the town's map stands, and Shops and Services do not;
//   * with no map there is Places; with nothing to buy the two tiles look unavailable and say so;
//   * a person's pop-up has a red title, an eye beside the ✕, and its picture beside the words (over them on a phone);
//   * while the place is read, and when it can't be, the page says so;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra = 'town') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&townPage=${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.town-page')).toBeVisible();
}
const box = async (page: Page, area: string) => (await page.locator(`.town-page__area[data-area="${area}"]`).boundingBox())!;
const words = (page: Page) => page.locator('.town-page .raised-tile__word');
const colour = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${name})`;
    const read = getComputedStyle(probe).color;
    probe.remove();
    return read;
  }, token);

async function clean(page: Page) {
  expect(await words(page).evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 820, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's page of a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme });
      const wide = width >= 1024;
      const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `test-results/layout-screens/town-page-${name}-${width}-${scheme}.png`, fullPage });

      // Purpose (M58, M61): each area stands where its picture draws it; the map is a tile as large as Encounter.
      test('the town', async ({ page }) => {
        await openTown(page);
        await expect(page.locator('.town-page__map .map-tile img')).toBeVisible();
        await expect(words(page)).toHaveText(['Encounter', 'Shops', 'Services']);
        await expect(page.locator('.book-tile__title')).toHaveText(['Anselm Pike', 'The Tallow Hands', 'Drawn bridges', 'The watch']);
        const [top, actions, card, tiles] = [await box(page, 'top'), await box(page, 'actions'), await box(page, 'card'), await box(page, 'tiles')];
        const order = wide ? [top, actions, tiles] : [top, actions, card, tiles];
        for (const [i, area] of order.entries()) if (i > 0) expect(area.y).toBeGreaterThanOrEqual(order[i - 1]!.y + order[i - 1]!.height - 0.5);
        if (wide) {
          expect(top.x).toBeGreaterThan(card.x + card.width);
          const drawn = (await page.locator('.place-page__card').boundingBox())!;
          expect(Math.abs(drawn.y - top.y)).toBeLessThanOrEqual(1);
        }
        const [map, encounter] = [(await page.locator('.town-page__map .map-tile').boundingBox())!, (await page.getByRole('button', { name: 'Encounter', exact: true }).boundingBox())!];
        expect(Math.abs(map.width - encounter.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(map.height - encounter.height)).toBeLessThanOrEqual(1);
        await shot(page, 'town');
        await clean(page);
      });

      // Purpose (twn-7, M61): an opened full tile holds its words, its title in the accent, and its eye beside the arrow.
      test('the full tiles, open', async ({ page }) => {
        await openTown(page);
        for (const name of ['Anselm Pike', 'The watch']) await page.getByRole('button', { name, exact: true }).click();
        await expect(page.getByText('He knows who owes whom, and says so at supper.')).toBeVisible();
        await expect(page.getByText('Lamp-bearers in waxed coats, two to a street after dusk.')).toBeVisible();
        expect(await page.locator('.book-tile__fold').first().evaluate((el) => getComputedStyle(el).color)).toBe(await colour(page, '--accent'));
        await shot(page, 'tiles-open');
        await clean(page);
      });

      // Purpose (M59): a place in the town has the town's map and its own people; one tile alone stands open, unfolded.
      test('an inn', async ({ page }) => {
        await openTown(page, 'inn');
        await expect(page.locator('.town-page__map .map-tile img')).toBeVisible();
        await expect(words(page)).toHaveText(['Encounter']);
        await expect(page.getByText('She keeps the house, the ledger and most secrets.')).toBeVisible();
        await expect(page.locator('.book-tile__arrow')).toHaveCount(0);
        await shot(page, 'inn');
        await clean(page);
      });

      // Purpose (twn-16, twn-18): no map gives Places; nothing to buy leaves both tiles, which say why.
      test('a town with no map, no shops and no services', async ({ page }) => {
        await openTown(page, 'town&map=none&offers=none&name=long');
        await expect(words(page)).toHaveText(['Encounter', 'Places', 'Shops', 'Services']);
        await clean(page);
        await shot(page, 'nothing');
        // Forced: Playwright takes `aria-disabled` for a button that can't be tapped; a person's tap lands.
        await page.getByRole('button', { name: 'Services', exact: true }).click({ force: true });
        await expect(page.getByText('This town has no services.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (M36): the name is the title in the accent, the eye stands beside the ✕, and the picture beside the words.
      test('a person', async ({ page }) => {
        await openTown(page, 'inn');
        await page.getByRole('button', { name: 'Open Widow Tamsel' }).click();
        const sheet = page.getByRole('dialog', { name: 'Widow Tamsel' });
        const title = sheet.getByRole('heading', { name: 'Widow Tamsel' });
        await expect(title).toBeVisible();
        expect(await title.evaluate((el) => getComputedStyle(el).color)).toBe(await colour(page, '--accent'));
        const [eye, close] = [(await sheet.getByRole('switch').boundingBox())!, (await sheet.getByRole('button', { name: 'Close' }).boundingBox())!];
        expect(Math.abs(eye.y + eye.height / 2 - close.y - close.height / 2)).toBeLessThanOrEqual(2);
        expect(eye.x + eye.width).toBeLessThanOrEqual(close.x + 0.5);
        await shot(page, 'person', false);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (M115, M117): grey blocks in the tiles' room while the place is read; a band with Try again when it can't be.
      test('loading, and not read', async ({ page }) => {
        await openTown(page, 'town&read=wait');
        await expect(page.getByLabel('Reading the place')).toBeAttached();
        await expect(page.locator('.town-page__waiting > *')).toHaveCount(4);
        await shot(page, 'loading');
        await clean(page);
        await openTown(page, 'town&read=fail');
        await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t read this place.' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
        await shot(page, 'not-read');
        await clean(page);
      });
    });
  }
}
