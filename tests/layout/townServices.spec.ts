// The services in a town, the player's pop-up and the GM's (#2264; docs/specs/town.md, TWN9; mockups M77 and M102, approved
// 2026-12-26; the frame: sw-2259; the phone's by Claude), in a real browser on their own test page
// (src/testing/townServicesScenes.tsx), at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * every button that pays has one width and holds its whole price, at the right of the name; the unit stands under the name;
//   * a price with two ends, or in words, is the book's words with no button, and wraps with a long name;
//   * the details, too little coin, a new price, offline, no services, the wait and the failed read;
//   * no hidden line's word is on a player's page; the GM has an eye where a hidden line names an item, 44 px and in one column;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const HOUSE = '7. The Ink House';
const LONG_HOUSE = '7. The Ink House by the Seven Stairs, Where the Old Weir Meets the Ferry Road';
const SECRETS = /forged|551|drowned|662/i;

async function openServices(page: Page, query: string, title = HOUSE, as: 'player' | 'gm' = 'player') {
  await page.goto(`/layout.html?as=${as}&townServices=${query}`);
  await expect(page.getByRole('dialog', { name: title })).toBeVisible();
}
const pays = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^(Pay|Buy) ${name}`) });
const widths = (page: Page) => page.locator('.counter-table .price-button').evaluateAll((buttons) => new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().width))).size);

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the services in a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-services-${name}-${width}-${scheme}.png` });

      // Purpose (M77): each line with its unit and its one price button, the buttons of one width, and no hidden line's word.
      test('the services', async ({ page }) => {
        await openServices(page, 'place');
        await expect(pays(page, 'Letter, written')).toBeVisible();
        await expect(page.getByText('Briar is here.')).toBeVisible();
        await expect(page.getByText('20 gp to 60 gp')).toBeVisible();
        await expect(pays(page, 'Map, copied')).toHaveCount(0);
        expect(await widths(page)).toBe(1);
        const [name, unit, button] = await Promise.all([page.getByRole('link', { name: 'Letter, written' }).boundingBox(), page.getByText('per page', { exact: true }).first().boundingBox(), pays(page, 'Letter, written').boundingBox()]);
        // The link's box holds its tap area too, so the unit is measured from its middle.
        expect(unit!.y).toBeGreaterThanOrEqual(name!.y + name!.height / 2);
        expect(button!.x).toBeGreaterThan(name!.x + name!.width);
        expect(await page.locator('body').innerText()).not.toMatch(SECRETS);
        await shot(page, 'list');
        await clean(page);
      });

      // Purpose: long names, a long unit and the longest price wrap in their places and push nothing out.
      test('long names and a long price', async ({ page }) => {
        await openServices(page, 'place&lines=long&coins=much', LONG_HOUSE);
        const long = pays(page, 'A letter of passage');
        await expect(long).toHaveText(/999.gp/);
        expect(await widths(page)).toBe(1);
        // The price's own words end inside the button.
        const spill = await long.evaluate((button) => {
          const box = button.getBoundingClientRect();
          const walk = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
          const out: string[] = [];
          for (let node = walk.nextNode(); node; node = walk.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) if (r.width > 1 && (r.left < box.left || r.right > box.right || r.bottom > box.bottom)) out.push(node.textContent ?? '');
          }
          return out;
        });
        expect(spill).toEqual([]);
        await shot(page, 'long');
        await clean(page);
      });

      // Purpose (TWN9): a tap on the name opens its words with the main button; a payment there says so, with Undo.
      test('the words of a service, and a payment', async ({ page }) => {
        await openServices(page, 'place');
        await page.getByRole('link', { name: 'Letter, written' }).click();
        const details = page.getByRole('dialog', { name: 'Letter, written' });
        await expect(details.getByText('In a fair hand')).toBeVisible();
        await shot(page, 'words');
        await clean(page);
        await details.getByRole('button', { name: /^Pay/ }).click();
        await expect(page.getByText('Paid for Letter, written')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        const [toast, leave] = [(await page.locator('.toast-host > *').first().boundingBox())!, (await page.getByRole('button', { name: 'Leave' }).boundingBox())!];
        expect(toast.y + toast.height).toBeLessThanOrEqual(leave.y);
        await shot(page, 'paid');
      });

      // Purpose: a line that sells a thing opens the thing's own words, and its button buys.
      test('the words of a line that sells a thing', async ({ page }) => {
        await openServices(page, 'place');
        await page.getByRole('link', { name: 'Cord for a bundle' }).click();
        const details = page.getByRole('dialog', { name: 'Cord for a bundle' });
        await expect(details.getByText('Twisted reed, tarred at both ends.')).toBeVisible();
        await expect(details.getByRole('button', { name: 'Buy Cord for a bundle, 1 sp' })).toBeVisible();
        await shot(page, 'thing');
        await clean(page);
      });

      // Purpose (M121, M122): the reason stands at the button that was tapped, and the button stays.
      test('too little coin, and offline', async ({ page, context }) => {
        await openServices(page, 'place&coins=few');
        await pays(page, 'Letter, written').click();
        await expect(page.getByText('You need 5 sp more.')).toBeVisible();
        await shot(page, 'too-little');
        await context.setOffline(true);
        await page.getByRole('heading', { name: HOUSE }).click();
        await pays(page, 'Letter, written').click();
        await expect(page.getByText('You’re offline. Pay when you’re back.')).toBeVisible();
        await shot(page, 'offline');
        await context.setOffline(false);
      });

      // Purpose (M123): another price since it was read: nothing is paid, and the words say so.
      test('another price now', async ({ page }) => {
        await openServices(page, 'place&refuse=price');
        await pays(page, 'Letter, written').click();
        await expect(page.getByText('The price is different now. You paid nothing.')).toBeVisible();
        await shot(page, 'new-price');
        await clean(page);
      });

      // Purpose (M113; look.md, loading and error): the three states with no table; hidden lines alone read as none.
      test('no services, the wait, and a read that fails', async ({ page }) => {
        await openServices(page, 'place&lines=none');
        await expect(page.getByText('No services today.')).toBeVisible();
        expect(await page.locator('body').innerText()).not.toMatch(SECRETS);
        await shot(page, 'nothing');
        await clean(page);
        await openServices(page, 'place&read=wait');
        await expect(page.getByRole('status', { name: 'Reading the services' })).toBeVisible();
        await shot(page, 'wait');
        await openServices(page, 'place&read=fail');
        await expect(page.getByText('Couldn’t read the services.')).toBeVisible();
        await shot(page, 'failed');
        await clean(page);
        await page.evaluate(() => Object.assign(window, { __serviceReads: true }));
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(pays(page, 'Letter, written')).toBeVisible();
      });

      // Purpose: a service of the setting has no place: no icon and nobody "here".
      test('a service of the setting', async ({ page }) => {
        await openServices(page, 'common', 'Bone reading');
        await expect(pays(page, 'Bone reading')).toBeVisible();
        await expect(page.locator('.town-counter__picture')).toHaveCount(0);
        await shot(page, 'common');
        await clean(page);
      });

      // Purpose (M102): the GM reads every line, with an eye on the hidden line that names an item, none on the other, and no button that pays.
      test('the GM’s services', async ({ page }) => {
        await openServices(page, 'place', HOUSE, 'gm');
        const eye = page.getByRole('switch', { name: 'Show players: Ferry pass, forged' });
        await expect(eye).toBeVisible();
        await expect(page.getByRole('switch')).toHaveCount(1);
        await expect(page.getByRole('link', { name: 'A name for the drowned' })).toBeVisible();
        await expect(page.locator('.price-button')).toHaveCount(0);
        await shot(page, 'gm');
        await clean(page);
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await shot(page, 'gm-shown');
      });

      // Purpose: the GM's list with long names, and its words.
      test('the GM’s services with long names, and the words of one', async ({ page }) => {
        await openServices(page, 'place&lines=long', HOUSE, 'gm');
        await expect(page.getByText('999 gp, 99 sp, 99 cp')).toBeVisible();
        await shot(page, 'gm-long');
        await clean(page);
        await page.getByRole('link', { name: /^A letter of passage/ }).click();
        await expect(page.getByRole('dialog', { name: /^A letter of passage/ }).getByText('In a fair hand.')).toBeVisible();
        await shot(page, 'gm-words');
        await clean(page);
      });
    });
  }
}
