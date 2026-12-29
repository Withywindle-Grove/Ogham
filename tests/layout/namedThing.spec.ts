// A thing that a sentence of the GM's place text names (#2385; approved by Francis, 28 Dec 2026, and 29 Dec: the open hand
// alone, with no line round it), in a real browser on the layout page's invented loft (`&bookRows=named`). In plain words:
//   * the hand stands after each name that can be given here, 24 px, on the line of the name's last word, however long;
//   * the link's dotted line ends at the word, and the hand makes its line no taller;
//   * a row that has the hand itself has only that one; a thing that nobody has is a plain link;
//   * a tap on the hand opens the thing, whose details have Give at the foot; after a give they say who got it.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

async function openLoft(page: Page) {
  await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=named');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await expect(page.locator('.link-in-text .book-rows__hand:not(.book-rows__hand--unread)')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
}
const card = (page: Page) => page.locator('section.place-page__card').first();

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a thing that a sentence names (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });

      // Purpose: the gin and the lantern of the long name have the hand on the line of their last word, at its size, and no
      // dotted line under it; the bell has none; the chest's row has its own alone. Nothing is cut.
      test('has the open hand on the line of its last word', async ({ page }) => {
        await openLoft(page);
        const drawn = await page.locator('.book-rows .link-in-text').evaluateAll((links) =>
          links.map((link) => {
            const hand = link.querySelector('.book-rows__hand > .icon');
            if (!hand) return { name: link.textContent, hand: null };
            const words = document.createRange();
            words.selectNodeContents(link.querySelector('.book-rows__signed')!.firstChild!);
            const last = [...words.getClientRects()].at(-1)!;
            const at = hand.getBoundingClientRect();
            const middle = at.top + at.height / 2;
            return { name: link.textContent, hand: [at.width, at.height], sameLine: middle > last.top && middle < last.bottom, after: at.left >= last.right, apart: getComputedStyle(link.querySelector('.book-rows__sign')!).display };
          }),
        );
        const signed = { hand: [24, 24], sameLine: true, after: true, apart: 'inline-block' };
        expect(drawn).toEqual([
          { name: 'the hooded lantern of the nine drowned wardens of Saltwick Quay', ...signed },
          { name: 'tin bell', hand: null },
          { name: 'tin whistle', hand: null },
          // The boxes stand last on the card.
          { name: 'reed gin', ...signed },
        ]);
        await expect(page.locator('.book-rows__hand')).toHaveCount(3);
        await page.locator('.book-rows').scrollIntoViewIfNeeded();
        await waitForSettled(page, `named-thing-${width}-${scheme}`);
        await card(page).screenshot({ path: `test-results/layout-screens/named-thing-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: the bell that nobody has, given from its details: the text and the details then say so, over a Give that
      // stays, and nothing is cut.
      test('says who got it, in the text and on its details', async ({ page }) => {
        await openLoft(page);
        await page.getByRole('link', { name: 'tin bell' }).click();
        const details = page.getByRole('dialog', { name: 'Tin bell' });
        await details.getByRole('button', { name: 'Give' }).click();
        const sheet = page.getByRole('dialog', { name: 'Give the Tin bell' });
        await sheet.getByRole('radio').first().click();
        await sheet.getByRole('button', { name: 'Give', exact: true }).click();
        await expect(page.getByRole('link', { name: 'tin bell, given' })).toBeVisible();
        await card(page).screenshot({ path: `test-results/layout-screens/named-thing-given-${width}-${scheme}.png` });
        await page.getByRole('link', { name: 'tin bell, given' }).click();
        const given = details.locator('.book-detail__given');
        await expect(given).toHaveText(/Given to \S/);
        await waitForSettled(page, `named-thing-details-${width}-${scheme}`);
        const [line, foot] = [(await given.boundingBox())!, (await details.locator('.button-primary').boundingBox())!];
        expect(line.y + line.height).toBeLessThanOrEqual(foot.y);
        await page.screenshot({ path: `test-results/layout-screens/named-thing-details-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}

// Purpose: the gallery loads the Link in text's style after the book rows', so its rule that a name never breaks won over the
// long name's: the name with "✓ Given" ran 210 px out of a phone's screen.
test('a long name breaks with its line whichever style loads last', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/gallery.html?theme=light');
  await page.evaluate(() => document.fonts.ready);
  const long = page.locator('#book-rows').getByRole('link', { name: 'the hooded lantern of the nine drowned wardens of Saltwick Quay, given' });
  await expect(long).toBeVisible();
  const right = await long.evaluate((el) => Math.max(...[...el.getClientRects()].map((line) => line.right)));
  expect(right).toBeLessThanOrEqual(375);
});

// Purpose: the hand changes no line's height: the gin's box is as high as the same words with the hand taken away; and a
// tap on it opens the gin, not the person whose box it stands in.
test('the hand is the link’s own tap, and its line is no taller', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openLoft(page);
  const heights = await page
    .locator('.book-rows__box')
    .filter({ hasText: 'He gives up drinking' })
    .evaluate((box) => {
      const hand = box.querySelector<HTMLElement>('.book-rows__hand')!;
      const before = box.getBoundingClientRect().height;
      hand.style.height = '0';
      hand.style.overflow = 'hidden';
      const after = box.getBoundingClientRect().height;
      hand.removeAttribute('style');
      return [before, after];
    });
  expect(Math.abs(heights[0]! - heights[1]!)).toBeLessThanOrEqual(1);
  const gin = page.getByRole('link', { name: 'reed gin' }).locator('.book-rows__hand');
  await gin.scrollIntoViewIfNeeded();
  const hand = (await gin.boundingBox())!;
  await page.mouse.click(hand.x + hand.width / 2, hand.y + hand.height / 2);
  await expect(page.getByRole('dialog', { name: 'Reed gin' })).toBeVisible();
});
