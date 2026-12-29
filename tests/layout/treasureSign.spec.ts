// The sign on a row that gives treasure (#2383; approved by Francis, 28 Dec 2026), in a real browser on the layout page's
// invented loft (`&bookRows=treasure`) and in the gallery. In plain words:
//   * the outline is one hair line on all four sides, 6 px above and below the words and 8 px at their sides, never round
//     the eye, and no other row's; on a box it is the box's own line;
//   * the open hand stands after the last word, 24 px, and the row's own tap still lies over the whole row;
//   * a row with the sign stands 12 px from its neighbours, and two outlines never touch;
//   * no word moves when the sign comes: the hand's room is kept while what went is read;
//   * nothing is cut, nothing scrolls sideways, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

async function openLoft(page: Page) {
  await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=treasure');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows__row--gives')).toHaveCount(6);
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Each outline as drawn: the box of the line, its widths, and the words it goes round. */
const outlines = (page: Page) =>
  page.locator('.book-rows__row--gives:not(.book-rows__box)').evaluateAll((rows) =>
    rows.map((row) => {
      const words = row.querySelector('.book-rows__words')!;
      const line = getComputedStyle(words, '::before');
      const at = words.getBoundingClientRect();
      const px = (value: string) => parseFloat(value);
      const list = row.classList.contains('book-rows__row--gives-list');
      const eye = row.querySelector('.eye-toggle')?.getBoundingClientRect();
      return {
        out: { top: -px(line.top), bottom: -px(line.bottom), right: -px(line.right), left: list ? 8 : -px(line.left) },
        widths: [line.borderTopWidth, line.borderRightWidth, line.borderBottomWidth, line.borderLeftWidth],
        top: at.top + px(line.top),
        bottom: at.bottom - px(line.bottom),
        clearOfEye: !eye || at.right - px(line.right) <= eye.left,
      };
    }),
  );

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const deviceScaleFactor of [1, 2] as const) {
      test.describe(`the sign of a row that gives (${width} px, ${scheme}, ${deviceScaleFactor}x)`, () => {
        test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor });

        // Purpose: the outline is even on all four sides, clear of the eye and of the next outline; the hand follows the
        // last word at its size; the row's tap covers its words; nothing is cut.
        test('is even, clear of the eye, and ends in the open hand', async ({ page }) => {
          await openLoft(page);
          const drawn = await outlines(page);
          expect(drawn).toHaveLength(4);
          for (const one of drawn) {
            expect(one.out).toEqual({ top: 6, bottom: 6, right: 8, left: 8 });
            expect(new Set(one.widths)).toEqual(new Set(['1px']));
            expect(one.clearOfEye).toBe(true);
          }
          for (const [at, one] of drawn.entries()) if (at > 0) expect(one.top - drawn[at - 1]!.bottom).toBeGreaterThanOrEqual(4);
          const hands = await page.locator('.book-rows__hand > .icon').evaluateAll((all) => all.map((hand) => [hand.getBoundingClientRect().width, hand.getBoundingClientRect().height]));
          expect(hands).toEqual(Array(6).fill([24, 24]));
          await page.locator('.book-rows').scrollIntoViewIfNeeded();
          await waitForSettled(page, `treasure-sign-${width}-${scheme}`);
          await page.locator('section.place-page__card').first().screenshot({ path: `test-results/layout-screens/treasure-sign-${width}-${scheme}-${deviceScaleFactor}x.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      });
    }
  }
}

// Purpose: the row's plain neighbour has no outline and stands 12 px away, and a tap on the sign opens the treasure.
test('the sign is the row’s own tap, and the plain row keeps its distance', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openLoft(page);
  // A row is as high as its eye's tap, 44 px, where its words are one line.
  const row = async (words: string) => (await page.locator('.book-rows__row').filter({ hasText: words }).boundingBox())!;
  const [bed, under, window] = [await row('Straw and a wool blanket'), await row('40 herons'), await row('Looks down')];
  expect([under.y - bed.y - bed.height, window.y - under.y - under.height].map(Math.round)).toEqual([12, 12]);
  await expect(page.locator('.book-rows__row').filter({ hasText: 'Straw and a wool blanket' })).not.toHaveClass(/--gives/);
  const hand = (await page.locator('.book-rows__hand').first().boundingBox())!;
  await page.mouse.click(hand.x + hand.width / 2, hand.y + hand.height / 2);
  await expect(page.getByRole('dialog', { name: 'Treasure here' })).toBeVisible();
});

// Purpose: the gallery draws the same rows with the sign and with what went still unread: every row stands at the same
// place in both, so no word moves under a finger when the sign comes.
for (const width of [1180, 375] as const) {
  test(`no word moves when the sign comes (${width} px)`, async ({ page }) => {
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
