// A table's rows at the GM's place (#1675; scene-build SB4; page 97, 97-G34, approved 2026-12-21), in a real browser on
// the layout page's invented jetty (`&bookRows=1`, the frame's table; `long`, a d100 table with the longest words). In
// plain words:
//   * a tap on the table in the book's words opens a small card in the middle (a sheet from the foot on a phone): the die
//     and the name on the ✕'s line, over the rows' own two columns, then the rows, each a 44 px tap;
//   * the table's tap covers the table's words and none of its eyes;
//   * a long table keeps its head in place while only its rows scroll; no word is cut and nothing scrolls sideways;
//   * a table that a row opened has Back, and its columns' chips.
// Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openCard(page: Page, words: '1' | 'long') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=${words}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/place-table-${name}.png` });

/** The card's own words that run out of it, or are cut. */
const cut = (card: Locator) =>
  card.evaluate((el) => {
    const { left, right } = el.getBoundingClientRect();
    return [...el.querySelectorAll<HTMLElement>('h2 span, [role="radio"] span')]
      .filter((words) => {
        const range = document.createRange();
        range.selectNodeContents(words);
        return [...range.getClientRects()].some((r) => r.width > 0 && (r.left < left || r.right > right));
      })
      .map((words) => words.textContent);
  });

/** Where the head's two parts and the first row's two parts begin. */
const columns = (card: Locator) =>
  card.evaluate((el) => {
    const start = (part: string) => {
      const at = el.querySelector(part)!;
      const range = document.createRange();
      range.selectNodeContents(at);
      return Math.round(range.getBoundingClientRect().left);
    };
    return { die: start('.place-table-head__die'), range: start('.option-row__range'), name: start('.place-table-head__name'), words: start('.option-row__name') };
  });

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a table's rows (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-G34): the card as the frame draws it: one head row, its two parts over the rows' two columns.
      test('the table of the frame', async ({ page }) => {
        await openCard(page, '1');
        await page.getByRole('button', { name: 'Open the table: What rises' }).click();
        const card = page.getByRole('dialog', { name: 'What rises' });
        await expect(card.getByRole('radio')).toHaveCount(6);
        const at = (await card.boundingBox())!;
        if (width === 375) expect(Math.abs(at.y + at.height - 820)).toBeLessThanOrEqual(1);
        else {
          expect(Math.abs(at.x + at.width / 2 - width / 2)).toBeLessThanOrEqual(2);
          expect(at.width).toBeLessThanOrEqual(480);
        }
        const starts = await columns(card);
        expect(Math.abs(starts.die - starts.range)).toBeLessThanOrEqual(1);
        expect(Math.abs(starts.name - starts.words)).toBeLessThanOrEqual(1);
        const close = (await card.getByRole('button', { name: 'Close' }).boundingBox())!;
        const head = (await card.getByRole('heading').boundingBox())!;
        expect(Math.abs(close.y + close.height / 2 - (head.y + head.height / 2))).toBeLessThanOrEqual(2);
        const heights = await card.getByRole('radio').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(43.5);
        await shot(page, `frame-${width}-${scheme}`);
        expect(await cut(card)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose: the longest name and rows stay whole, and only the rows scroll under the head.
      test('a long d100 table', async ({ page }) => {
        await openCard(page, 'long');
        await page.getByRole('region', { name: 'Tables' }).getByRole('button').click();
        const card = page.getByRole('dialog', { name: /^What rises when the bell/ });
        await expect(card.getByRole('radio')).toHaveCount(25);
        await shot(page, `long-${width}-${scheme}`);
        const top = (await card.getByRole('heading').boundingBox())!.y;
        const rows = card.locator('.table-sheet__rows');
        await rows.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
        await expect.poll(() => rows.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        expect((await card.getByRole('heading').boundingBox())!.y).toBe(top);
        expect(await card.evaluate((el) => el.scrollTop)).toBe(0);
        expect(await cut(card)).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        // The table a row opens: Back, and its columns' chips.
        await card.getByRole('radio', { name: /opens The deep/ }).click();
        const deep = page.getByRole('dialog', { name: 'The deep' });
        await expect(deep.getByRole('button', { name: 'Back' })).toBeVisible();
        await deep.getByRole('button', { name: 'By night' }).click();
        await expect(deep.getByRole('radio', { name: /A cold bell/ })).toBeVisible();
        await shot(page, `next-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}

for (const width of [1180, 375] as const) {
  test.describe(`a row's tap (${width} px)`, () => {
    test.use({ viewport: { width, height: 820 }, reducedMotion: 'reduce' });

    // Purpose: a plain row closes the pop-up and says the row, with Undo; a row that names creatures starts the encounter,
    // whose first sheet is Surprise (SB7, "The run"), and its panel then holds the creature and its number.
    test('a plain row says itself with Undo, a creature’s row starts the encounter', async ({ page }) => {
      await openCard(page, '1');
      const card = page.getByRole('dialog', { name: 'What rises' });
      await page.getByRole('button', { name: 'Open the table: What rises' }).click();
      await card.getByRole('radio', { name: /A drowned sailor/ }).click();
      await expect(card).toHaveCount(0);
      const toast = page.locator('.toast', { hasText: '3: A drowned sailor’s boot.' });
      await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
      await shot(page, `toast-${width}-light`);
      await toast.getByRole('button', { name: 'Undo' }).click();
      await expect(toast).toHaveCount(0);
      await page.getByRole('button', { name: 'Open the table: What rises' }).click();
      await card.getByRole('radio', { name: /Two tide crabs/ }).click();
      await expect(card).toHaveCount(0);
      const surprise = page.getByRole('dialog', { name: 'Surprise' });
      await expect(surprise).toBeVisible();
      await shot(page, `encounter-${width}-light`);
      await surprise.getByRole('button', { name: 'Close' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('region', { name: /^An encounter/ })).toContainText('Tide crab ×2');
    });
  });
}

// Purpose: the table's tap is the whole table's words, and each eye on it still takes its own tap.
test('the table takes a tap anywhere, its eyes take their own', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 820 });
  await openCard(page, '1');
  const row = page.locator('.book-rows__table tr', { hasText: 'Two tide crabs' });
  await row.scrollIntoViewIfNeeded();
  const over = (part: Locator) =>
    part.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button')?.getAttribute('aria-label') ?? '';
    });
  expect(await over(row.locator('td').nth(1))).toBe('Open the table: What rises');
  expect(await over(row.locator('.eye-toggle'))).toMatch(/^Show players: What rises/);
});
