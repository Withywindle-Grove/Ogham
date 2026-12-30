// Asking for a service in a town, and the GM's answer (#2680; docs/specs/town.md, TWN9; twn-85; picture 3 of
// grimoire-notes scratch/town-build/2264-screen/drawings, approved 2026-12-30; the phone's by Claude), in a real browser on
// the services' own test page (src/testing/townServicesScenes.tsx, `&asked=`), at 1180 and 375 px, light and dark. What it
// checks, in plain words:
//   * Ask stands in the button's place, as wide as the prices; "Ask for another service" at the left under the list, with the
//     purse at its right, or under it on a phone;
//   * what was asked for stands first, with its state, or its price in the button;
//   * the GM's numbers stand beside their coins, in the middle of their boxes, and nothing asks for a day; with the longest
//     words both buttons stay in view;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const HOUSE = '7. The Ink House';
const ASKS = 'Wren of the Lantern Wardens asks at The Ink House.';

async function open(page: Page, query: string, title: string, as: 'player' | 'gm' = 'player') {
  await page.goto(`/layout.html?as=${as}&townServices=place&${query}`);
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
}
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}
const first = (page: Page) => page.locator('.counter-table tbody tr').first();
const box = async (page: Page, name: string) => (await page.getByRole('button', { name, exact: true }).boundingBox())!;

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`asking for a service in a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-service-asks-${name}-${width}-${scheme}.png` });

      // Purpose (picture 3, the list): Ask is as wide as the prices; the button for another service is under the list, the purse at its right, or under it on a phone.
      test('the list with Ask, and Ask for another service', async ({ page }) => {
        await open(page, '', HOUSE);
        await expect(page.getByRole('button', { name: 'Ask for Map, copied' })).toBeVisible();
        const widths = await page.locator('.counter-table__act > button').evaluateAll((buttons) => new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().width))).size);
        expect(widths).toBe(1);
        await shot(page, 'list');
        await clean(page);
        const another = page.getByRole('button', { name: 'Ask for another service' });
        await page.locator('.town-counter__purse').scrollIntoViewIfNeeded();
        const [button, purse, table] = [(await another.boundingBox())!, (await page.locator('.town-counter__purse').boundingBox())!, (await page.locator('.counter-table').boundingBox())!];
        expect(Math.abs(button.x - table.x)).toBeLessThanOrEqual(1);
        if (width === 1180) {
          expect(Math.abs(purse.x + purse.width - (table.x + table.width))).toBeLessThanOrEqual(1);
          expect(purse.y).toBeLessThan(button.y + button.height);
        } else {
          expect(purse.y).toBeGreaterThanOrEqual(button.y + button.height);
          expect(Math.abs(purse.x - table.x)).toBeLessThanOrEqual(1);
        }
        await shot(page, 'list-foot');
      });

      // Purpose: a tap asks; the row goes first and waits, and the words of a line have the same Ask.
      test('a tap asks, and the words of a line', async ({ page }) => {
        await open(page, '', HOUSE);
        await page.getByRole('link', { name: 'Deed, drawn up' }).click();
        const words = page.getByRole('dialog', { name: 'Deed, drawn up' });
        await expect(words.getByText('With two witnesses, who sign it at the desk.')).toBeVisible();
        await shot(page, 'words');
        await clean(page);
        await words.getByRole('button', { name: 'Ask for Deed, drawn up' }).click();
        await expect(first(page)).toContainText('Waiting for the GM');
        await expect(first(page)).toContainText('Deed, drawn up');
        await expect(page.getByText('Asked for Deed, drawn up')).toBeVisible();
        await shot(page, 'asked');
        await clean(page);
      });

      // Purpose (M46): the player writes what they look for, under this title.
      test('the player’s own words', async ({ page }) => {
        await open(page, '', HOUSE);
        await page.getByRole('button', { name: 'Ask for another service' }).click();
        const writing = page.getByRole('dialog', { name: 'Ask for another service' });
        await expect(writing.getByRole('textbox')).toBeVisible();
        await shot(page, 'own-words');
        await clean(page);
      });

      // Purpose: each state at once: an offer with its price, one that waits, and one that is not available; then each opened.
      test('what was asked for, in each state', async ({ page }) => {
        await open(page, 'asked=each', HOUSE);
        await expect(first(page).getByRole('button', { name: 'Pay Map, copied, 24 gp' })).toBeVisible();
        const leave = page.getByRole('button', { name: /^Leave “A letter/ });
        const pay = first(page).getByRole('button');
        // On one line, so as high as a price of one coin.
        expect(Math.abs((await leave.boundingBox())!.height - (await pay.boundingBox())!.height)).toBeLessThanOrEqual(1);
        // With no button beside it, the state stands close to the name: the two are not a button's height apart.
        const name = (await page.getByRole('link', { name: 'Deed, drawn up' }).boundingBox())!;
        const state = (await page.getByText('Waiting for the GM', { exact: true }).first().boundingBox())!;
        expect(state.y - (name.y + name.height)).toBeLessThan(16);
        await shot(page, 'each');
        await clean(page);
        await page.getByRole('link', { name: 'Map, copied' }).click();
        const offer = page.getByRole('dialog', { name: 'Map, copied' });
        await expect(offer.getByRole('button', { name: 'Leave it' })).toBeVisible();
        await shot(page, 'offer');
        await clean(page);
        await offer.getByRole('button', { name: 'Close' }).click();
        await page.getByRole('link', { name: 'Deed, drawn up' }).click();
        await expect(page.getByRole('dialog', { name: 'Deed, drawn up' }).getByRole('button', { name: 'Take back' })).toBeVisible();
        await shot(page, 'waiting');
        await clean(page);
      });

      // Purpose: 499 characters and the longest price stay in their places, in the list and opened.
      test('long words and a long price', async ({ page }) => {
        await open(page, 'asked=long&coins=much', HOUSE);
        await expect(first(page).getByRole('button')).toHaveText(/999.gp/);
        await shot(page, 'long');
        await clean(page);
        await first(page).getByRole('link').click();
        await expect(page.getByRole('dialog', { name: 'Ask for another service' }).getByRole('button', { name: 'Leave it' })).toBeInViewport();
        await shot(page, 'long-offer');
        await clean(page);
      });

      // Purpose (picture 3, first): a price with two ends: the title, who asks, the book's words and price, and the numbers at its lower end.
      test('the GM’s answer to a price with two ends', async ({ page }) => {
        await open(page, 'asked=waiting', 'Map, copied', 'gm');
        const card = page.getByRole('dialog', { name: 'Map, copied' });
        await expect(card.getByText(ASKS)).toBeVisible();
        await expect(card.getByText('On vellum, with the roads as they were before the flood.')).toBeVisible();
        await expect(card.getByText(/^The book’s price: 20.gp to 60.gp$/)).toBeVisible();
        await expect(card.getByRole('textbox', { name: 'gp' })).toHaveValue('20');
        await expect(card.getByText(/Ready|Later/)).toHaveCount(0);
        if (width === 1180) expect(Math.round((await card.boundingBox())!.width)).toBe(540);
        await shot(page, 'gm-range');
        await clean(page);
      });

      // Purpose (picture 3, second): a price in words starts empty, its grey 0 in the middle of its box; Offer asks for a number at the button.
      test('the GM’s answer to a price in words', async ({ page }) => {
        await open(page, 'asked=deed', 'Deed, drawn up', 'gm');
        const number = page.getByRole('dialog', { name: 'Deed, drawn up' }).getByRole('textbox', { name: 'gp' });
        await expect(number).toHaveValue('');
        expect(await number.evaluate((input) => [getComputedStyle(input).textAlign, getComputedStyle(input, '::placeholder').fontSize === getComputedStyle(input).fontSize])).toEqual(['center', true]);
        await shot(page, 'gm-words');
        await clean(page);
        await page.getByRole('button', { name: 'Offer' }).click();
        await expect(page.getByText('Write a number first.')).toBeVisible();
        await shot(page, 'gm-no-number');
      });

      // Purpose (std-38): a number that opens with four digits or more is a plain box with no − and +, and holds six digits; the other coins keep theirs.
      test('a long number', async ({ page }) => {
        await open(page, 'asked=atlas', 'Atlas of the marsh', 'gm');
        const card = page.getByRole('dialog', { name: 'Atlas of the marsh' });
        const number = card.getByRole('textbox', { name: 'gp' });
        await expect(number).toHaveValue('1500');
        await expect(card.getByRole('button', { name: 'Raise gp' })).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Raise sp' })).toBeVisible();
        await shot(page, 'gm-long-number');
        await number.fill('999999');
        expect(await number.evaluate((input) => input.scrollWidth <= input.clientWidth)).toBe(true);
        await shot(page, 'gm-six-digits');
        await clean(page);
      });

      // Purpose (picture 3, third): the player's own words have no title: who asks is on the ✕'s line, then the words in quotes; the longest leave both buttons in view.
      test('the GM’s answer to the player’s own words', async ({ page }) => {
        await open(page, 'asked=own', ASKS, 'gm');
        await expect(page.getByRole('dialog', { name: ASKS }).getByRole('heading')).toHaveCount(0);
        await expect(page.getByText(/^“A letter in the hand of the old weir keeper/)).toBeVisible();
        const middle = (at: { y: number; height: number }) => at.y + at.height / 2;
        const [who, close] = [(await page.locator('.dialog__first-row > .gm-answer__who').boundingBox())!, (await page.getByRole('dialog', { name: ASKS }).getByRole('button', { name: 'Close' }).boundingBox())!];
        expect(Math.abs(middle(who) - middle(close))).toBeLessThanOrEqual(1);
        await shot(page, 'gm-own');
        await clean(page);
        await open(page, 'asked=ledger', ASKS, 'gm');
        for (const name of ['Not available', 'Offer']) expect((await box(page, name)).y + (await box(page, name)).height).toBeLessThanOrEqual(width === 1180 ? 820 : 812);
        await shot(page, 'gm-own-long');
        await clean(page);
      });
    });
  }
}
