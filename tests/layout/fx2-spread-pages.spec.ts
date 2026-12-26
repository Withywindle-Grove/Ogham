// FX2-11a (#752), #2118: the spread on screen, a class's and a kindred's entry in the book's own words (72-B6, B6b), each a
// page of the Details book on the new Player tab (page 99, 99-P12 and P13, approved 2026-12-22; ptb-19), on the shared
// P1-like character (`?new=player&p1=spread`, `spreadmessy`; src/testing/layoutP1Spread.ts), at 1180 × 820, the PC and 375,
// light and dark. playerPageDetails.spec.ts checks the book itself on another character. Purposes, each a plain sentence:
//   1. The class opens at its top, with no page arrows, no page count and no "Got it"; its words scroll in one page and
//      the source line ends them.
//   2. As the words scroll, the book keeps its height, and its ✕ stays in sight, with the class's name on a tablet and a
//      PC, and the way back to the names on a phone.
//   3. 72-B6b: the advancement table shows the character's own level's row (3) bold, and the saves table's "1 to 4" row
//      too; a table rolled on (Quelling, 2d6) has no bold row.
//   4. A link to a thing the setting holds (the storm lantern) opens its entry; closed, the words are where they were.
//   5. The arrow keys scroll the words: on a phone as soon as the class opens, on a tablet once the words have the focus.
//   6. The kindred's entry reads the same way.
//   7. The messy data: the class named at 45 letters, its table running to level 999; nothing runs past the screen.
//   8. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { sound } from './openBookScreen.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'Lantern Warden of the Seven Drowned Causeways';
/** The page of the book with the words: the part that scrolls. */
const words = (book: Locator) => book.getByRole('article');
const scrolled = (book: Locator) => words(book).evaluate((el) => el.scrollTop);

/** The Details book at the page `entry` ("Class", "Kindred"), whose heading is `name`. */
async function openEntry(page: Page, head: string, size: { width: number; height: number }, scheme: 'light' | 'dark', entry: 'Class' | 'Kindred', name: string) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Details' });
  await expect(book).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await book.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: entry, exact: true }).click();
  await expect(words(book).getByRole('heading', { name, exact: true })).toBeVisible();
  await waitForSettled(page, 'the Details book');
  return book;
}

/** The page's own checks with the words scrolled: `sound` looks for words under the ✕ only as a book opens. */
async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

const scrollToEnd =(book: Locator) => words(book).evaluate((el) => el.scrollTo({ top: el.scrollHeight }));

/** The ✕ is in sight and is what a tap there meets; with it the name, or on a phone the way back to the names. */
async function headInSight(book: Locator, name: string, phone: boolean) {
  const close = book.getByRole('button', { name: 'Close' });
  await expect(close).toBeInViewport({ ratio: 1 });
  await close.click({ trial: true });
  if (phone) await expect(book.getByRole('button', { name: 'Back to Details' })).toBeInViewport({ ratio: 1 });
  else await expect(words(book).getByRole('heading', { name, exact: true })).toBeInViewport({ ratio: 1 });
}

