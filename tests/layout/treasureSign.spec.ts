// The sign on a row that gives treasure (#2383; Francis, 29 Dec 2026: the open hand alone, with no line round the row), in a
// real browser on the layout page's invented loft (`&bookRows=treasure`) and in the gallery. In plain words:
//   * the open hand stands after the last word of every row, list and box that gives, 24 px, and the row's own tap still
//     lies over the whole row;
//   * no line stands round a row; a box that gives has the same plain edge as any other box;
//   * a row that gives stands as far from its neighbours as any other row;
//   * no word moves when the hand comes: its room is kept while what went is read;
//   * nothing is cut, nothing scrolls sideways, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

async function openLoft(page: Page, words = 'treasure') {
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=${words}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the sign of a row that gives (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });

      // Purpose: every row and box whose tap opens treasure ends in the hand, at its size; no line is drawn round any
      // row's words; nothing is cut.
      test('is the open hand after the last word, with no line round the row', async ({ page }) => {
        await openLoft(page);
        const hands = page.locator('.book-rows__hand:not(.book-rows__hand--unread) > .icon');
        await expect(hands).toHaveCount(6);
        expect(await hands.evaluateAll((all) => all.map((hand) => [hand.getBoundingClientRect().width, hand.getBoundingClientRect().height]))).toEqual(Array(6).fill([24, 24]));
        const rows = await page.locator('.book-rows__row').evaluateAll((all) =>
          all.map((row) => ({ taps: !!row.querySelector('.book-rows__tap'), hand: !!row.querySelector('.book-rows__hand'), drawn: getComputedStyle(row.querySelector('.book-rows__words')!, '::before').content })),
        );
        expect(rows.filter((row) => row.taps)).toHaveLength(6);
        for (const row of rows) expect(row).toEqual({ taps: row.taps, hand: row.taps, drawn: 'none' });
        await page.locator('.book-rows').scrollIntoViewIfNeeded();
        await waitForSettled(page, `treasure-sign-${width}-${scheme}`);
        await page.locator('section.place-page__card').first().screenshot({ path: `test-results/layout-screens/treasure-sign-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose: a box that gives has the edge and the ground of a box that opens a rule, so nothing but the hand marks it.
test('a box that gives looks like any other box', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const look = (words: string) =>
    page
      .locator('.book-rows__box')
      .filter({ hasText: words })
      .evaluate((el) => {
        const { borderTopColor, borderTopWidth, backgroundColor, backgroundImage } = getComputedStyle(el);
        return { borderTopColor, borderTopWidth, backgroundColor, backgroundImage };
      });
  await openLoft(page);
  const gives = await look('Net locker');
  await openLoft(page, '1');
  expect(gives).toEqual(await look('Slick planks'));
});

// Purpose: every row, giving or not, stands 12 px from the next (4 px from the list under it), and a tap on the hand
// opens the treasure.
test('the hand is the row’s own tap, and no row takes more room', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openLoft(page);
  await expect(page.locator('.book-rows__hand--unread')).toHaveCount(0);
  const gaps = await page.locator('.book-rows__row').evaluateAll((all) => all.slice(1).map((row, at) => Math.round(row.getBoundingClientRect().top - all[at]!.getBoundingClientRect().bottom)));
  expect(gaps).toEqual([12, 12, 12, 4, 12, 12, 12, 12]);
  const hand = (await page.locator('.book-rows__hand').first().boundingBox())!;
  await page.mouse.click(hand.x + hand.width / 2, hand.y + hand.height / 2);
  await expect(page.getByRole('dialog', { name: 'Treasure here' })).toBeVisible();
});

// Purpose: the gallery draws the same rows with the hand and with what went still unread: every row stands at the same
// place in both, so no word moves under a finger when the hand comes.
for (const width of [1180, 375] as const) {
  test(`no word moves when the hand comes (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/gallery.html?theme=light');
    await page.evaluate(() => document.fonts.ready);
    // On a phone "✓ Given" can take a line more or less than the hand, so a given row's own height is left out there: each
    // other row's height, and the space before every row.
    const stands = (rows: ReturnType<Page['locator']>) =>
      rows.evaluate((el) =>
        [...el.querySelectorAll('.book-rows__words')].map((words, at, all) => {
          const { top, height } = words.getBoundingClientRect();
          const before = at > 0 ? top - all[at - 1]!.getBoundingClientRect().bottom : 0;
          return [/Clay jar|Net locker/.test(words.textContent) ? null : Math.round(height * 10) / 10, Math.round(before * 10) / 10];
        }),
      );
    const drawn = page.locator('#book-rows .book-rows').filter({ hasText: 'A low loft under the thatch' });
    await expect(drawn).toHaveCount(2);
    await expect(drawn.nth(0).locator('.book-rows__given')).toHaveCount(2);
    await expect(drawn.nth(1).locator('.book-rows__hand--unread')).toHaveCount(6);
    const signed = await stands(drawn.nth(0));
    expect(signed.length).toBeGreaterThan(8);
    expect(await stands(drawn.nth(1))).toEqual(signed);
    await drawn.nth(0).screenshot({ path: `test-results/layout-screens/treasure-sign-given-${width}.png` });
  });
}
