// The mage's own spell books (specs/magic-tab.md, MGT9, #998; page 104, frames 104-D1 to D4 and Q9, approved
// 2026-12-24), in the app: layout.html's ?magic=1&embers=arcane&magicTab=1&books=…, the Magic tab, Spellbook. At 1440,
// 1180, 1024, 820 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. Two books stand side by side, with "2/3" under a rule with a limit; the book icon and the ✕ are in the first row
//      of the last column, and a phone has one column with both over the first book.
//   2. One book is one column, 520 px wide.
//   3. The third book follows the first, however tall its neighbour is.
//   4. A lost and a destroyed book each have the red box in words and Replace, which says that downtime is not in the
//      app yet.
//   5. Eight books scroll, and the ✕ and the book icon stay in view.
//   6. Names of 80 letters wrap in their boxes; a limit of 999 fits, with larger text at 375 px too.
//   7. A folded book is its name alone; a spell and the rules open over the books.
//   8. No book, and a book with no spells under no limit, each say so in words, clear of the ✕ (1180 and 375 px).
//   Each: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (998-*), beside the approved frames.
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
  await page.goto(`/layout.html?as=player&magic=1&embers=arcane&magicTab=1&books=${scene}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await page.getByRole('button', { name: 'Spellbook' }).click();
  const sheet = page.getByRole('dialog', { name: /^Spell books?$/ });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the spell books');
  return sheet;
}

const boxOf = async (part: Locator) => (await part.boundingBox())!;
const bookBox = (sheet: Locator, name: string) => boxOf(sheet.getByRole('region', { name, exact: true }));

/** Every button is a 44 px target inside the pop-up's width, and the page's own checks find nothing. */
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
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'the pop-up does not scroll sideways').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** The book icon and the ✕ stand level with `name`'s own name, after it, and cover none of its words. */
async function firstRowOf(sheet: Locator, name: string) {
  const rules = await boxOf(sheet.getByRole('button', { name: 'Spell book rules' }));
  const close = await boxOf(sheet.getByRole('button', { name: 'Close' }));
  const book = sheet.getByRole('region', { name, exact: true });
  const words = await book.locator('.spell-book__name').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.firstChild!);
    const lines = [...range.getClientRects()];
    return { right: Math.max(...lines.map((r) => r.right)), top: lines[0]!.top };
  });
  const box = await boxOf(book);
  expect(words.right, 'the name ends before the book icon').toBeLessThanOrEqual(rules.x);
  expect(rules.x + rules.width, 'the book icon stands before the ✕').toBeLessThanOrEqual(close.x + 0.5);
  expect(close.x + close.width, 'the ✕ stands inside the box').toBeLessThanOrEqual(box.x + box.width + 0.5);
  expect(rules.y, 'in the first row').toBeGreaterThanOrEqual(box.y - 0.5);
  expect(rules.y - box.y, 'in the first row').toBeLessThan(12);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const phone = size.width < 700;
    const at = `${size.width}-${scheme}`;
    const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/998-${name}-${at}.png`, animations: 'disabled' });

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1. two books, and the first row (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, '2');
        const [ledger, folio] = [await bookBox(sheet, 'Mossy ledger'), await bookBox(sheet, 'Grey folio')];
        if (phone) expect(folio.y).toBeGreaterThan(ledger.y + ledger.height);
        else {
          expect(folio.y).toBe(ledger.y);
          expect(folio.x).toBeGreaterThan(ledger.x + ledger.width);
          expect(folio.width).toBeCloseTo(ledger.width, 0);
        }
        await firstRowOf(sheet, phone ? 'Mossy ledger' : 'Grey folio');
        await expect(sheet.locator('.spell-book__count')).toHaveText(['3/3', '1/2', '2/3', '0/2']);
        await sound(page, sheet);
        await shot(page, phone ? 'Q9-two-books' : 'D1-two-books');
      });

      test(`2. one book (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, '1');
        expect((await boxOf(sheet)).width).toBe(phone ? size.width : 520);
        await firstRowOf(sheet, 'Mossy ledger');
        await sound(page, sheet);
        await shot(page, 'D2-one-book');
      });

      test(`3. three books, with no limit (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, '3&bookRule=none');
        const [ledger, folio, eel] = [await bookBox(sheet, 'Mossy ledger'), await bookBox(sheet, 'Grey folio'), await bookBox(sheet, 'Eel-skin book')];
        const above = phone ? folio : ledger;
        expect(eel.x).toBe(above.x);
        expect(eel.y - above.y - above.height, 'right under the book above it').toBeCloseTo(12, 0);
        await expect(sheet.locator('.spell-book__count')).toHaveCount(0);
        await sound(page, sheet);
        await shot(page, 'D3-three-books');
      });

      test(`4. a lost and a destroyed book (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, 'lost');
        await expect(sheet.locator('.spell-book__gone')).toHaveText(['Spell book lost']);
        await sound(page, sheet);
        await shot(page, 'D4-lost');
        const both = await openBooks(page, scheme, 'lost&both=1');
        await expect(both.locator('.spell-book__gone')).toHaveText(['Spell book lost', 'Spell book destroyed']);
        await sound(page, both);
        await both.getByRole('button', { name: 'Replace Mossy ledger' }).click();
        const tip = page.getByRole('status').filter({ hasText: 'Downtime is not in the app yet.' });
        await expect(tip).toContainText('Tell your GM what you want to do.');
        await expect(tip).toBeInViewport({ ratio: 1 });
        await shot(page, 'destroyed-and-replace');
      });

      test(`5. eight books scroll under the first row (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, '8');
        await expect(sheet.locator('.spell-book')).toHaveCount(8);
        await sound(page, sheet);
        await shot(page, 'eight-books');
        const close = sheet.getByRole('button', { name: 'Close' });
        await sheet.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        await expect(sheet.getByRole('region', { name: 'Ferry book' })).toBeInViewport();
        await expect(close).toBeInViewport({ ratio: 1 });
        await expect(sheet.getByRole('button', { name: 'Spell book rules' })).toBeInViewport({ ratio: 1 });
        await shot(page, 'eight-books-end');
        await close.click();
        await expect(sheet).toHaveCount(0);
      });

      test(`6. names of 80 letters, and 999 (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, 'long&bookRule=999');
        await expect(sheet.locator('.spell-book__count')).toHaveText(['1/999', '1/999']);
        await sound(page, sheet);
        await shot(page, 'long-names');
      });

      test(`7. folded, a spell and the rules (${at})`, async ({ page }) => {
        const sheet = await openBooks(page, scheme, '2');
        const first = sheet.getByRole('region', { name: 'Mossy ledger', exact: true });
        await first.getByRole('button', { name: 'Mossy ledger' }).click();
        await expect(first.getByRole('button')).toHaveCount(1);
        await sound(page, sheet);
        await shot(page, 'folded');
        await sheet.getByRole('button', { name: /^Quiet the reeds/ }).click();
        const spell = page.getByRole('dialog', { name: 'Quiet the reeds', exact: true });
        await expect(spell).toBeVisible();
        await expect(spell.locator('.thing-popup__foot button')).toHaveCount(0);
        await spell.getByRole('button', { name: 'Close' }).click();
        await sheet.getByRole('button', { name: 'Spell book rules' }).click();
        const rules = page.getByRole('dialog', { name: 'Magic rules' });
        await expect(rules).toBeVisible();
        await waitForSettled(page, 'the rules');
        await shot(page, 'rules');
        await rules.getByRole('button', { name: 'Close' }).click();
        await expect(sheet).toBeVisible();
      });
    });
  }
}

for (const { width, height } of SIZES.filter((s) => s.width === 1180 || s.width === 375)) {
  test.describe(`${width} px, empty`, () => {
    test.use({ viewport: { width, height } });

    for (const [scene, words] of [['0', 'No spells in your book yet.'], ['blank&bookRule=none', 'No spells in this book yet.']] as const) {
      test(`8. ${words} (${width})`, async ({ page }) => {
        const sheet = await openBooks(page, 'light', scene);
        const said = await boxOf(sheet.getByText(words));
        const close = await boxOf(sheet.getByRole('button', { name: 'Close' }));
        expect(said.y >= close.y + close.height || said.x + said.width <= close.x, 'the words are clear of the ✕').toBe(true);
        await sound(page, sheet);
        await page.screenshot({ path: `test-results/layout-screens/998-${scene === '0' ? 'no-book' : 'blank-book'}-${width}-light.png`, animations: 'disabled' });
      });
    }
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`375 px, larger text, ${scheme}`, () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test(`6. with larger text: long names and 999 (375, ${scheme})`, async ({ page }) => {
      const long = await openBooks(page, scheme, 'long&bookRule=999', true);
      await sound(page, long);
      await page.screenshot({ path: `test-results/layout-screens/998-long-names-larger-375-${scheme}.png`, animations: 'disabled' });
    });

    test(`6. with larger text: a book of 40 spells (375, ${scheme})`, async ({ page }) => {
      const many = await openBooks(page, scheme, 'many&bookRule=999', true);
      await expect(many.locator('.spell-book__count').first()).toHaveText('39/999');
      await expect(many.getByRole('button', { name: /^Fen verse 36/ })).toHaveCount(1);
      await sound(page, many);
      await page.screenshot({ path: `test-results/layout-screens/998-many-larger-375-${scheme}.png`, animations: 'disabled' });
    });
  });
}
