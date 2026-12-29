// A row with the book's small arrow, and a lead that ends as the book prints it (#2415), in a real browser on the layout
// page's invented net loft (`&bookRows=small`), the GM's card and a player's. In plain words:
//   * the small arrow stands where a list's does, one step in from the large one, and long words wrap in line with their start;
//   * a comma, a colon and no mark stay as printed; an older pack's lead has its full stop;
//   * such a row is tapped anywhere on it, 44 px high, and its treasure opens; no tap covers another row's;
//   * nothing is cut, nothing scrolls sideways, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openLoft(page: Page) {
  await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=small');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Where each arrow of the card stands, and where the words after it start, from the card's left edge; the list's from its box. */
const placesOf = (page: Page) =>
  page.locator('.book-rows').evaluate((rows) => {
    const left = rows.getBoundingClientRect().left;
    const marks = (selector: string) => [...rows.querySelectorAll(selector)].map((mark) => Math.round(mark.getBoundingClientRect().left - left));
    const item = rows.querySelector('.book-rows__list > li')!;
    return { large: marks('.book-rows__mark:not(.book-rows__mark--small)'), small: marks('.book-rows__mark--small'), list: Math.round(item.getBoundingClientRect().left - left) };
  });

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a row with the small arrow (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });

      // Purpose: each small arrow stands in the list's column, the large ones at the edge; the leads end as printed; the
      // long row wraps in line; nothing is cut.
      test('stands one step in, its lead as printed', async ({ page }) => {
        await openLoft(page);
        const at = await placesOf(page);
        expect(at.large).toEqual([0, 0, 0]);
        expect(at.small).toEqual([at.list, at.list, at.list, at.list]);
        expect(at.list).toBeGreaterThan(0);
        await expect(page.locator('.book-rows__p > strong')).toHaveText(['Nets,', 'Sea chest:', /^The ledger of .*[^.]\.$/, 'Low hall', 'Window.']);
        const looks = await page.locator('.book-rows').evaluate((rows) => {
          const small = getComputedStyle(rows.querySelector('.book-rows__mark--small')!);
          const list = getComputedStyle(rows.querySelector('.book-rows__list > li')!, '::before');
          return [small.color, small.fontSize, small.marginRight].join() === [list.color, list.fontSize, list.marginRight].join();
        });
        expect(looks, 'the arrow of a list').toBe(true);
        await page.locator('.book-rows').scrollIntoViewIfNeeded();
        await waitForSettled(page, `small-arrow-${width}-${scheme}`);
        await page.locator('section.place-page__card').first().screenshot({ path: `test-results/layout-screens/small-arrow-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: the row with an eye and the one without are 44 px high to a finger, neither over the next, and each opens
      // its own treasure.
      test('is a tap of its own', async ({ page }) => {
        await openLoft(page);
        await expect(page.locator('.book-rows__hand--unread')).toHaveCount(0);
        const taps = page.locator('.book-rows__row--under .book-rows__tap');
        await expect(taps).toHaveCount(2);
        const boxes = await taps.evaluateAll((all) => all.map((tap) => [tap.getBoundingClientRect(), tap.closest('.book-rows__row')!.nextElementSibling!.getBoundingClientRect()].map((r) => ({ top: r.top, bottom: r.bottom, height: r.height }))));
        for (const [tap, next] of boxes) {
          expect(tap!.height).toBeGreaterThanOrEqual(44);
          expect(tap!.bottom).toBeLessThanOrEqual(next!.top + 0.5);
        }
        await page.getByRole('button', { name: 'Open the treasure: Loose brick' }).click();
        await expect(page.getByRole('dialog')).toContainText(/tin whistle/i);
      });
    });
  }
}

for (const width of [1180, 375] as const) {
  // Purpose: a player to whom the GM showed the rows sees the same arrows in the same places, and nothing to tap.
  test(`a player's card has the same arrows (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/layout.html?as=player&placePage=spot&session=running&kinds=p2p&map=shown&ways=1&bookRows=small');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
    await openTab(page, 'Scene');
    await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
    await expect(page.locator('.book-rows__mark--small')).toHaveCount(4);
    const at = await placesOf(page);
    expect(new Set(at.small)).toEqual(new Set([at.list]));
    await expect(page.locator('.book-rows__p > strong').first()).toHaveText('Nets,');
    await expect(page.locator('.book-rows__tap')).toHaveCount(0);
    await page.locator('.book-rows').screenshot({ path: `test-results/layout-screens/small-arrow-player-${width}.png` });
    expect(await layoutProblems(page)).toEqual([]);
  });
}
