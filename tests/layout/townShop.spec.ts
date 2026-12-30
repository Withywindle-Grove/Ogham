// The pop-up of a town's shop (#2259; docs/specs/town.md, TWN7 and TWN8; mockups M42, M81, M89, M113, M121 to M123 and M138,
// approved 2026-12-27 and 28; the look: sw-2259; the phone's by Claude), in a real browser on its own test page
// (src/testing/townShopScenes.tsx), at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * wide, the icon and who is here stand at the left of the words and the table; on a phone there is no icon;
//   * every button that pays has one width in a table, also with a long price, and one size while its answer is out;
//   * on a phone the count and the button take the line under the name;
//   * two tables have their columns in line; a long name wraps; 60 things scroll under a foot that stays;
//   * the item's details, too little coin, out of stock, offline, nothing for sale, the wait and the failed read;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openShop(page: Page, query: string, title = '4. The Netmaker') {
  await page.goto(`/layout.html?as=player&townShop=${query}`);
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
}
const pays = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Buy ${name} `) });
const widths = (page: Page) => page.locator('.counter-table').evaluateAll((tables) => tables.map((t) => [...new Set([...t.querySelectorAll('.price-button')].map((b) => Math.round(b.getBoundingClientRect().width)))].length));

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a town's shop (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const wide = width === 1180;
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-shop-${name}-${width}-${scheme}.png` });

      // Purpose (M138, sw-2259): each part stands where the picture draws it, and the buttons of a table have one width.
      test('the shop', async ({ page }) => {
        await openShop(page, 'place');
        await expect(pays(page, 'Eel knife')).toBeVisible();
        await page.getByRole('button', { name: 'More Hand net' }).click();
        await expect(pays(page, 'Hand net')).toHaveText(/8.gp/);
        await expect(page.getByText('Briar is here.')).toBeVisible();
        const [words, here] = [(await page.locator('.town-counter__main').boundingBox())!, (await page.getByText('Briar is here.').boundingBox())!];
        if (wide) {
          await expect(page.locator('.town-counter__picture')).toBeVisible();
          expect(here.x + here.width).toBeLessThan(words.x);
          const stocks = await page.locator('.counter-table th:nth-child(2)').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().x)));
          expect(stocks).toHaveLength(2);
          expect(Math.abs(stocks[0]! - stocks[1]!)).toBeLessThanOrEqual(1);
        } else {
          await expect(page.locator('.town-counter__picture')).toBeHidden();
          expect(here.y + here.height).toBeLessThanOrEqual(words.y);
          const [name, button] = [(await page.getByRole('link', { name: 'Hand net' }).boundingBox())!, (await pays(page, 'Hand net').boundingBox())!];
          expect(button.y).toBeGreaterThanOrEqual(name.y + name.height);
        }
        expect(await widths(page)).toEqual([1, 1]);
        await shot(page, 'shop');
        await clean(page);
      });

      // Purpose (M89): a common shop with many things: its foot stays while the things scroll, and the toast covers no button of it.
      test('a common shop with 60 things more, and a purchase', async ({ page }) => {
        await openShop(page, 'stores&goods=many&coins=much', 'Stores');
        await expect(pays(page, 'Market thing 60')).toBeAttached();
        expect(await widths(page)).toEqual([1]);
        const leave = page.getByRole('button', { name: 'Leave' });
        const before = (await leave.boundingBox())!;
        await pays(page, 'Market thing 60').scrollIntoViewIfNeeded();
        expect((await leave.boundingBox())!.y).toBeCloseTo(before.y, 0);
        const button = pays(page, 'Eel knife');
        await button.scrollIntoViewIfNeeded();
        await button.click();
        await expect(page.getByText('Bought Eel knife')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        const toast = (await page.locator('.toast-host > *').first().boundingBox())!;
        expect(toast.y + toast.height).toBeLessThanOrEqual(before.y);
        await shot(page, 'bought');
        await clean(page);
        // The toast went while the page was checked: a second purchase gives a fresh Undo.
        await button.click();
        await expect(page.getByText('Purse: 987 gp, 999 sp, 999 cp')).toBeAttached();
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.getByText('Purse: 993 gp, 999 sp, 999 cp')).toBeAttached();
      });

      // Purpose: long names wrap in their column and push nothing out; 99 of a thing at a long price fits its button.
      test('long names and a long price', async ({ page }) => {
        await openShop(page, 'place&goods=long&coins=much', '4. The Netmaker by the Seven Stairs, Where the Old Weir Meets the Ferry Road');
        const more = page.getByRole('button', { name: /^More Collapsible/ });
        await more.evaluate((el) => {
          for (let n = 1; n < 99; n += 1) setTimeout(() => (el as HTMLElement).click(), 0);
        });
        await expect(pays(page, 'Collapsible')).toHaveText(/594.gp/);
        // One left edge and one width for the buttons of both tables, also with the long price in one of them.
        const edges = await page.locator('.price-button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((box) => [Math.round(box.x), Math.round(box.width)].join()));
        expect(edges.length).toBeGreaterThan(2);
        expect(new Set(edges).size).toBe(1);
        await shot(page, 'long');
        await clean(page);
      });

      // Purpose (M42, M122): the details with the main button, and what is missing over it.
      test('an item, and too little coin', async ({ page }) => {
        await openShop(page, 'place&coins=few');
        await page.getByRole('button', { name: 'Tarred' }).click();
        await page.getByRole('link', { name: 'Eel knife' }).click();
        const sheet = page.getByRole('dialog', { name: 'Eel knife' });
        await expect(sheet.getByText('It does not rot')).toBeVisible();
        // The name stands in the title alone.
        await expect(sheet.getByText('Eel knife')).toHaveCount(1);
        await shot(page, 'item');
        await sheet.getByRole('button', { name: /^Buy/ }).click();
        await expect(sheet.getByText('You need 10 gp more.')).toBeVisible();
        await shot(page, 'too-little');
        await clean(page);
      });

      // Purpose (M121, M122): from the table the reason stands at the button that was tapped.
      test('too little coin from the table, and offline', async ({ page, context }) => {
        await openShop(page, 'place&coins=few');
        await pays(page, 'Hand net').click();
        await expect(page.getByText('You need 2 gp more.')).toBeVisible();
        await shot(page, 'too-little-table');
        await context.setOffline(true);
        await page.getByRole('heading', { name: '4. The Netmaker' }).click();
        await pays(page, 'Hand net').click();
        await expect(page.getByText('You’re offline. Pay when you’re back.')).toBeVisible();
        await shot(page, 'offline');
        await context.setOffline(false);
      });

      // Purpose (M123): out of stock since it was read: the button and the count go, and the words say that nothing was paid.
      test('out of stock now', async ({ page }) => {
        await openShop(page, 'place&refuse=stock');
        await page.getByRole('link', { name: 'Eel knife' }).click();
        const sheet = page.getByRole('dialog', { name: 'Eel knife' });
        await sheet.getByRole('button', { name: /^Buy/ }).click();
        await expect(sheet.getByText('This is out of stock now. You paid nothing.')).toBeVisible();
        await expect(sheet.getByRole('button', { name: /^Buy/ })).toHaveCount(0);
        await shot(page, 'out-of-stock');
        await clean(page);
      });

      // Purpose (M113; look.md, loading and error): the three states with nothing to buy.
      test('nothing for sale, the wait, and a read that fails', async ({ page }) => {
        await openShop(page, 'place&goods=none');
        await expect(page.getByText('Nothing for sale today.')).toBeVisible();
        await shot(page, 'nothing');
        await clean(page);
        await openShop(page, 'place&read=wait');
        await expect(page.getByRole('status', { name: 'Reading the shop' })).toBeVisible();
        await shot(page, 'wait');
        await openShop(page, 'place&read=fail');
        await expect(page.getByText('Couldn’t read this shop.')).toBeVisible();
        await shot(page, 'failed');
        await clean(page);
        await page.evaluate(() => Object.assign(window, { __shopReads: true }));
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(pays(page, 'Eel knife')).toBeVisible();
      });
    });
  }
}
