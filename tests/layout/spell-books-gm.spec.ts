// The GM's marks on a spell book (specs/magic-tab.md, MGT9, #1000; page 104, frame 104-D5, its three buttons, approved
// 2026-12-23; the phone by Claude, 2026-12-24), in the app: layout.html's ?as=gm&magic=1&embers=arcane&magicTab=1&books=…,
// Players, Wren's Magic, Grimoire. At 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. A tap on Lost turns the first book red and leaves Found at its foot; the second book has Lost and Destroyed, side
//      by side at one width, and they fill the foot.
//   2. A destroyed book has no mark at its foot; a name of 80 letters and a limit of 999 fit beside the marks.
//   3. A book with no spells has the marks too, and a folded one has none.
//   4. With larger text at 375 px the marks stay inside the book.
//   Each: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (1000-*), beside the approved frame.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
type Scheme = 'light' | 'dark';

async function openBooks(page: Page, scheme: Scheme, scene: string, larger = false): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=gm&magic=1&embers=arcane&magicTab=1&books=${scene}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: 'Open Wren of the Lantern Wardens’ magic' }).click();
  await page.getByRole('button', { name: /^Grimoire/ }).click();
  const sheet = page.getByRole('dialog', { name: /^Spell books?$/ });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the spell books');
  return sheet;
}

const boxOf = async (part: Locator) => (await part.boundingBox())!;
const bookOf = (sheet: Locator, name: string) => sheet.getByRole('region', { name, exact: true });
const marksOf = (book: Locator) => book.locator('.spell-book__marks button');

/** Every button is a 44 px target inside the pop-up, each mark stands inside its book, and the page's own checks find nothing. */
async function sound(page: Page, sheet: Locator) {
  const edge = await boxOf(sheet);
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 2 })) {
    const box = await boxOf(button);
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  for (const mark of await allOf(sheet.locator('.spell-book__marks button'), { atLeast: 1 })) {
    const [box, book] = [await boxOf(mark), await boxOf(mark.locator('xpath=ancestor::section[1]'))];
    expect(box.x, 'the mark starts inside its book').toBeGreaterThanOrEqual(book.x);
    expect(box.x + box.width, 'the mark ends inside its book').toBeLessThanOrEqual(book.x + book.width);
    expect(box.y + box.height, 'the mark stands over the end of its book').toBeLessThanOrEqual(book.y + book.height);
  }
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'the pop-up does not scroll sideways').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}-${scheme}`;
    const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1000-${name}-${at}.png`, animations: 'disabled' });

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1. Lost, Destroyed and Found (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, '2');
        const [ledger, folio] = [bookOf(sheet, 'Mossy ledger'), bookOf(sheet, 'Grey folio')];
        await expect(marksOf(ledger)).toHaveText(['Lost', 'Destroyed']);
        await marksOf(ledger).first().click();
        await expect(ledger.locator('.spell-book__gone')).toHaveText('Spell book lost');
        await expect(marksOf(ledger)).toHaveText(['Found']);
        await expect(marksOf(folio)).toHaveText(['Lost', 'Destroyed']);
        await expect(page.locator('.toast')).toHaveCount(0);
        const [lost, destroyed, foot, found, ledgerFoot] = [
          await boxOf(marksOf(folio).nth(0)),
          await boxOf(marksOf(folio).nth(1)),
          await boxOf(folio.locator('.spell-book__marks')),
          await boxOf(marksOf(ledger)),
          await boxOf(ledger.locator('.spell-book__marks')),
        ];
        expect(destroyed.y).toBe(lost.y);
        expect(destroyed.width).toBeCloseTo(lost.width, 0);
        expect(destroyed.x - lost.x - lost.width).toBeCloseTo(12, 0);
        expect(destroyed.x + destroyed.width - lost.x, 'the two fill the foot').toBeCloseTo(foot.width, 0);
        expect(found.width, 'Found fills the foot').toBeCloseTo(ledgerFoot.width, 0);
        await sound(page, sheet);
        if (size.width === 375) await marksOf(folio).first().scrollIntoViewIfNeeded();
        await shot(page, 'D5-marks');
      });

      test(`2. a destroyed book, a long name and 999 (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, 'long&bookRule=999');
        const books = sheet.locator('.spell-book');
        await expect(books).toHaveCount(2);
        await expect(marksOf(books.nth(0))).toHaveCount(0);
        await expect(marksOf(books.nth(1))).toHaveText(['Lost', 'Destroyed']);
        await sound(page, sheet);
        await shot(page, 'destroyed-long-names');
      });

      test(`3. a book with no spells, then folded (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, 'blank&bookRule=none');
        const ledger = bookOf(sheet, 'Mossy ledger');
        await expect(marksOf(ledger)).toHaveText(['Lost', 'Destroyed']);
        await sound(page, sheet);
        await shot(page, 'blank-book');
        await ledger.getByRole('button', { name: 'Mossy ledger', exact: true }).click();
        await expect(marksOf(ledger)).toHaveCount(0);
      });
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`375 px, larger text, ${scheme}`, () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test(`4. with larger text (375, ${scheme})`, async ({ page }) => {
      const sheet = await openBooks(page, scheme, 'lost&bookRule=999', true);
      await expect(marksOf(bookOf(sheet, 'Mossy ledger'))).toHaveText(['Found']);
      await sound(page, sheet);
      await marksOf(bookOf(sheet, 'Grey folio')).last().scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/1000-larger-375-${scheme}.png`, animations: 'disabled' });
    });
  });
}
