// People's requests in the GM's place text (#2417; raq-2, raq-3; approved by Francis, 28 Dec 2026), in a real browser on the
// layout page's invented loft (`&bookRows=requests`). In plain words:
//   * the stabbed note stands after the last word of the paragraph or point that links the request, 24 px, in the accent,
//     on that word's line and never on a line alone, with a tap of 44 px;
//   * the word and the note open "Who hears it?" with no title drawn; told, "✓ Given" stands in the note's place;
//   * no word moves when what was told is read late.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

async function openLoft(page: Page) {
  await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=requests');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await expect(page.locator('.book-rows__request')).toHaveCount(5);
  await expect(page.locator('.link-in-text .book-rows__hand:not(.book-rows__hand--unread)')).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
}
const card = (page: Page) => page.locator('section.place-page__card').first();
const ask = (page: Page) => page.getByRole('link', { name: 'Requests, tell the players' });

/** Each note or "Given" with the word before it: whether they share a line, and the sign's size and colour. */
const signs = (page: Page) =>
  page.locator('.book-rows__request').evaluateAll((all) =>
    all.map((request) => {
      const line = request.closest('.book-rows__signed')!;
      const texts: Text[] = [];
      const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) if (!request.contains(walk.currentNode) && walk.currentNode.textContent!.trim()) texts.push(walk.currentNode as Text);
      const words = document.createRange();
      words.selectNodeContents(texts.at(-1)!);
      const last = [...words.getClientRects()].at(-1)!;
      const icon = request.querySelector('.icon')!.getBoundingClientRect();
      const middle = icon.top + icon.height / 2;
      const tap = getComputedStyle(request, '::after');
      return { size: icon.width, sameLine: middle > last.top && middle < last.bottom, after: icon.left >= last.right, tapHigh: parseFloat(tap.height) >= 44, tapWide: parseFloat(tap.width) >= 44 };
    }),
  );

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`people's requests in the place's text (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });

      // Purpose: each of the five notes is on the line of its paragraph's last word, at its size, in the accent, with a tap of
      // 44 px and no line round it; the point and the row with no request in a pack have none. Nothing is cut.
      test('have their note after the last word', async ({ page }) => {
        await openLoft(page);
        expect(await signs(page)).toEqual(Array(5).fill({ size: 24, sameLine: true, after: true, tapHigh: true, tapWide: true }));
        const [note, link] = await Promise.all([page.locator('.book-rows__hand--request').first(), ask(page)].map((at) => at.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).borderStyle, getComputedStyle(el).textDecorationColor])));
        expect(note![0]).toBe(link![2]);
        expect(note![1]).toBe('none');
        await expect(page.getByRole('link', { name: /new boat/ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^Calls to adventure/ })).toHaveCount(0);
        await page.locator('.book-rows').scrollIntoViewIfNeeded();
        await waitForSettled(page, `request-note-${width}-${scheme}`);
        await card(page).screenshot({ path: `test-results/layout-screens/request-note-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a tap on the note opens the pop-up with no title drawn; told to the party it closes, and "✓ Given" stands
      // on the last word's line, 16 px; the link still opens the pop-up, which says who has it.
      test('are told from the note, and then say Given', async ({ page }) => {
        await openLoft(page);
        await page.locator('.book-rows__request').first().click();
        const who = page.getByRole('dialog', { name: 'Who hears it?' });
        await expect(who.getByRole('button', { name: 'Tell the party' })).toBeVisible();
        await expect(who.getByRole('heading', { name: 'Who hears it?' })).toHaveCount(0);
        await waitForSettled(page, `request-who-${width}-${scheme}`);
        // The request's words stand beside the ✕, on the pop-up's first row, as drawn.
        const [words, close] = [(await who.locator('.hooks-sheet__quote').boundingBox())!, (await who.getByRole('button', { name: 'Close' }).boundingBox())!];
        expect(words.y).toBeLessThanOrEqual(close.y + close.height / 2);
        expect(words.x + words.width).toBeLessThanOrEqual(close.x);
        // Its paragraphs stand 12 px apart, with no margin of the browser's own.
        const gaps = await who.locator('.hooks-sheet__quote').evaluate((quote) => [...quote.children].slice(1).map((part, i) => Math.round(part.getBoundingClientRect().top - quote.children[i]!.getBoundingClientRect().bottom)));
        expect(gaps).toEqual(gaps.map(() => 12));
        await page.screenshot({ path: `test-results/layout-screens/request-who-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await who.getByRole('button', { name: 'Tell the party' }).click();
        await expect(who).toHaveCount(0);
        const told = page.getByRole('link', { name: 'Requests, given' });
        await expect(told).toBeFocused();
        await expect(page.locator('.book-rows__request .book-rows__given')).toHaveText('Given');
        expect((await signs(page))[0]).toEqual({ size: 16, sameLine: true, after: true, tapHigh: true, tapWide: true });
        await waitForSettled(page, `request-given-${width}-${scheme}`);
        await card(page).screenshot({ path: `test-results/layout-screens/request-given-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        await told.click();
        await expect(who.getByText('Given to the party')).toBeVisible();
      });
    });
  }

  // Purpose: a request longer than the screen scrolls with the rest, with the ✕ in view while its words are; the people and
  // the button under it can all be reached.
  test(`a very long request leaves the people in reach (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await openLoft(page);
    await page.getByRole('link', { name: /^a favour for the nine drowned wardens/ }).click();
    const who = page.getByRole('dialog', { name: 'Who hears it?' });
    const words = who.locator('.hooks-sheet__quote');
    await expect(words).toBeVisible();
    expect((await words.boundingBox())!.height).toBeGreaterThan(600);
    await who.evaluate((card) => card.scrollTo(0, 200));
    await expect(who.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
    await who.evaluate((card) => card.scrollTo(0, card.scrollHeight));
    const person = who.getByRole('radio').last();
    await person.click();
    await expect(person).toHaveAttribute('aria-checked', 'true');
    await expect(who.locator('.button-primary')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/layout-screens/request-who-long-${width}.png` });
    expect(await layoutProblems(page)).toEqual([]);
  });

  // Purpose: with what was told still unread, each row is as high and stands as it does with the notes; only the row
  // that is given may differ on a phone, where its words can take another line.
  test(`no word moves when the notes come (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/gallery.html?theme=light');
    await page.evaluate(() => document.fonts.ready);
    const drawn = page.locator('#book-rows .book-rows').filter({ hasText: 'Find my brother’s lantern' });
    await expect(drawn).toHaveCount(2);
    await expect(drawn.nth(0).locator('.book-rows__request')).toHaveCount(5);
    await expect(drawn.nth(1).locator('.book-rows__hand--unread')).toHaveCount(5);
    const heights = (at: number) => drawn.nth(at).evaluate((el) => [...el.querySelectorAll('.book-rows__words')].filter((words) => !words.querySelector('.book-rows__given') && !words.textContent.includes('brother')).map((words) => Math.round(words.getBoundingClientRect().height * 10) / 10));
    const read = await heights(0);
    expect(read.length).toBeGreaterThan(4);
    expect(await heights(1)).toEqual(read);
  });
}
