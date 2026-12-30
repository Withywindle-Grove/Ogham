// The Weather tile, what waits at the inn and the row Lifestyle on the pages of a town (#2246, #2271, #2272, #2275; docs/specs/
// town.md, TWN3, TWN11, TWN12; mockups M57 to M59, M98 to M102 and M144, approved 2026-12-27 and 2026-12-28; the phone's by
// Claude), in a real browser on the layout page's invented lake town (layoutTownPage.ts, layoutTownDays.tsx), at 1180 and
// 375 px, light and dark. In plain words:
//   * the GM's top row is Weather, Encounter and the map, of one width; a player's is Weather and a map of twice its width, on a
//     phone half and half;
//   * each state of the weather: due, in, a long name, the season not known, no table for it, and no session running;
//   * one glow at a time: with a notice on the page the GM's tile is quiet;
//   * a setting with no weather has no tile, and nothing in its place;
//   * the three notices of the inn stand together over the card;
//   * Lifestyle is the last row of Services, with its house, and for the GM with no eye;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const PAGES = { gm: '?as=gm&between=1&townPage=', player: '?as=player&townPage=' } as const;
type Who = keyof typeof PAGES;

async function open(page: Page, who: Who, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-town-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html${PAGES[who]}${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (who === 'player') await openTab(page, 'Scene');
  // The run's first pages also wait for the server to build the town's code.
  await expect(page.locator('.town-page')).toBeVisible({ timeout: 20_000 });
  // The row stands once the town is read.
  await expect(page.locator('.town-page__waiting')).toHaveCount(0);
}
const top = (page: Page) => page.getByRole('group', { name: 'The town now' });
const weather = (page: Page, name: string | RegExp = /weather/i) => top(page).getByRole('button', { name });
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** What each state of the weather says on the tile. */
const STATES = {
  due: /^(Weather: )?Roll for weather\.?$/,
  in: /^Weather: Mist on the water/,
  long: /^Weather: A grey, drowning rain/,
  waiting: /^(Weather: )?Roll for weather\.?$/,
  unset: /^(Weather: )?Roll for weather\.?$/,
} as const;

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the days of a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-weather-${name}-${width}-${scheme}.png` });

      for (const who of ['gm', 'player'] as const) {
        for (const [sky, name] of Object.entries(STATES)) {
          // Purpose (M57, M58): the tile is the first of its row and says the day's weather; the map holds its share of the row.
          test(`the ${who}’s weather: ${sky}`, async ({ page }) => {
            await open(page, who, `town&sky=${sky}`);
            const tile = weather(page);
            await expect(tile).toHaveAccessibleName(name);
            const map = page.locator('.town-page__map .map-tile');
            await expect(map).toBeVisible();
            const [first, last] = [(await tile.boundingBox())!, (await map.boundingBox())!];
            expect(Math.abs(first.y - last.y)).toBeLessThanOrEqual(1);
            // As high as the tile beside it, also when the weather has many words.
            expect(Math.abs(first.height - last.height)).toBeLessThanOrEqual(1);
            expect(last.x).toBeGreaterThan(first.x + first.width);
            const share = last.width / first.width;
            const twice = who === 'player' && width === 1180;
            expect(share).toBeGreaterThan(twice ? 1.98 : 0.98);
            expect(share).toBeLessThan(twice ? 2.3 : 1.02);
            const asks = sky === 'due' || sky === 'waiting' || sky === 'unset';
            if (who === 'gm') await expect(page.locator('.raised-tile--glowing')).toHaveCount(asks ? 1 : 0);
            await shot(page, `${who}-${sky}`);
            await clean(page);
          });
        }

        // Purpose (#2416): while no session runs the tile says Weather, and nothing glows or asks.
        test(`the ${who}’s weather with no session`, async ({ page }) => {
          await open(page, who, 'town&sky=due&idle=1');
          await expect(weather(page, 'Weather')).toBeVisible();
          await expect(page.locator('.raised-tile--glowing')).toHaveCount(0);
          await expect(page.getByRole('region', { name: 'Weather' })).toHaveCount(0);
          await shot(page, `${who}-idle`);
          await clean(page);
        });

        // Purpose (twn-59): with no weather in the setting the row has no tile for it and no gap.
        test(`the ${who}’s row with no weather`, async ({ page }) => {
          await open(page, who, 'town');
          await expect(page.locator('.town-page__map .map-tile')).toBeVisible();
          await expect(weather(page)).toHaveCount(0);
          const [row, map] = [(await top(page).boundingBox())!, (await page.locator('.town-page__map').boundingBox())!];
          expect(Math.abs(row.x + row.width - (map.x + map.width))).toBeLessThanOrEqual(1);
          await shot(page, `${who}-none`);
          await clean(page);
        });

        // Purpose (twn-16, M61): with no map, Places stands in the map's room beside Weather.
        test(`the ${who}’s weather in a town with no map`, async ({ page }) => {
          await open(page, who, 'town&sky=in&map=none');
          const [first, last] = [(await weather(page).boundingBox())!, (await top(page).getByRole('button', { name: 'Places' }).boundingBox())!];
          expect(Math.abs(first.y - last.y)).toBeLessThanOrEqual(1);
          await shot(page, `${who}-no-map`);
          await clean(page);
        });

        // Purpose (M144): a night, a day of living and a room left behind, one tile each, over the card; the first of them opens.
        // With long names each keeps its words. The GM's Weather tile leaves the glow to the notices.
        for (const many of ['', '&many']) {
          test(`the ${who}’s three notices of the inn${many ? ', long' : ''}`, async ({ page }) => {
            await open(page, who, `town&sky=due&wait=all${many}`);
            const tiles = page.getByRole('button', { name: /(room|lifestyle) is not paid\.$|keep the room\?$/ });
            await expect(tiles).toHaveCount(3);
            const card = (await page.locator('.place-page__card, .players-page__card').first().boundingBox())!;
            for (const tile of await tiles.all()) expect((await tile.boundingBox())!.y).toBeLessThan(card.y);
            if (who === 'gm') await expect(weather(page)).not.toHaveClass(/raised-tile--glowing/);
            await shot(page, `${who}-notices${many ? '-long' : ''}`);
            await clean(page);
            await tiles.first().click();
            await expect(page.getByRole('dialog')).toBeVisible();
            await shot(page, `${who}-notice-open${many ? '-long' : ''}`);
          });
        }

        // Purpose (M98, M102): Lifestyle stands last in Services, and opens the ways of living.
        test(`Lifestyle in the ${who}’s Services`, async ({ page }) => {
          await open(page, who, 'town&living=on&trade=some');
          await page.getByRole('button', { name: 'Services', exact: true }).click();
          const rows = page.locator('.town-list .place-row__name');
          await expect(rows.last()).toHaveText('Lifestyle');
          await expect(page.getByRole('switch', { name: 'Show players: Lifestyle' })).toHaveCount(0);
          await shot(page, `${who}-services`);
          await clean(page);
          await page.getByRole('button', { name: 'Lifestyle', exact: true }).click();
          await expect(page.getByRole('dialog', { name: /lifestyle/i })).toBeVisible();
          await expect(page.getByText('Common')).toBeVisible();
          await shot(page, `${who}-lifestyle`);
          await clean(page);
        });
      }

      // Purpose (M101): the GM has the row while players do not pay by it; its switch is off.
      test('Lifestyle of the GM while it is off', async ({ page }) => {
        await open(page, 'gm', 'town&living=off');
        await page.getByRole('button', { name: 'Services', exact: true }).click();
        await page.getByRole('button', { name: 'Lifestyle', exact: true }).click();
        await expect(page.getByRole('switch', { name: 'Players pay by lifestyle' })).toHaveAttribute('aria-checked', 'false');
        await shot(page, 'gm-lifestyle-off');
        await clean(page);
      });

      // Purpose: the GM's tile opens the Scene's own sheet over the town's page, and so does a player's.
      test('the sheet behind the tile', async ({ page }) => {
        await open(page, 'gm', 'town&sky=due');
        await weather(page).click();
        await expect(page.getByRole('dialog', { name: 'Weather' }).getByRole('radio').first()).toBeVisible();
        await shot(page, 'gm-sheet');
        await clean(page);
      });
    });
  }
}