for (const size of SIZES) {
  const phone = size.name === 'phone';
  for (const scheme of SCHEMES) {
    const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}-${size.name}-${scheme}.png` });

    test(`the class on one page that scrolls, its head in sight (${size.name}, ${scheme})`, async ({ page }) => {
      const book = await openEntry(page, 'spread', size, scheme, 'Class', 'Lantern Warden');
      expect(await scrolled(book)).toBe(0);
      expect(await words(book).evaluate((el) => el.scrollHeight > el.clientHeight + 1)).toBe(true);
      // The words have no button of their own but a phone's way back: no arrows, no "Got it"; and no page count.
      await expect(words(book).getByRole('button')).toHaveCount(phone ? 1 : 0);
      await expect(book.getByRole('button', { name: /Got it|Next|Previous/ })).toHaveCount(0);
      await expect(book.getByText(/\d of \d/)).toHaveCount(0);
      await headInSight(book, 'Lantern Warden', phone);
      await sound(page, book);
      await save(page, '2118-class-top');
      // Scrolled: at the tables, then at the end. The book keeps its height, its head stays.
      const height = (await book.boundingBox())!.height;
      await words(book).evaluate((el) => {
        const table = el.querySelector('.book-table__box')!;
        el.scrollTop += table.getBoundingClientRect().top - el.getBoundingClientRect().top - 120;
      });
      expect(await scrolled(book)).toBeGreaterThan(0);
      await headInSight(book, 'Lantern Warden', phone);
      await clean(page);
      await save(page, '2118-class-tables');
      await scrollToEnd(book);
      await headInSight(book, 'Lantern Warden', phone);
      expect(Math.abs((await book.boundingBox())!.height - height)).toBeLessThanOrEqual(1);
      await expect(book.getByRole('heading', { name: 'After reaching level 8' })).toBeInViewport();
      await expect(book.getByText('Fen sample, pp. 18 to 19')).toBeInViewport({ ratio: 1 });
      await clean(page);
      await save(page, '2118-class-end');
    });

    test(`72-B6b: the character's level's row is bold; a rolled table has none (${size.name}, ${scheme})`, async ({ page }) => {
      const book = await openEntry(page, 'spread', size, scheme, 'Class', 'Lantern Warden');
      const markedIn = (table: RegExp) => book.getByRole('table', { name: table }).locator('tr.book-table__marked');
      const advancement = markedIn(/advancement/).locator('td').first();
      await expect(markedIn(/advancement/)).toHaveCount(1);
      await expect(advancement).toHaveText(/^3/);
      expect(await advancement.evaluate((td) => Number(getComputedStyle(td).fontWeight))).toBeGreaterThanOrEqual(600);
      await expect(markedIn(/saves/)).toHaveCount(1);
      await expect(markedIn(/saves/).locator('td').first()).toHaveText(/^1 to 4/);
      await expect(book.getByRole('table', { name: /Quelling/ })).toHaveCount(1);
      await expect(markedIn(/Quelling/)).toHaveCount(0);
    });

    test(`a link in the text opens its entry, and the words stay where they were (${size.name}, ${scheme})`, async ({ page }) => {
      const book = await openEntry(page, 'spread', size, scheme, 'Class', 'Lantern Warden');
      const link = book.getByRole('link', { name: 'storm lantern' });
      await words(book).evaluate((el) => el.scrollTo({ top: 60 }));
      await link.click();
      const at = await scrolled(book);
      expect(at).toBeGreaterThan(0);
      const entry = page.getByRole('dialog', { name: /Storm lantern/ });
      await expect(entry).toBeVisible();
      // A rule has no ids yet (07 Links): its cross-reference is its label.
      await expect(book.getByRole('link', { name: 'Light and dark' })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(entry).toHaveCount(0);
      await expect(link).toBeFocused();
      expect(await scrolled(book)).toBe(at);
    });

    test(`fx2-27: the kindred reads the same way (${size.name}, ${scheme})`, async ({ page }) => {
      const book = await openEntry(page, 'spread', size, scheme, 'Kindred', 'Bog folk');
      await sound(page, book);
      await save(page, '2118-kindred-top');
      await scrollToEnd(book);
      await headInSight(book, 'Bog folk', phone);
      await expect(book.getByText('Fen sample, p. 7')).toBeInViewport({ ratio: 1 });
    });

    test(`the messy data: a 45-letter class, a table to level 999 (${size.name}, ${scheme})`, async ({ page }) => {
      const book = await openEntry(page, 'spreadmessy', size, scheme, 'Class', LONG);
      await sound(page, book);
      const cell = book.getByRole('cell', { name: '999,999,999' });
      await cell.scrollIntoViewIfNeeded();
      await expect(cell).toBeInViewport();
      await headInSight(book, LONG, phone);
      await clean(page);
      await save(page, '2118-messy-999');
    });
  }
}

// Purpose 5, on a phone: the way back, which has the focus, stands inside the words, so the keys scroll them at once.
test('the arrow keys scroll the words from the moment the class opens (phone)', async ({ page }) => {
  const book = await openEntry(page, 'spread', SIZES[2], 'light', 'Class', 'Lantern Warden');
  await expect(book.getByRole('button', { name: 'Back to Details' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => scrolled(book)).toBeGreaterThan(0);
});

// Purpose 5, on a tablet: the names keep the focus, so another can be chosen; the words can take it, and then scroll.
test('the arrow keys scroll the words once they have the focus (tablet)', async ({ page }) => {
  const book = await openEntry(page, 'spread', SIZES[0], 'light', 'Class', 'Lantern Warden');
  await expect(words(book)).toHaveAttribute('tabindex', '0');
  await words(book).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => scrolled(book)).toBeGreaterThan(0);
});
