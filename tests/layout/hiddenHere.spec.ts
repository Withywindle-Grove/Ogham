// Hidden here went (#2364; Francis, 28 Dec 2026, "What goes", list B), in a real browser on the layout page's invented
// harbour. No frame draws the pages without it: they are the built ones, less the button. What it checks, in plain words,
// at 1180 × 820, 1440 × 900 and 375 px, light and dark:
//   1. The GM's place card in a dungeon, and outside one at a place where the pack hides a way, has no such button, and no
//      gap where it stood: the book's words stand as far under the place's name as at a place that never had the button.
//   2. The ⋯'s "Players still see" lists an old look of a hazard with what a pack lost, and says "this page": its line is
//      whole, each row's eye is 44 px, over no words (`&stillShown=look`).
//   3. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no serious
//      accessibility problem.
// Named pictures go to test-results/layout-screens (2364-…).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const PLACE = '&placePage=spot&map=added&party=six&caller=1';
const PAGES = [
  { name: 'dungeon', flags: '&placePage=spot&check=none&dungeon=1' },
  { name: 'hidden-way', flags: `${PLACE}&outdoors=1&daylight=1&ways=1` },
] as const;

async function openScene(page: Page, flags: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__card .book-rows')).toBeVisible();
  await expect(page.locator('.place-page__card .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
/** How far the card's words stand under its name's row. */
const gap = (page: Page) =>
  page.locator('.place-page__card').evaluate((card) => {
    const [name, words] = [card.querySelector('.place-page__title-row')!, card.querySelector('.book-rows')!];
    return Math.round(words.getBoundingClientRect().top - name.getBoundingClientRect().bottom);
  });
const clean = async (page: Page) => {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
};
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2364-${name}.png` });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`with no Hidden here (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1.
      test('the place card has no button and no gap', async ({ page }) => {
        await openScene(page, `${PLACE}&outdoors=1&daylight=1`);
        const plain = await gap(page);
        for (const { name, flags } of PAGES) {
          await openScene(page, flags);
          await expect(page.locator('.place-page__card').getByRole('button', { name: /hidden/i }), name).toHaveCount(0);
          await expect(page.getByText(/Hidden here/i), name).toHaveCount(0);
          expect(await gap(page), name).toBe(plain);
          await shot(page, `${name}-${size.name}-${scheme}`);
          await clean(page);
        }
      });

      // Purpose 2.
      test('an old look is in the list of what players still see', async ({ page }) => {
        await openScene(page, `${PLACE}&check=none&bookRows=1&stillShown=look`);
        await page.getByRole('button', { name: 'Time options' }).click();
        // The line in the ⋯, not the Players tab.
        // eslint-disable-next-line tome/layout-open-tab
        const line = page.getByRole('button', { name: 'Players still see 4 things that this page no longer shows' });
        await line.scrollIntoViewIfNeeded();
        expect(await line.evaluate((el) => ({ high: el.getBoundingClientRect().height >= 44, whole: el.scrollWidth <= el.clientWidth + 1 }))).toEqual({ high: true, whole: true });
        await shot(page, `menu-${size.name}-${scheme}`);
        await line.click();
        const row = page.locator('.still-shown .list-row').filter({ hasText: 'The middle plank sags.' });
        await expect(row.locator('.list-row__sub')).toHaveText(/^Words of .+\. The party$/);
        const [eye, words] = [(await row.getByRole('switch').boundingBox())!, (await row.locator('.still-shown__words').boundingBox())!];
        expect(Math.min(eye.width, eye.height)).toBeGreaterThanOrEqual(44);
        expect(words.x + words.width).toBeLessThanOrEqual(eye.x + 1);
        await shot(page, `still-see-${size.name}-${scheme}`);
        await clean(page);
      });
    });
  }
}
