// The GM's pop-up of a town's shop (#2260; docs/specs/town.md, TWN7; mockup M50, approved 2026-12-27; the phone's by Claude),
// in a real browser on its own test page (src/testing/gmTownShopScenes.tsx), at 1180 and 375 px, light and dark. What it
// checks, in plain words:
//   * wide, the merchant and who is here stand at the left; the eye stands beside ✕; the price buttons have one width;
//   * on a phone a row's switch and price share the line under its name;
//   * the order, the price's form, the share's, an item's details, Add an item and the item form, offline and a refusal;
//   * nothing for sale, the wait, the failed read; long names; 60 things and a price of 999,999 of each coin;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openShop(page: Page, query: string, title = '4. The Netmaker') {
  await page.goto(`/layout.html?as=gm&gmShop=${query}`);
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
}
const priceOf = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Price of ${name}`) });
const stockOf = (page: Page, name: string) => page.getByRole('switch', { name: new RegExp(`^${name}.*, in stock$`) });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's shop of a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const wide = width === 1180;
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-town-shop-${name}-${width}-${scheme}.png` });

      // Purpose (M50): each part stands where the picture draws it, and the order is the first row of its make.
      test('the shop, with an order', async ({ page }) => {
        await openShop(page, 'place');
        await page.getByRole('button', { name: 'Tarred' }).click();
        await expect(page.getByText(/^Ordered by Wren of the Lantern Wardens, ready day/)).toBeVisible();
        await expect(page.getByText('Wren of the Lantern Wardens and Briar are here.')).toBeVisible();
        const [main, keeper] = [(await page.locator('.town-counter__main').boundingBox())!, (await page.locator('.town-counter__keeper').boundingBox())!];
        if (wide) expect(keeper.x + keeper.width).toBeLessThan(main.x);
        else expect(keeper.y + keeper.height).toBeLessThanOrEqual(main.y);
        const [eye, close] = [(await page.getByRole('switch', { name: 'Show players: 4. The Netmaker' }).boundingBox())!, (await page.getByRole('button', { name: 'Close' }).boundingBox())!];
        expect(eye.x + eye.width).toBeLessThanOrEqual(close.x);
        expect(Math.abs(eye.y + eye.height / 2 - close.y - close.height / 2)).toBeLessThanOrEqual(2);
        const edges = await page.locator('.counter-table .gm-shop__price').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((box) => [Math.round(box.x), Math.round(box.width)].join()));
        expect(edges.length).toBeGreaterThan(4);
        expect(new Set(edges).size).toBe(1);
        const [name, stock, price] = [(await page.getByRole('link', { name: 'Hand net' }).boundingBox())!, (await stockOf(page, 'Hand net').boundingBox())!, (await priceOf(page, 'Hand net').boundingBox())!];
        expect(stock.x + stock.width).toBeLessThanOrEqual(price.x);
        expect(Math.abs(stock.y + stock.height / 2 - price.y - price.height / 2)).toBeLessThanOrEqual(2);
        if (!wide) expect(price.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
        await shot(page, 'shop');
        await clean(page);
        await page.getByRole('switch', { name: /Charm sewn/ }).scrollIntoViewIfNeeded();
        await shot(page, 'foot');
      });

      // Purpose: a make that players do not see has a closed eye before its word (std-51f), and its eye is shut; a tap opens
      // it, and the closed eye goes.
      test('a make that is shut', async ({ page }) => {
        await openShop(page, 'place');
        const make = page.getByRole('button', { name: 'Moon-dipped, not shown to players' });
        await expect(make.locator('svg')).toHaveCount(1);
        await expect(page.getByRole('button', { name: 'Plain', exact: true }).locator('svg')).toHaveCount(0);
        await make.click();
        await shot(page, 'shut-make');
        await page.getByRole('switch', { name: 'Show players: Moon-dipped' }).click();
        await expect(page.getByRole('button', { name: 'Moon-dipped', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Moon-dipped', exact: true }).locator('svg')).toHaveCount(0);
        await clean(page);
      });

      // Purpose: the price's form, a number that does not fit, and the toast with its Undo; the share's form.
      test('a price and the share', async ({ page }) => {
        await openShop(page, 'place');
        await priceOf(page, 'Hand net').click();
        const form = page.getByRole('dialog', { name: 'Price of Hand net' });
        await form.getByLabel('gp', { exact: true }).fill('4.5');
        await form.getByRole('button', { name: 'Set' }).click();
        await expect(form.getByText('Write a whole number, 0 to 999,999.')).toBeVisible();
        await shot(page, 'price');
        await clean(page);
        for (const coin of ['gp', 'sp', 'cp']) await form.getByLabel(coin, { exact: true }).fill('999999');
        await form.getByRole('button', { name: 'Set' }).click();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(priceOf(page, 'Hand net')).toHaveText('999,999 gp, 999,999 sp, 999,999 cp');
        // The longest price takes more lines, and its button keeps the column's width.
        const widths = await page.locator('.counter-table .gm-shop__price').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
        expect(new Set(widths).size).toBe(1);
        await priceOf(page, 'Hand net').scrollIntoViewIfNeeded();
        await shot(page, 'price-set');
        await clean(page);
        await priceOf(page, 'Hand net').click();
        await expect(form.getByRole('button', { name: 'Clear' })).toBeVisible();
        await shot(page, 'price-clear');
        await form.getByRole('button', { name: 'Close' }).click();
        await page.getByRole('button', { name: /^Share of the price/ }).click();
        await expect(page.getByText('The book’s share: 50%')).toBeVisible();
        await shot(page, 'share');
        await clean(page);
      });

      // Purpose (twn-45): the details have the chance, the switch and the price.
      test('an item with a chance', async ({ page }) => {
        await openShop(page, 'place');
        await page.getByRole('link', { name: 'Weir lens' }).click();
        await expect(page.getByRole('dialog', { name: 'Weir lens' }).getByText('2-in-6')).toBeVisible();
        await shot(page, 'item');
        await clean(page);
      });

      // Purpose (92-6): the shop's eye shuts with no toast; a price's Undo puts the old one back; a hidden service says when
      // its eye can't be read.
      test('the eye, an Undo, and eyes that can’t be read', async ({ page }) => {
        await openShop(page, 'place&read=eyes');
        const eye = page.getByRole('switch', { name: 'Show players: 4. The Netmaker' });
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
        await shot(page, 'eye-shut');
        await priceOf(page, 'Hand net').click();
        const form = page.getByRole('dialog', { name: 'Price of Hand net' });
        await form.getByLabel('gp', { exact: true }).fill('99');
        await form.getByRole('button', { name: 'Set' }).click();
        await expect(priceOf(page, 'Hand net')).toHaveText(/^99 gp/);
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(priceOf(page, 'Hand net')).not.toHaveText(/^99 gp/);
        await page.getByText('Couldn’t read what the players see.').scrollIntoViewIfNeeded();
        await shot(page, 'eyes-failed');
        await clean(page);
      });

      // Purpose: the Pack tab's list and form, opened from the shop.
      test('add an item', async ({ page }) => {
        await openShop(page, 'place');
        await page.getByRole('button', { name: 'Add an item: Nets' }).click();
        const list = page.getByRole('dialog', { name: 'Add an item' });
        await list.getByRole('button', { name: 'Add Lamp oil' }).click();
        await expect(page.getByText('Added Lamp oil to the shop')).toBeVisible();
        await shot(page, 'add');
        await clean(page);
        await list.getByLabel('Search items').fill('Eel hook');
        await list.getByRole('button', { name: 'Make “Eel hook”' }).click();
        await expect(page.getByRole('dialog', { name: 'Custom item' })).toBeVisible();
        await shot(page, 'make');
        await clean(page);
        await page.getByRole('dialog', { name: 'Custom item' }).getByRole('button', { name: 'Add', exact: true }).click();
        await expect(page.getByText('Added Eel hook to the shop')).toBeVisible();
        await shot(page, 'made');
      });

      // Purpose: a common shop has no place, and 60 things more.
      test('many things', async ({ page }) => {
        await openShop(page, 'stores&goods=many', 'Stores');
        await expect(priceOf(page, 'Market thing 60')).toBeAttached();
        await shot(page, 'many');
        await clean(page);
      });

      // Purpose: long names wrap and push nothing out.
      test('long names', async ({ page }) => {
        await openShop(page, 'place&goods=long', '4. The Netmaker by the Seven Stairs, Where the Old Weir Meets the Ferry Road');
        await expect(stockOf(page, 'Collapsible')).toBeVisible();
        await shot(page, 'long');
        await clean(page);
      });

      // Purpose: a refusal turns the switch back and says why; offline a tap says so and changes nothing.
      test('a refusal, and offline', async ({ page, context }) => {
        await openShop(page, 'place&refuse=1');
        await stockOf(page, 'Hand net').click();
        await expect(page.getByText('That item isn’t in this shop.')).toBeVisible();
        await expect(stockOf(page, 'Hand net')).toHaveAttribute('aria-checked', 'true');
        await shot(page, 'refused');
        await openShop(page, 'place');
        await expect(stockOf(page, 'Hand net')).toBeVisible();
        await context.setOffline(true);
        await stockOf(page, 'Hand net').click();
        await expect(page.getByText('You’re offline')).toBeVisible();
        await shot(page, 'offline');
        await context.setOffline(false);
      });

      // Purpose (look.md, loading, empty and error).
      test('nothing for sale, the wait, and a read that fails', async ({ page }) => {
        await openShop(page, 'place&goods=none');
        await expect(page.getByRole('switch', { name: 'Buys used items' })).toBeVisible();
        await shot(page, 'nothing');
        await clean(page);
        await page.goto('/layout.html?as=gm&gmShop=place&read=wait');
        await expect(page.getByRole('status', { name: 'Reading the shop' })).toBeVisible();
        await shot(page, 'wait');
        await page.goto('/layout.html?as=gm&gmShop=place&read=fail');
        await expect(page.getByText('Couldn’t read this shop.')).toBeVisible();
        await shot(page, 'failed');
        await clean(page);
        await page.evaluate(() => Object.assign(window, { __shopReads: true }));
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(stockOf(page, 'Hand net')).toBeVisible();
      });
    });
  }
}
