// An item left at a service of a town (#2265; docs/specs/town.md, TWN9; mockups M78 and M131 to M134, approved 2026-12-26 and
// 27; the phone's by Claude), in a real browser on the services' test page (src/testing/townServicesScenes.tsx), at 1180
// and 375 px, light and dark. What it checks, in plain words:
//   * what was left stands first, each in its state, and Collect is as wide as the buttons that pay;
//   * "which item", picked, not picked, with long names, and with nothing to leave;
//   * the item that is ready, with an answer and with none; before its day no word of the answer is on the page;
//   * the GM's item with its days and answer, at 0 and 999 days, and the GM's notice;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LOOK = 'Item, looked over';

async function openServices(page: Page, query: string, as: 'player' | 'gm' = 'player') {
  await page.goto(`/layout.html?as=${as}&townServices=place&${query}`);
  await expect(page.getByRole('dialog', { name: /^7\. The Ink House/ })).toBeVisible();
}
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`an item left at a service (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 1180 ? 820 : 812 }, colorScheme: scheme });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-left-${name}-${width}-${scheme}.png` });

      // Purpose (M131, M132): the three states stand first in the list; no word tells that an answer is written.
      test('what was left stands first', async ({ page }) => {
        await openServices(page, 'left=each');
        const rows = page.locator('.counter-table tbody tr');
        await expect(rows.nth(0)).toContainText('Waiting for the GM');
        await expect(rows.nth(1)).toContainText('Ready day');
        const collect = rows.nth(2).getByRole('button', { name: 'Collect Glass beads' });
        await expect(collect).toBeVisible();
        const [a, b] = [(await collect.boundingBox())!, (await page.locator('.counter-table .price-button').first().boundingBox())!];
        expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
        expect(await page.locator('body').innerText()).not.toMatch(/twin|drowned|scratched/i);
        await shot(page, 'list');
        await clean(page);
      });

      // Purpose: long names wrap, in the list and in the item's own pop-up.
      test('a long name', async ({ page }) => {
        await openServices(page, 'left=ready&lines=long&coins=much');
        await expect(page.getByRole('button', { name: /^Collect Tarnished/ })).toBeVisible();
        await shot(page, 'list-long');
        await clean(page);
        await page.getByRole('button', { name: /^Collect Tarnished/ }).click();
        await expect(page.getByRole('dialog', { name: /^Tarnished/ })).toBeVisible();
        await shot(page, 'ready-long');
        await clean(page);
      });

      // Purpose (M78): one item is picked, the price is the button; with none picked the button says so.
      test('which item', async ({ page }) => {
        await openServices(page, '');
        await page.getByRole('button', { name: `Pay ${LOOK}, 2 gp` }).click();
        const which = page.getByRole('dialog', { name: LOOK });
        await expect(which.getByRole('radio', { name: 'Glass beads One of 12' })).toBeVisible();
        await which.getByRole('button', { name: /^Pay/ }).click();
        await expect(page.getByText('Pick an item first.')).toBeVisible();
        await shot(page, 'which-none');
        await page.getByRole('heading', { name: LOOK }).click();
        await which.getByRole('radio', { name: 'Tarnished ring' }).click();
        await shot(page, 'which');
        await clean(page);
        await which.getByRole('button', { name: /^Pay/ }).click();
        await expect(page.getByText('Left Tarnished ring here')).toBeVisible();
        await shot(page, 'left');
      });

      // Purpose: long names in the list of items, and a character who carries nothing.
      test('which item, long names and none', async ({ page }) => {
        await openServices(page, 'lines=long&coins=much');
        await page.getByRole('button', { name: /^Pay Item, looked over/ }).click();
        await expect(page.getByRole('radio', { name: /^Tarnished ring with/ })).toBeVisible();
        await shot(page, 'which-long');
        await clean(page);
        await openServices(page, 'items=none');
        await page.getByRole('button', { name: `Pay ${LOOK}, 2 gp` }).click();
        await expect(page.getByText('You carry nothing to leave.')).toBeVisible();
        await shot(page, 'which-nothing');
        await clean(page);
      });

      // Purpose (M133): the answer with Collect; with none, Collect alone.
      test('the item that is ready', async ({ page }) => {
        await openServices(page, 'left=ready');
        await page.getByRole('link', { name: 'Tarnished ring' }).click();
        await expect(page.getByText('It is a ferry pass from the old crossing.')).toBeVisible();
        await shot(page, 'ready');
        await clean(page);
        await page.getByRole('button', { name: 'Collect', exact: true }).click();
        await expect(page.getByText('Collected Tarnished ring')).toBeVisible();
        await shot(page, 'collected');
        await openServices(page, 'left=silent');
        await page.getByRole('link', { name: 'Tarnished ring' }).click();
        await expect(page.getByRole('button', { name: 'Collect', exact: true })).toBeVisible();
        await shot(page, 'ready-silent');
        await clean(page);
      });

      // Purpose (M134): who left what, the days, the answer and the two buttons; 0 and 999 days fit.
      test('the GM’s item', async ({ page }) => {
        await openServices(page, 'left=each', 'gm');
        await expect(page.getByText('Waiting for you')).toBeVisible();
        await shot(page, 'gm-list');
        await clean(page);
        await page.getByRole('link', { name: 'Tarnished ring' }).click();
        const item = page.getByRole('dialog', { name: 'Tarnished ring' });
        await expect(item.getByText(`Wren of the Lantern Wardens leaves it for ${LOOK}.`)).toBeVisible();
        // What it really is stands first, for the GM alone (#2682; twn-81).
        await expect(item.locator('.left-item > :first-child')).toHaveText('Ring of the Drowned Bell.');
        expect((await item.boundingBox())!.width).toBeCloseTo(width === 1180 ? 540 : 343, 0);
        await shot(page, 'gm-item');
        await clean(page);
        await item.getByRole('button', { name: /^Fewer|^Less/ }).click();
        await expect(item.getByText('0 days')).toBeVisible();
        await item.getByRole('button', { name: /^More/ }).evaluate((el) => {
          for (let n = 0; n < 999; n += 1) setTimeout(() => (el as HTMLElement).click(), 0);
        });
        await expect(item.getByText('999 days')).toBeVisible();
        await item.getByRole('textbox', { name: 'The answer' }).fill('The ring hums when a door is near.\nIt is quiet by day.');
        await shot(page, 'gm-item-most');
        await clean(page);
        await item.getByRole('button', { name: 'Save' }).click();
        await expect(page.getByText('Tarnished ring is ready in 999 days')).toBeVisible();
        await shot(page, 'gm-saved');
      });

      // Purpose: Not available says who has the item and the coins back; a price that moved says that nothing was paid.
      test('not available, and another price now', async ({ page }) => {
        await openServices(page, 'left=waiting', 'gm');
        await page.getByRole('link', { name: 'Tarnished ring' }).click();
        await page.getByRole('button', { name: 'Not available' }).click();
        await expect(page.getByText('Wren of the Lantern Wardens has Tarnished ring and the coins back')).toBeVisible();
        await shot(page, 'gm-refused');
        await openServices(page, 'refuse=price');
        await page.getByRole('button', { name: `Pay ${LOOK}, 2 gp` }).click();
        await page.getByRole('radio', { name: 'Tarnished ring' }).click();
        await page.getByRole('dialog', { name: LOOK }).getByRole('button', { name: /^Pay/ }).click();
        await expect(page.getByText('The price is different now. You paid nothing.')).toBeVisible();
        await shot(page, 'new-price');
        await clean(page);
      });

      // Purpose: the GM's notice names who, what and the service, and a tap opens the item.
      test('the GM’s notice', async ({ page }) => {
        await page.goto('/layout.html?as=gm&townServices=place&left=waiting&lines=long&notices');
        const notice = page.getByRole('button', { name: /^Wren of the Lantern Wardens leaves Tarnished ring with .* for Item, looked over/ });
        await expect(notice).toBeVisible();
        await shot(page, 'gm-notice');
        await clean(page);
        await notice.click();
        const item = page.getByRole('dialog', { name: /^Tarnished ring with/ });
        await expect(item.locator('.gm-line')).toHaveText(/^Ring of the Drowned Bell, Which Rang Once .* the Seven Stairs\.$/);
        // The pop-up is as wide as with a short name (#2682).
        expect((await item.boundingBox())!.width).toBeCloseTo(width === 1180 ? 540 : 343, 0);
        await shot(page, 'gm-item-long');
        await clean(page);
      });
    });
  }
}
