// Asking, ordering and selling at a town's shop, and the GM's answers (#2261 to #2263; docs/specs/town.md, TWN8; mockups M43,
// M45, M46, M49, M52, M53, M114, M121 to M123, M138 and M140, approved 2026-12-27 and 28; the phone's by Claude), in a real
// browser on their own test page (src/testing/townAskScenes.tsx), at 1180 and 375 px, light and dark. In plain words:
//   * what the character asked for stands first in its table, and Ask is as wide as the buttons that pay;
//   * the offer, the order, the ask in words, the notice, Sell with its asks: each as its picture draws it;
//   * the GM's notices open nothing by themselves; the price has a number for each coin; Now or Later with the days;
//   * no word that is kept from the player is on a player's page;
//   * long names, 999 of a thing, 499 characters, nothing to sell, the wait, the failed read, a refusal, offline;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const HOUSE = '4. The Netmaker';
const LONG_HOUSE = '4. The Netmaker by the Seven Stairs, Where the Old Weir Meets the Ferry Road';
const SECRETS = /Drowned|pulls what it touches|Moon-dipped/;

async function open(page: Page, query: string) {
  await page.goto(`/layout.html?${query}`);
  await expect(page.getByRole('heading', { name: 'Eel Market' })).toBeAttached();
}
const shop = (page: Page, query: string, title = HOUSE) => open(page, `as=player&townAsk=shop${query}`).then(() => expect(page.getByRole('dialog', { name: title })).toBeVisible());
const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click();
const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });
const box = async (page: Page, name: string | RegExp) => (await page.getByRole('button', { name }).boundingBox())!;

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`asking and selling at a town's shop (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const wide = width === 1180;
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-ask-${name}-${width}-${scheme}.png` });

      // Purpose (M138, M121): Ask stands in the button's place, as wide as the button that pays; its details have it as the main button (M123).
      test('Ask in the table and in the details', async ({ page }) => {
        await shop(page, '');
        const [ask, pays] = [await box(page, 'Ask for Reed spear'), await box(page, /^Buy Hand net/)];
        expect(Math.abs(ask.width - pays.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(ask.x - pays.x)).toBeLessThanOrEqual(1);
        await shot(page, 'table');
        await clean(page);
        await page.getByRole('link', { name: 'Reed spear' }).click();
        await expect(dialog(page, 'Reed spear')).toBeVisible();
        await shot(page, 'details');
        await clean(page);
        await dialog(page, 'Reed spear').getByRole('button', { name: 'Ask for Reed spear' }).click();
        await expect(page.getByText('Waiting for the GM')).toBeVisible();
        await expect(page.getByText('Asked for Reed spear')).toBeVisible();
        await shot(page, 'asked');
      });

      // Purpose (M138): the asks and orders stand first, each with its state, and none of it scrolls sideways.
      test('the asks first', async ({ page }) => {
        await shop(page, '&asks=each');
        const table = page.getByRole('table', { name: 'Nets' });
        await expect(table.getByText('Ready day 8')).toBeVisible();
        const names = await table.locator('.counter-table__name').allInnerTexts();
        expect(names[0]).toBe('Reed spear');
        expect(names.indexOf('Eel knife')).toBeGreaterThan(names.indexOf('Black hook'));
        expect(await page.locator('body').innerText()).not.toMatch(SECRETS);
        await shot(page, 'orders');
        await clean(page);
      });

      // Purpose (M45, M53, M48): the offer's price and day, Leave it beside Order; the order; the ask that waits; the pay button.
      test('an offer, an order, an ask that waits', async ({ page }) => {
        await shop(page, '&asks=offer');
        await tap(page, 'Order Reed spear');
        await expect(dialog(page, 'Reed spear').getByText('In 7 days')).toBeVisible();
        const [leave, order] = [await box(page, /^Leave it$/), await box(page, /^Order$/)];
        expect(Math.abs(leave.y - order.y)).toBeLessThanOrEqual(1);
        expect(order.x).toBeGreaterThan(leave.x);
        await shot(page, 'offer');
        await clean(page);
        await shop(page, '&asks=now');
        await page.getByRole('link', { name: 'Reed spear' }).first().click();
        await expect(dialog(page, 'Reed spear').getByRole('button', { name: /^Buy Reed spear/ })).toBeVisible();
        await shot(page, 'offer-now');
        await clean(page);
        await shop(page, '&asks=order');
        await page.getByRole('link', { name: 'Reed spear' }).first().click();
        await expect(page.getByRole('button', { name: 'Cancel order' })).toBeVisible();
        await shot(page, 'order');
        await clean(page);
        await shop(page, '&asks=waiting');
        await page.getByRole('link', { name: 'Reed spear' }).first().click();
        await expect(page.getByRole('button', { name: 'Take back' })).toBeVisible();
        await shot(page, 'waiting');
        await clean(page);
        await shop(page, '&asks=no');
        await page.getByRole('link', { name: 'Reed spear' }).first().click();
        await expect(dialog(page, 'Reed spear').getByRole('button', { name: 'Leave it' })).toBeVisible();
        await shot(page, 'not-available');
        await clean(page);
      });

      // Purpose: an order that is ready pays from its row; too little coin says what is missing.
      test('an order that is ready, with too little coin', async ({ page }) => {
        await shop(page, '&asks=ready&coins=few');
        await tap(page, /^Buy Reed spear/);
        await expect(page.getByText('You need 26 gp more.')).toBeVisible();
        await shot(page, 'ready');
      });

      // Purpose (M46, L7): the player's words, and the made thing by its look alone, from the notice on the Scene.
      test('an ask in words, and its answer on the Scene', async ({ page }) => {
        await shop(page, '');
        await tap(page, 'Ask for another item');
        await expect(dialog(page, 'Ask for another item')).toBeVisible();
        await shot(page, 'words');
        await clean(page);
        await open(page, 'as=player&townAsk=scene&asks=each');
        const tile = page.getByRole('button', { name: 'The Netmaker answers: Black hook.', exact: true });
        await expect(tile).toBeVisible();
        await shot(page, 'scene');
        await clean(page);
        await tile.click();
        await expect(dialog(page, 'Black hook')).toBeVisible();
        expect(await page.locator('body').innerText()).not.toMatch(SECRETS);
        await shot(page, 'made');
        await clean(page);
      });

      // Purpose (M49): a row with its count, its sum and Sell; an Ask with nothing beside it that says why; asks in their states.
      test('Sell', async ({ page }) => {
        await shop(page, '&carries=some');
        await tap(page, 'Sell');
        const sell = dialog(page, 'Sell');
        await expect(sell.getByRole('button', { name: /^Sell Hand net ×1/ })).toBeVisible();
        const more = sell.getByRole('button', { name: 'More Hand net' });
        await more.click();
        await expect(sell.getByRole('button', { name: 'Sell Hand net ×2, 4 gp' })).toBeVisible();
        const [count, act] = [(await more.boundingBox())!, await box(page, /^Sell Hand net/)];
        expect(act.x).toBeGreaterThan(count.x + count.width);
        await expect(sell.getByRole('row', { name: /Green bell/ })).toHaveText(/^Green bellAsk$/);
        await shot(page, 'sell');
        await clean(page);
        await sell.getByRole('link', { name: 'Reed spear' }).click();
        await expect(dialog(page, 'Reed spear').getByText('Bent')).toBeVisible();
        await shot(page, 'sell-details');
        await clean(page);
        await shop(page, '&carries=asked');
        await tap(page, 'Sell');
        await expect(page.getByRole('button', { name: 'Keep: Green bell' })).toBeVisible();
        expect(await page.locator('body').innerText()).not.toMatch(SECRETS);
        await shot(page, 'sell-asks');
        await clean(page);
        await open(page, 'as=player&townAsk=scene&carries=asked');
        await page.getByRole('button', { name: 'The Netmaker answers: Green bell.', exact: true }).click();
        await expect(dialog(page, 'Green bell').getByText('5 gp')).toBeVisible();
        await shot(page, 'sell-answer');
        await clean(page);
      });

      // Purpose (M114; look.md, loading, empty and error): nothing to sell, the wait, a failed read, a refusal, offline.
      test('Sell with nothing, waiting, failed, refused and offline', async ({ page, context }) => {
        await shop(page, '&carries=none');
        await tap(page, 'Sell');
        await expect(page.getByText('You carry nothing to sell.')).toBeVisible();
        await shot(page, 'sell-nothing');
        await clean(page);
        await shop(page, '&carries=some&read=wait');
        await tap(page, 'Sell');
        await expect(page.getByRole('status', { name: 'Reading what you carry' })).toBeVisible();
        await shot(page, 'sell-wait');
        await shop(page, '&carries=some&read=fail');
        await tap(page, 'Sell');
        await expect(page.getByText(/Couldn’t read what you carry/)).toBeVisible();
        await shot(page, 'sell-failed');
        await clean(page);
        await page.evaluate(() => Object.assign(window, { __saleReads: true }));
        await tap(page, 'Try again');
        await expect(page.getByRole('button', { name: /^Sell Hand net/ })).toBeVisible();
        await shop(page, '&carries=some&refuse=price');
        await tap(page, 'Sell');
        await tap(page, /^Sell Hand net/);
        await expect(page.getByText('The price is different now. You sold nothing.')).toBeVisible();
        await shot(page, 'sell-refused');
        await shop(page, '&carries=some');
        await tap(page, 'Sell');
        await expect(page.getByRole('button', { name: /^Sell Hand net/ })).toBeVisible();
        await context.setOffline(true);
        await tap(page, /^Sell Hand net/);
        await expect(page.getByText('You’re offline. Sell when you’re back.')).toBeVisible();
        await shot(page, 'sell-offline');
        await context.setOffline(false);
      });

      // Purpose: long names, long words and big numbers wrap in their places; 40 stacks of 999 scroll.
      test('long names, 499 characters, 999 of a thing', async ({ page }) => {
        await shop(page, '&asks=each&goods=long&coins=much&longWords', LONG_HOUSE);
        await expect(page.getByText('Ready day 8')).toBeVisible();
        await shot(page, 'long-orders');
        await clean(page);
        await shop(page, '&carries=many&goods=long&coins=much', LONG_HOUSE);
        await tap(page, 'Sell');
        await expect(page.getByRole('button', { name: /^Sell Boat thing 40/ })).toBeAttached();
        await shot(page, 'long-sell');
        await clean(page);
        await open(page, 'as=gm&townAsk=1&asks=gm&longWords&goods=long');
        await page.getByRole('button', { name: /^Wren.*“A hook/ }).click();
        await expect(dialog(page, 'Custom item')).toBeVisible();
        await shot(page, 'long-words');
        await clean(page);
      });

      // Purpose (M43, M140): the notices alone; then who asks, the shop's price, a number for each coin, Now or Later with days.
      test('the GM’s notices and the answer', async ({ page }) => {
        await open(page, 'as=gm&townAsk=1&asks=gm&carries=asked');
        const tile = page.getByRole('button', { name: /^Wren.*for Reed spear\.$/ });
        await expect(tile).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await shot(page, 'gm-notices');
        await clean(page);
        await tile.click();
        await expect(page.getByRole('textbox', { name: 'gp' })).toHaveValue('15');
        await expect(page.getByText('A thing made to order takes 2d6 days.')).toBeVisible();
        await shot(page, 'gm-answer');
        await tap(page, 'Later');
        await expect(page.getByText('7 days')).toBeVisible();
        await shot(page, 'gm-later');
        await clean(page);
        const [no, offer] = [await box(page, 'Not available'), await box(page, 'Offer')];
        if (wide) expect(offer.x).toBeGreaterThan(no.x);
        for (const coin of ['gp', 'sp', 'cp']) await page.getByRole('textbox', { name: coin }).fill('');
        await tap(page, 'Offer');
        await expect(page.getByText('Write a number first.')).toBeVisible();
        await shot(page, 'gm-no-number');
        await open(page, 'as=gm&townAsk=1&carries=asked');
        await page.getByRole('button', { name: /^Wren.* sells Humming ring/ }).click();
        await expect(dialog(page, 'Humming ring').getByText('In truth')).toBeVisible();
        await shot(page, 'gm-sale');
        await clean(page);
      });

      // Purpose (M52): the player's words first, the Pack tab's form, the price and the day, three buttons at the foot; "+" is 44 px.
      test('the GM makes what was asked for in words', async ({ page }) => {
        await open(page, 'as=gm&townAsk=1&asks=words');
        await page.getByRole('button', { name: /^Wren.*“A hook/ }).click();
        const form = dialog(page, 'Custom item');
        await form.getByRole('textbox', { name: 'Name' }).fill('Marked hook');
        await shot(page, 'gm-words');
        await clean(page);
        const plus = (await form.getByRole('button', { name: 'Add a modifier' }).boundingBox())!;
        expect(Math.min(plus.width, plus.height)).toBeGreaterThanOrEqual(44);
        await form.getByRole('textbox', { name: 'gp' }).fill('9');
        await tap(page, 'Later');
        await form.getByRole('button', { name: 'Offer' }).scrollIntoViewIfNeeded();
        await form.getByRole('textbox', { name: 'cp' }).scrollIntoViewIfNeeded();
        await shot(page, 'gm-words-price');
        await tap(page, 'Offer');
        await expect(page.getByText('Offered Marked hook')).toBeVisible();
      });
    });
  }
}
