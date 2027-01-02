// The states that the last review of the town repaired (#2280; docs/specs/town.md), in a real browser on the layout page, at
// 1180 and 375 px, light and dark. In plain words:
//   * a read that failed says so, with Try again: the GM's eyes in Places and under the big map, a player's places on the
//     map, the arrival's date, the setting behind an ask, a service's answer on a thing, the group's own place;
//   * with the party at a place of the town on an expedition a player has that place's page and tiles;
//   * nobody picked at Start; too little coin with no sum; so few that they bring nothing; a check whose table is missing;
//     a price in a setting with no coins: each says so in plain words;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// `window.__refused` names the reads that fail from then on (src/testing/layoutUnread.ts). Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTimeOptions, timeOption } from './depart.ts';
import { openTab } from './playerTabs.ts';

const CAMPAIGN = /The Drowned Marches of the Lantern Coast/;
/** These reads get no answer from now on; none: all of them do again. */
const refuse = (page: Page, ...names: string[]) => page.evaluate((reads) => void (window.__refused = reads), names);

async function openTown(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-town-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?refusable=1&${query}`);
  await page.getByRole('button', { name: CAMPAIGN }).click();
  if (query.includes('as=player')) await openTab(page, 'Scene');
  await expect(page.locator('.town-page')).toBeVisible();
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the town's repaired states (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = async (page: Page, name: string) => {
        await page.screenshot({ path: `test-results/layout-screens/town-repairs-${name}-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };
      const tiles = (page: Page) => page.locator('.town-page [data-area="actions"] button');

      // Purpose (the last review, 6): a shop and an inn where the party stands on an expedition have their own tiles.
      test('a player at a shop and at an inn on an expedition', async ({ page }) => {
        await openTown(page, 'as=player&townPage=trade&trade=some&trip=here');
        await expect(tiles(page)).toHaveText(['Shop']);
        await shot(page, 'trip-shop');
        await openTown(page, 'as=player&townPage=inn&trade=some&trip=here');
        await expect(page.getByRole('button', { name: 'Lodgings and food' })).toBeVisible();
        await shot(page, 'trip-inn');
      });

      // Purpose (the last review, 6): the group's place not read: the tiles' area says so, and Try again brings them.
      test('the group’s place not read', async ({ page }) => {
        await openTown(page, 'as=player&townPage=inn&trade=some&trip=here&refused=town_inn_for_players');
        await expect(page.getByText('Couldn’t read this place. Check your connection and try again.')).toBeVisible();
        await shot(page, 'trip-unread');
        await refuse(page);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(page.getByRole('button', { name: 'Lodgings and food' })).toBeVisible();
      });

      // Purpose (the last review, 18): the eyes not read: no eye is drawn, and the foot says so with Try again.
      test('the GM’s eyes not read', async ({ page }) => {
        const town = 'as=gm&session=running&townPage=town&between=1&places=many&people=spread';
        const words = page.getByText('Couldn’t read what the players see. Check your connection and try again.');
        await openTown(page, `${town}&map=none`);
        await refuse(page, 'places');
        await page.getByRole('button', { name: 'Places', exact: true }).click();
        await expect(words).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.dialog').getByRole('switch')).toHaveCount(0);
        await shot(page, 'eyes-places');
        await refuse(page);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(page.locator('.dialog').getByRole('switch').first()).toBeVisible();
        await openTown(page, town);
        await refuse(page, 'places');
        await page.locator('.town-page__map .map-tile__open').click();
        await expect(words).toBeInViewport({ ratio: 1 });
        await shot(page, 'eyes-map');
        await openTown(page, 'as=gm&session=running&townPage=town&trade=some');
        await refuse(page, 'places');
        await page.getByRole('button', { name: 'Services', exact: true }).click();
        await expect(words).toBeInViewport({ ratio: 1 });
        await shot(page, 'eyes-services');
      });

      // Purpose (the last review, 25): a player's places on the map not read: the foot says so, and Move on stays.
      test('a player’s places on the map not read', async ({ page }) => {
        await openTown(page, 'as=player&townPage=town&places=many&people=spread&key=open');
        await refuse(page, 'town_spots_for_players');
        await page.locator('.town-page__map .map-tile__open').click();
        await expect(page.getByText('Couldn’t read the places on the map. Check your connection and try again.')).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('button', { name: 'Move on' })).toBeInViewport({ ratio: 1 });
        await shot(page, 'spots');
      });

      // Purpose (the last review, 25): the date not read: its line says so on the picture, and Try again does not close it.
      test('the arrival’s date not read', async ({ page }) => {
        for (const as of ['player', 'gm'] as const) {
          await page.goto(`/layout.html?refusable=1&as=${as}&arrival=none&wait=1`);
          await page.getByRole('button', { name: CAMPAIGN }).click();
          await page.waitForFunction(() => window.__arrive !== undefined);
          await refuse(page, 'campaigns');
          await page.evaluate(() => window.__arrive!());
          await expect(page.locator('.arrival').getByText('Couldn’t read the date. Check your connection and try again.')).toBeVisible();
          await page.evaluate(() => document.getAnimations().forEach((a) => Number.isFinite(a.effect?.getComputedTiming().endTime as number) && a.finish()));
          // In the middle, under the name.
          const middle = await page.locator('.arrival .not-read > *').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect()).map((box) => box.x + box.width / 2));
          for (const x of middle) expect(Math.abs(x - width / 2)).toBeLessThan(2);
          await shot(page, `arrival-${as}`);
          await refuse(page);
          await page.locator('.arrival').getByRole('button', { name: 'Try again' }).click();
          await expect(page.locator('.arrival')).toContainText(/Day \d/);
        }
      });

      // Purpose (the last review, 17): the setting not read: the ask opens and says so, where nothing opened before.
      test('an ask while the setting is not read', async ({ page }) => {
        await openTown(page, 'as=gm&session=running&townPage=inn&between=1&asks=two&refused=campaign_rules');
        await page.getByRole('button', { name: /^Wren .* asks at The Drowned Bell for a map copied\.$/ }).click();
        await expect(page.getByRole('dialog', { name: 'A map copied' }).getByText('Couldn’t read the setting. Check your connection and try again.')).toBeVisible();
        // The words and the button have the standard look's typeface, as its title has (docs/design/look.md, Typeface).
        for (const part of ['p', 'button']) await expect(page.locator(`.not-read ${part}`)).toHaveCSS('font-family', /^"?Bitter/);
        await shot(page, 'ask-setting');
      });

      // Purpose (the last review, 25): a service's answer on a thing not read.
      test('a service’s answer not read', async ({ page }) => {
        await page.goto('/layout.html?refusable=1&as=player&new=pack&p1=four&packPage=worth&packState=answered&refused=left_item_answers');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await openTab(page, 'Pack');
        await page.locator('.pack-page .thing-row__open').filter({ hasText: 'Plain silver ring' }).first().click();
        await expect(page.getByText('Couldn’t read the answers from services. Check your connection and try again.')).toBeVisible();
        await shot(page, 'kept-answer');
      });

      // Purpose (the last review, 20 and 23): Start with nobody picked, and with no connection.
      test('nobody goes, and offline', async ({ page, context }) => {
        await openTown(page, 'as=gm&townPage=town&between=1&townStart=gm');
        await openTimeOptions(page);
        await timeOption(page, 'Start expedition');
        const sheet = page.getByRole('dialog', { name: 'Start expedition' });
        await sheet.getByRole('region', { name: 'The Pale Shore', exact: true }).getByRole('button', { name: 'Perch Landing' }).click();
        const going = sheet.getByRole('group', { name: 'Who goes' }).locator('[aria-pressed="true"]');
        while ((await going.count()) > 0) await going.first().click();
        const start = sheet.getByRole('button', { name: 'Start', exact: true });
        await start.click();
        await expect(page.getByText('Nobody goes yet')).toBeVisible();
        await expect(page.getByText('Pick at least one character.')).toBeVisible();
        await shot(page, 'nobody-goes');
        // The first tap closes the words.
        await sheet.getByRole('heading').first().click();
        await expect(page.getByText('Nobody goes yet')).toHaveCount(0);
        await sheet.getByRole('group', { name: 'Who goes' }).locator('[aria-pressed="false"]').first().click();
        await expect(going).toHaveCount(1);
        await context.setOffline(true);
        await start.click();
        await expect(page.getByText('You’re offline. Try again when you’re back.')).toBeVisible();
        await shot(page, 'start-offline');
        await context.setOffline(false);
      });

      // Purpose (the last review, 21): the purse as read is enough and the database refuses: no sum, and never "Free".
      test('too little coin with no sum', async ({ page }) => {
        await page.goto('/layout.html?as=player&inn=player&refuse=coins');
        await page.getByRole('button', { name: /^Buy Smoked perch/ }).click();
        await expect(page.getByText('You have too little coin.')).toBeVisible();
        await shot(page, 'too-little-coin');
      });

      // Purpose (the last review, 22): so few bring nothing: the row says Nothing, and Sell says why.
      test('so few that they bring nothing', async ({ page }) => {
        await page.goto('/layout.html?as=player&townAsk=shop&carries=some&cheap=1');
        await page.getByRole('button', { name: 'Sell', exact: true }).click();
        const row = page.getByRole('dialog', { name: 'Sell' }).getByRole('row').filter({ hasText: 'Hand net' });
        await expect(row.getByText('Nothing')).toBeVisible();
        await shot(page, 'brings-nothing');
        await row.getByRole('button', { name: 'Sell Hand net ×1, Nothing' }).click();
        await expect(page.getByText('So few bring nothing.')).toBeVisible();
        await shot(page, 'brings-nothing-why');
      });

      // Purpose (the last review, 26): the table that no pack has is told by its check's name.
      test('a check whose table is missing', async ({ page }) => {
        await openTown(page, 'as=gm&session=running&townPage=town&checks=lost');
        await page.getByRole('button', { name: /^Encounter(: a check is due)?$/ }).click();
        await expect(page.getByText('The day crowd: its table isn’t in your setting rules.')).toBeVisible();
        await shot(page, 'lost-table');
      });

      // Purpose (the last review, 27): with no coins in the setting a price can't be set, and the tap says so.
      test('a price where the setting names no coins', async ({ page }) => {
        await page.goto('/layout.html?as=gm&gmShop=place&coins=none');
        await page.getByRole('button', { name: /^Price of Hand net/ }).click();
        await expect(page.getByText('This setting names no coins.')).toBeVisible();
        await shot(page, 'no-coins');
      });
    });
  }
}
